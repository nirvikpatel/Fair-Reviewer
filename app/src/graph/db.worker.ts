/// <reference lib="webworker" />
/**
 * The Relate engine, running in a dedicated Web Worker so loading and queries
 * never block the page. The worker holds one in-memory database per graph:
 * "demo" (downloaded from the site) and "own" (built in the browser from the
 * visitor's files). Both are loaded with the same statements as
 * data/pipeline/loader.py and answer Cypher queries addressed to them by name.
 */
import init, { RelateDb } from "@relate/relate-wasm";
import { isWasmTrap } from "@relate/relate-wasm/trap.js";
import schemaSrc from "../../../queries/schema.cypher?raw";
import deriveSrc from "../../../queries/derive.cypher?raw";
import { splitStatements } from "./queries";
import { assetUrl } from "../lib/assets";
import type { DbName, DbRequest, DbResponse, GraphFile, LoadInfo } from "./protocol";

declare const self: DedicatedWorkerGlobalScope;

const dbs = new Map<DbName, RelateDb>();
let engine: Promise<void> | null = null;
let broken = false;

/**
 * Author-to-publication links are the biggest relationship set (about 14,000 in
 * the demo) and no screen needs them to open, so they load after the graph is
 * ready, one batch per timer tick: queries from the page run in between.
 */
const DEFERRED = new Set(["AUTHORED"]);
const backlog = new Map<DbName, { db: RelateDb; stmt: string; rows: unknown[][] }[]>();

function drainBacklog() {
  for (const [name, jobs] of backlog) {
    const job = jobs[0];
    if (!job) {
      backlog.delete(name);
      continue;
    }
    if (dbs.get(name) !== job.db) {
      backlog.delete(name); // the graph was replaced or dropped meanwhile
      continue;
    }
    try {
      exec(job.db, job.stmt, { rows: job.rows.splice(0, 1000) });
    } catch {
      job.rows.length = 0;
    }
    if (!job.rows.length) jobs.shift();
    setTimeout(drainBacklog, 0);
    return;
  }
}

const REL_SPECS: [string, string, string, string[]][] = [
  ["AUTHORED", "Person", "Work", ["position"]],
  ["COAUTHOR", "Person", "Person", ["count", "firstYear", "lastYear", "works"]],
  ["AFFILIATED", "Person", "Institution", ["firstYear", "lastYear", "papers"]],
  ["EXPERT_IN", "Person", "Topic", ["works"]],
  ["ABOUT", "Submission", "Topic", ["score"]],
  ["SUBMITTED", "Person", "Submission", ["position"]],
  ["BID", "Person", "Submission", ["level"]],
  ["REVIEWED", "Person", "Submission", ["score", "confidence"]],
  ["DECLARED_CONFLICT", "Person", "Person", []],
  ["AFFINITY", "Person", "Submission", ["score"]],
];
const NODE_LABELS = ["Conference", "Person", "Institution", "Topic", "Work", "Submission"];

function post(msg: DbResponse) {
  self.postMessage(msg);
}

/** The engine as gzipped parts (see app/engine-parts.ts), set at build time. */
declare const __ENGINE_PARTS__: { urls: string[]; sha: string[]; gzBytes: number; wasmBytes: number; mirror: string; wasmSha: string };
const PARTS = __ENGINE_PARTS__;
/** The parts come from the same copy of the build as this worker (see lib/assets.ts). */
const PART_URLS = PARTS.urls.map(assetUrl);
/** A request that receives nothing for this long is cancelled and tried again. */
const STALL_MS = 15_000;
const ATTEMPTS = 6;
const AT_ONCE = 3;
/** If this site has delivered less than this share of the engine after MIRROR_AFTER_MS, also try the CDN copy. */
const MIRROR_AFTER_MS = 3000;
const MIRROR_IF_BELOW = 0.35;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });

/**
 * Fetch one URL completely, cancelling it if no data arrives for STALL_MS or when `outer`
 * aborts. onBytes receives the size of every chunk as it arrives.
 */
async function fetchAll(url: string, onBytes: (n: number) => void, opts: { fresh?: boolean; outer?: AbortSignal } = {}): Promise<Uint8Array> {
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  opts.outer?.addEventListener("abort", stop);
  let timer = setTimeout(stop, STALL_MS);
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(stop, STALL_MS);
  };
  try {
    // After a failed try, skip the browser cache: it may hold a wrong copy.
    const res = await fetch(url, { signal: ctl.signal, cache: opts.fresh ? "reload" : "default" });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    if (/text\/html/.test(res.headers.get("content-type") || "")) throw new Error("got a page instead of the file");
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      chunks.push(value);
      size += value.byteLength;
      onBytes(value.byteLength);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      out.set(c, at);
      at += c.byteLength;
    }
    return out;
  } finally {
    clearTimeout(timer);
    opts.outer?.removeEventListener("abort", stop);
  }
}

