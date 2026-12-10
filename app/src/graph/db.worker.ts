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
import wasmUrl from "@relate/relate-wasm/relate_bg.wasm?url";
import schemaSrc from "../../../queries/schema.cypher?raw";
import deriveSrc from "../../../queries/derive.cypher?raw";
import { splitStatements } from "./queries";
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

/** Size of the engine file (set at build time), so the loading screen can show real progress. */
declare const __RELATE_WASM_BYTES__: number | undefined;
const WASM_BYTES = typeof __RELATE_WASM_BYTES__ === "number" ? __RELATE_WASM_BYTES__ : 0;
/** Give up on a download that receives nothing for this long, and try once more. */
const STALL_MS = 25_000;

class StalledError extends Error {}

/**
 * Download the engine ourselves instead of letting the loader do it: every chunk that arrives
 * moves the progress bar, and a download that stops receiving data is cancelled instead of
 * leaving the page waiting forever. The stream still compiles while it downloads.
 */
async function downloadEngine(onProgress: (got: number) => void): Promise<Response> {
  const ctl = new AbortController();
  let timer = setTimeout(() => ctl.abort(new StalledError("stalled")), STALL_MS);
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctl.abort(new StalledError("stalled")), STALL_MS);
  };
  const res = await fetch(wasmUrl, { signal: ctl.signal }).catch((err) => {
    clearTimeout(timer);
    throw ctl.signal.aborted ? new StalledError("stalled") : err;
  });
  if (!res.ok || !res.body) {
    clearTimeout(timer);
    throw new Error(`Could not download the Relate engine (HTTP ${res.status}).`);
  }
  alive();
  let got = 0;
  const counted = res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, out) {
        got += chunk.byteLength;
        alive();
        onProgress(got);
        out.enqueue(chunk);
      },
      flush() {
        clearTimeout(timer);
      },
    }),
  );
  return new Response(counted, { headers: { "Content-Type": "application/wasm" } });
}

function startEngine(progress: (step: string, pct: number) => void): Promise<void> {
  if (engine) return engine;
  let shown = -1;
  const onBytes = (got: number) => {
    const pct = WASM_BYTES ? Math.min(1, got / WASM_BYTES) : 0;
    const whole = Math.floor(pct * 100);
    if (whole === shown) return;
    shown = whole;
    progress(WASM_BYTES ? `Downloading the Relate engine (WebAssembly): ${whole}%` : `Downloading the Relate engine: ${(got / 1e6).toFixed(1)} MB`, 4 + 36 * pct);
  };
  engine = (async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        await init({ module_or_path: downloadEngine(onBytes) });
        return;
      } catch (err) {
        const stalled = err instanceof StalledError || (err as Error)?.name === "AbortError";
        if (stalled && attempt < 2) {
          shown = -1;
          progress("The download stopped; trying again", 4);
          continue;
        }
        throw new Error(stalled ? "The Relate engine download stopped receiving data. Check the connection and reload." : (err as Error)?.message || String(err));
      }
    }
  })();
  engine.catch(() => {
    engine = null;
  });
  return engine;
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
  // Download the graph while the engine compiles, not after.
  const download =
    "url" in source
      ? fetch(source.url).then(async (res) => {
          if (!res.ok) throw new Error(`Could not download the graph (${res.status}).`);
          return (await res.json()) as GraphFile;
        })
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
