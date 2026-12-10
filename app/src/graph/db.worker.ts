/// <reference lib="webworker" />
/**
 * The Relate engine, running in a dedicated Web Worker so loading and queries
 * never block the page. The worker downloads the demo graph, loads it with the
 * same statements as data/pipeline/loader.py, and then answers Cypher queries.
 */
import init, { RelateDb } from "@relate/relate-wasm";
import { isWasmTrap } from "@relate/relate-wasm/trap.js";
import wasmUrl from "@relate/relate-wasm/relate_bg.wasm?url";
import schemaSrc from "../../../queries/schema.cypher?raw";
import deriveSrc from "../../../queries/derive.cypher?raw";
import { splitStatements } from "./queries";
import type { DbRequest, DbResponse, GraphFile, LoadInfo } from "./protocol";

declare const self: DedicatedWorkerGlobalScope;

let db: RelateDb | null = null;
let broken = false;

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
];
const NODE_LABELS = ["Conference", "Person", "Institution", "Topic", "Work", "Submission"];

function post(msg: DbResponse) {
  self.postMessage(msg);
}

function exec(cypher: string, params?: unknown) {
  if (!db) throw new Error("The graph is not loaded yet.");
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

async function load(url: string, id: number): Promise<LoadInfo> {
  const t0 = performance.now();
  const progress = (step: string, pct: number) => post({ type: "progress", id, step, pct });

  progress("Starting the Relate engine (WebAssembly)", 4);
  await init({ module_or_path: wasmUrl });
  db = new RelateDb();
  const engineMs = performance.now() - t0;

  progress("Downloading the publication graph", 14);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download the graph (${res.status}).`);
  const graph = (await res.json()) as GraphFile;

  progress("Creating the schema and indexes", 22);
  for (const s of splitStatements(schemaSrc)) exec(s);

  const batch = 2000;
  let done = 0;
  const totalNodes = NODE_LABELS.reduce((n, l) => n + (graph.nodes[l]?.length || 0), 0);
  for (const label of NODE_LABELS) {
    const rows = graph.nodes[label] || [];
    for (let i = 0; i < rows.length; i += batch) {
      exec(`UNWIND $rows AS row CREATE (n:${label}) SET n = row`, { rows: rows.slice(i, i + batch) });
      done += Math.min(batch, rows.length - i);
      progress(`Loading nodes: ${done.toLocaleString()} of ${totalNodes.toLocaleString()}`, 22 + (done / totalNodes) * 28);
    }
  }

  const totalRels = REL_SPECS.reduce((n, [t]) => n + (graph.rels[t]?.length || 0), 0);
  done = 0;
  for (const [type, start, end, props] of REL_SPECS) {
    const rows = graph.rels[type] || [];
    const assign = props.map((p, i) => `${p}: row[${i + 2}]`).join(", ");
    const stmt =
      `UNWIND $rows AS row MATCH (a:${start} {id: row[0]}) MATCH (b:${end} {id: row[1]}) ` +
      `CREATE (a)-[:${type}${assign ? ` {${assign}}` : ""}]->(b)`;
    for (let i = 0; i < rows.length; i += batch) {
      exec(stmt, { rows: rows.slice(i, i + batch) });
      done += Math.min(batch, rows.length - i);
      progress(`Loading relationships: ${done.toLocaleString()} of ${totalRels.toLocaleString()}`, 50 + (done / totalRels) * 38);
    }
  }

  progress("Adding expertise vectors and the vector index", 90);
  const dim = graph.meta.embedding.dim;
  exec(`UNWIND $rows AS row MATCH (n:Person {id: row.id}) SET n.expertise = vector(row.v, ${dim}, FLOAT32)`, {
    rows: Object.entries(graph.vectors.Reviewer).map(([id, v]) => ({ id, v })),
  });
  exec(`UNWIND $rows AS row MATCH (n:Submission {id: row.id}) SET n.embedding = vector(row.v, ${dim}, FLOAT32)`, {
    rows: Object.entries(graph.vectors.Submission).map(([id, v]) => ({ id, v })),
  });

  progress("Deriving roles and FAVORED edges with Cypher", 95);
  for (const s of splitStatements(deriveSrc)) exec(s);
  exec(
    "CREATE VECTOR INDEX reviewer_expertise IF NOT EXISTS FOR (p:Reviewer) ON (p.expertise) " +
      `OPTIONS {indexConfig: {\`vector.dimensions\`: ${dim}, \`vector.similarity_function\`: 'cosine'}}`,
  );

  const counts = exec("MATCH (n) RETURN count(n) AS nodes").rows[0] as { nodes: number };
  const rels = exec("MATCH ()-[r]->() RETURN count(r) AS rels").rows[0] as { rels: number };
  const version = exec(
    "CALL dbms.components() YIELD name, versions WHERE name = 'Relate' RETURN versions[0] AS v",
  ).rows[0] as { v: string } | undefined;
  progress("Ready", 100);
  return {
    meta: graph.meta,
    nodes: counts.nodes,
    relationships: rels.rels,
    engineVersion: version?.v || "",
    loadMs: Math.round(performance.now() - t0),
    engineMs: Math.round(engineMs),
  };
}

self.onmessage = async (ev: MessageEvent<DbRequest>) => {
  const req = ev.data;
  if (broken) {
    post({ type: "result", id: req.id, ok: false, error: "The graph engine stopped. Reload the page." });
    return;
  }
  try {
    if (req.op === "load") {
      const info = await load(req.url, req.id);
      post({ type: "result", id: req.id, ok: true, result: info });
    } else if (req.op === "query") {
      post({ type: "result", id: req.id, ok: true, result: exec(req.cypher, req.params) });
    } else if (req.op === "batch") {
      const out = req.statements.map((s) => exec(s.cypher, s.params));
      post({ type: "result", id: req.id, ok: true, result: out });
    }
  } catch (err) {
    if (isWasmTrap(err)) broken = true;
    post({ type: "result", id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