async function sha256(bytes: Uint8Array, hexChars = 64): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("").slice(0, hexChars);
}

/**
 * fetchAll with retries and a growing pause; progress for a failed try is taken back.
 * With an expected checksum, a file that does not match counts as a failed try.
 */
async function fetchWithRetry(
  url: string,
  onBytes: (n: number) => void,
  onRetry: (attempt: number) => void,
  opts: { sha?: string; outer?: AbortSignal; attempts?: number } = {},
): Promise<Uint8Array> {
  const attempts = opts.attempts ?? ATTEMPTS;
  for (let attempt = 1; ; attempt++) {
    let got = 0;
    try {
      const bytes = await fetchAll(
        url,
        (n) => {
          got += n;
          onBytes(n);
        },
        { fresh: attempt > 1, outer: opts.outer },
      );
      if (opts.sha && (await sha256(bytes, opts.sha.length)) !== opts.sha) throw new Error("the file arrived damaged");
      return bytes;
    } catch (err) {
      onBytes(-got);
      if (attempt >= attempts || opts.outer?.aborted) throw err;
      onRetry(attempt + 1);
      await sleep(Math.min(8000, 1000 * 2 ** (attempt - 1)), opts.outer);
    }
  }
}

/** This build's copy (Cloudflare Pages, or this site): nine gzipped parts, a few at a time, each retried on its own (cached once finished). */
async function fromSite(onBytes: (n: number) => void, onRetry: (attempt: number) => void, outer: AbortSignal): Promise<Response> {
  const parts: Uint8Array[] = new Array(PART_URLS.length);
  let next = 0;
  const worker = async () => {
    while (next < PART_URLS.length && !outer.aborted) {
      const i = next++;
      parts[i] = await fetchWithRetry(PART_URLS[i], onBytes, onRetry, { sha: PARTS.sha[i], outer });
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, PART_URLS.length) }, worker));
  if (outer.aborted) throw new Error("cancelled");
  const joined = new Blob(parts as BlobPart[]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(joined, { headers: { "Content-Type": "application/wasm" } });
}

/** The same file from the npm package on jsDelivr, accepted only if its SHA-256 matches this build's engine. */
async function fromMirror(onBytes: (n: number) => void, outer: AbortSignal): Promise<Response> {
  const bytes = await fetchWithRetry(PARTS.mirror, onBytes, () => undefined, { sha: PARTS.wasmSha, outer, attempts: 3 });
  return new Response(bytes as BlobPart, { headers: { "Content-Type": "application/wasm" } });
}

/**
 * Download the engine. This build's parts start at once; if they are slow, the copy in the npm
 * package on jsDelivr starts too after a few seconds, and whichever
 * finishes first is used. The loading screen shows the speed, so a slow network is visible.
 */
async function downloadEngine(progress: (step: string, pct: number) => void): Promise<Response> {
  const t0 = performance.now();
  let site = 0; // gzipped bytes from this site
  let mirror = 0; // engine bytes from the CDN (the browser decompresses them)
  let mirrorOn = false;
  let note = "";
  let shown = "";
  const share = () => Math.min(1, Math.max(site / PARTS.gzBytes, mirror / PARTS.wasmBytes));
  const report = () => {
    const f = share();
    const secs = (performance.now() - t0) / 1000;
    const rate = secs > 2 ? ` · ${Math.round((Math.max(site, (mirror * PARTS.gzBytes) / PARTS.wasmBytes) / 1024) / secs)} KB/s` : "";
    const step = `Downloading the Relate engine: ${Math.floor(f * 100)}%${rate}${mirrorOn ? " · also trying a CDN copy" : ""}${note}`;
    if (step === shown) return;
    shown = step;
    progress(step, 4 + 36 * f);
  };
  const ticker = setInterval(report, 1000);
  const siteCtl = new AbortController();
  const mirrorCtl = new AbortController();
  const tries: Promise<Response>[] = [
    fromSite(
      (n) => {
        site += n;
        report();
      },
      (attempt) => {
        note = ` · a part did not arrive, retrying (try ${attempt} of ${ATTEMPTS})`;
        report();
        note = "";
      },
      siteCtl.signal,
    ).then((r) => {
      mirrorCtl.abort();
      return r;
    }),
  ];
  const mirrorTry = (async () => {
    await sleep(MIRROR_AFTER_MS, siteCtl.signal);
    if (siteCtl.signal.aborted || mirrorCtl.signal.aborted || site / PARTS.gzBytes >= MIRROR_IF_BELOW) throw new Error("not needed");
    mirrorOn = true;
    report();
    const r = await fromMirror((n) => {
      mirror += n;
      report();
    }, mirrorCtl.signal);
    siteCtl.abort();
    return r;
  })();
  tries.push(mirrorTry);
  try {
    // The first copy to arrive complete wins; the other is cancelled.
    return await Promise.any(tries);
  } catch {
    throw new Error("The connection kept dropping while the Relate engine downloaded. Reload to continue: the parts that already arrived are kept.");
  } finally {
    clearInterval(ticker);
    progress("Starting the Relate engine (WebAssembly)", 40);
  }
}

function startEngine(progress: (step: string, pct: number) => void): Promise<void> {
  if (engine) return engine;
  engine = (async () => {
    await init({ module_or_path: await downloadEngine(progress) });
  })();
  engine.catch(() => {
    engine = null;
  });
  return engine;
}

/** Download and parse the demo graph, retrying a dropped connection. */
async function downloadGraph(url: string): Promise<GraphFile> {
  const bytes = await fetchWithRetry(url, () => undefined, () => undefined, {}).catch(() => {
    throw new Error("The connection kept dropping while the publication graph downloaded. Reload to try again.");
  });
  return JSON.parse(new TextDecoder().decode(bytes)) as GraphFile;
}

function exec(db: RelateDb, cypher: string, params?: unknown) {
  const text = db.execute(cypher, params === undefined ? null : JSON.stringify(params));
  const env = JSON.parse(text) as {
    columns: string[];
    rows: Record<string, unknown>[];
    stats: Record<string, number>;
    error: string | null;
    elapsed_ms?: number;
  };
  if (env.error) throw new Error(env.error);
  return { columns: env.columns, rows: env.rows, stats: env.stats, elapsedMs: env.elapsed_ms ?? 0 };
}

function dbFor(name: DbName): RelateDb {
  const db = dbs.get(name);
  if (!db) throw new Error(name === "own" ? "Your committee is not loaded yet." : "The graph is not loaded yet.");
  return db;
}

/**
 * Build a fresh database from a graph file and swap it in only when it is
 * complete, so a failed import never breaks the graph that was there before.
 */
async function load(name: DbName, source: { url: string } | { graph: GraphFile }, id: number): Promise<LoadInfo> {
  const t0 = performance.now();
  // The engine download (first visit only) fills 4-40% of the bar; the steps after it, numbered
  // 14-100 below, fill the rest, so the bar never moves backwards.
  const raw = (step: string, pct: number) => post({ type: "progress", id, step, pct });
  const progress = (step: string, pct: number) => raw(step, pct >= 14 ? 40 + ((pct - 14) * 60) / 86 : pct);

  progress("Starting the Relate engine (WebAssembly)", 4);
  // Download the graph while the engine downloads and compiles, not after.
  const download =
    "url" in source
      ? downloadGraph(source.url)
      : Promise.resolve(source.graph);
  download.catch(() => undefined);
  await startEngine(raw);
  const engineMs = performance.now() - t0;
  if ("url" in source) progress("Downloading the publication graph", 14);
  const graph = await download;

  const db = new RelateDb();
  try {
    progress("Creating the schema and indexes", 22);
    for (const s of splitStatements(schemaSrc)) exec(db, s);

    const batch = 2000;
    let done = 0;
    const totalNodes = Math.max(1, NODE_LABELS.reduce((n, l) => n + (graph.nodes[l]?.length || 0), 0));
    for (const label of NODE_LABELS) {
      const rows = graph.nodes[label] || [];
      for (let i = 0; i < rows.length; i += batch) {
        exec(db, `UNWIND $rows AS row CREATE (n:${label}) SET n = row`, { rows: rows.slice(i, i + batch) });
        done += Math.min(batch, rows.length - i);
        progress(`Loading nodes: ${done.toLocaleString()} of ${totalNodes.toLocaleString()}`, 22 + (done / totalNodes) * 28);
      }
    }

    const totalRels = Math.max(1, REL_SPECS.reduce((n, [t]) => n + (DEFERRED.has(t) ? 0 : graph.rels[t]?.length || 0), 0));
    const later: { db: RelateDb; stmt: string; rows: unknown[][] }[] = [];
    let deferredCount = 0;
    done = 0;
    for (const [type, start, end, props] of REL_SPECS) {
      const rows = graph.rels[type] || [];
      const assign = props.map((p, i) => `${p}: row[${i + 2}]`).join(", ");
      const stmt =
        `UNWIND $rows AS row MATCH (a:${start} {id: row[0]}) MATCH (b:${end} {id: row[1]}) ` +
        `CREATE (a)-[:${type}${assign ? ` {${assign}}` : ""}]->(b)`;
      if (DEFERRED.has(type)) {
        if (rows.length) later.push({ db, stmt, rows: rows.slice() });
        deferredCount += rows.length;
        continue;
      }
      for (let i = 0; i < rows.length; i += batch) {
        exec(db, stmt, { rows: rows.slice(i, i + batch) });
        done += Math.min(batch, rows.length - i);
        progress(`Loading relationships: ${done.toLocaleString()} of ${totalRels.toLocaleString()}`, 50 + (done / totalRels) * 38);
      }
    }

    progress("Adding expertise vectors and the vector index", 90);
    // The dimension goes into the statement text, so it must be a plain integer.
    const dim = Number(graph.meta?.embedding?.dim);
    if (!Number.isInteger(dim) || dim < 2 || dim > 4096) throw new Error("The graph file has an invalid vector size.");
    exec(db, `UNWIND $rows AS row MATCH (n:Person {id: row.id}) SET n.expertise = vector(row.v, ${dim}, FLOAT32)`, {
      rows: Object.entries(graph.vectors.Reviewer).map(([pid, v]) => ({ id: pid, v })),
    });
    exec(db, `UNWIND $rows AS row MATCH (n:Submission {id: row.id}) SET n.embedding = vector(row.v, ${dim}, FLOAT32)`, {
      rows: Object.entries(graph.vectors.Submission).map(([sid, v]) => ({ id: sid, v })),
    });

    progress("Deriving roles and FAVORED edges with Cypher", 95);
    for (const s of splitStatements(deriveSrc)) exec(db, s);
    exec(
      db,
      "CREATE VECTOR INDEX reviewer_expertise IF NOT EXISTS FOR (p:Reviewer) ON (p.expertise) " +
        `OPTIONS {indexConfig: {\`vector.dimensions\`: ${dim}, \`vector.similarity_function\`: 'cosine'}}`,
    );

    const counts = exec(db, "MATCH (n) RETURN count(n) AS nodes").rows[0] as { nodes: number };
    const rels = exec(db, "MATCH ()-[r]->() RETURN count(r) AS rels").rows[0] as { rels: number };
    const version = exec(
      db,
      "CALL dbms.components() YIELD name, versions WHERE name = 'Relate' RETURN versions[0] AS v",
    ).rows[0] as { v: string } | undefined;

    const old = dbs.get(name);
    dbs.set(name, db);
    old?.free();
    if (later.length) {
      backlog.set(name, later);
      setTimeout(drainBacklog, 0);
    }
    progress("Ready", 100);
    return {
      meta: graph.meta,
      nodes: counts.nodes,
      // Includes the links still loading in the background.
      relationships: rels.rels + deferredCount,
      engineVersion: version?.v || "",
      loadMs: Math.round(performance.now() - t0),
      engineMs: Math.round(engineMs),
    };
  } catch (err) {
    if (dbs.get(name) !== db) db.free();
    throw err;
  }
}

self.onmessage = async (ev: MessageEvent<DbRequest>) => {
  const req = ev.data;
  if (broken) {
    post({ type: "result", id: req.id, ok: false, error: "The graph engine stopped. Reload the page." });
    return;
  }
  try {
    if (req.op === "load") {
      post({ type: "result", id: req.id, ok: true, result: await load(req.db, { url: req.url }, req.id) });
    } else if (req.op === "loadData") {
      post({ type: "result", id: req.id, ok: true, result: await load(req.db, { graph: req.graph }, req.id) });
    } else if (req.op === "query") {
      post({ type: "result", id: req.id, ok: true, result: exec(dbFor(req.db), req.cypher, req.params) });
    } else if (req.op === "batch") {
      const db = dbFor(req.db);
      const out = req.statements.map((s) => exec(db, s.cypher, s.params));
      post({ type: "result", id: req.id, ok: true, result: out });
    } else if (req.op === "drop") {
      dbs.get(req.db)?.free();
      dbs.delete(req.db);
      post({ type: "result", id: req.id, ok: true, result: null });
    }
  } catch (err) {
    if (isWasmTrap(err)) broken = true;
    post({ type: "result", id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
