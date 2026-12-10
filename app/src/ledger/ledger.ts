/**
 * The audit ledger lives in the same Relate graph as the data it talks about.
 *
 *   (:Decision {kind, note, at})-[:ON]->(:Person | :Submission)
 *   (:AgentRun {question, model, at, verified, unverified, costUsd})
 *       -[:CALLED {step}]->(:ToolCall {tool, args})-[:TOUCHED]->(:Person | :Submission)
 *   (:AgentRun)-[:CITED {verified}]->(:Evidence {ref, text})-[:ABOUT]->(...)
 *
 * Records are also kept in localStorage (this browser only) and replayed into
 * the graph on load, so the log survives a page reload.
 */
import { graph, type GraphLike } from "../graph/client";
import type { DbName } from "../graph/protocol";

/** Each graph keeps its own log: the demo's decisions never mix with a real committee's. */
const storeKey = (db: DbName) => (db === "own" ? "fair-reviewer.ledger.own.v1" : "fair-reviewer.ledger.v1");

export interface DecisionRecord {
  type: "decision";
  id: string;
  kind: string;
  note: string;
  at: string;
  targets: string[];
}

export interface AgentRunRecord {
  type: "agent";
  id: string;
  question: string;
  answer: string;
  model: string;
  at: string;
  costUsd: number;
  steps: { tool: string; args: string; touched: string[] }[];
  citations: { ref: string; text: string; verified: boolean; about: string[] }[];
}

export type LedgerRecord = DecisionRecord | AgentRunRecord;

function saved(db: DbName = graph.target): LedgerRecord[] {
  try {
    const raw = localStorage.getItem(storeKey(db));
    const list = raw ? (JSON.parse(raw) as LedgerRecord[]) : [];
    return Array.isArray(list) ? list.slice(-200) : [];
  } catch {
    return [];
  }
}

function persist(rec: LedgerRecord) {
  try {
    const list = saved();
    list.push(rec);
    localStorage.setItem(storeKey(graph.target), JSON.stringify(list.slice(-200)));
  } catch {
    /* storage full or disabled: the in-graph ledger still works */
  }
}

const TARGETS = `UNWIND $targets AS t
  OPTIONAL MATCH (p:Person {id: t}) OPTIONAL MATCH (s:Submission {id: t})
  WITH x, coalesce(p, s) AS n WHERE n IS NOT NULL`;

async function write(rec: LedgerRecord, db: GraphLike = graph) {
  if (rec.type === "decision") {
    await db.query(
      `CREATE (x:Decision {id: $id, kind: $kind, note: $note, at: $at})
       WITH x ${TARGETS} CREATE (x)-[:ON]->(n)`,
      rec,
    );
    return;
  }
  await db.query(
    "CREATE (:AgentRun {id: $id, question: $question, answer: $answer, model: $model, at: $at, costUsd: $costUsd, " +
      "steps: $nSteps, verified: $verified, unverified: $unverified})",
    {
      ...rec,
      nSteps: rec.steps.length,
      verified: rec.citations.filter((c) => c.verified).length,
      unverified: rec.citations.filter((c) => !c.verified).length,
    },
  );
  for (const [i, s] of rec.steps.entries()) {
    await db.query(
      `MATCH (x:AgentRun {id: $id})
       CREATE (x)-[:CALLED {step: $step}]->(t:ToolCall {tool: $tool, args: $args})
       WITH t AS x ${TARGETS} CREATE (x)-[:TOUCHED]->(n)`,
      { id: rec.id, step: i + 1, tool: s.tool, args: s.args, targets: s.touched.slice(0, 40) },
    );
  }
  for (const c of rec.citations) {
    await db.query(
      `MATCH (x:AgentRun {id: $id})
       CREATE (x)-[:CITED {verified: $verified}]->(e:Evidence {ref: $ref, text: $text})
       WITH e AS x ${TARGETS} CREATE (x)-[:ABOUT]->(n)`,
      { id: rec.id, ref: c.ref, text: c.text, verified: c.verified, targets: c.about.slice(0, 20) },
    );
  }
}

let listeners: (() => void)[] = [];
export function onLedgerChange(fn: () => void) {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}

const LINK = (from: string, rel: string, list: string) => `WITH ${from}, ${list} AS targets UNWIND targets AS t
  OPTIONAL MATCH (p:Person {id: t}) OPTIONAL MATCH (s:Submission {id: t})
  WITH ${from}, coalesce(p, s) AS n WHERE n IS NOT NULL CREATE (${from})-[:${rel}]->(n)`;

/**
 * Replay this graph's saved log into it after it loads: four batched queries
 * however long the log is (one query per record made a long log slow to load).
 */
export async function initLedger(name: DbName) {
  const db = graph.on(name);
  const recs = saved(name);
  if (!recs.length) return;
  const decisions = recs.filter((r): r is DecisionRecord => r.type === "decision");
  const runs = recs.filter((r): r is AgentRunRecord => r.type === "agent");
  const run = async (cypher: string, params: Record<string, unknown>) => {
    try {
      await db.query(cypher, params);
    } catch {
      /* a malformed old record must not stop the dashboard from opening */
    }
  };
  if (decisions.length) {
    await run(
      `UNWIND $rows AS rec CREATE (x:Decision {id: rec.id, kind: rec.kind, note: rec.note, at: rec.at}) ${LINK("x", "ON", "rec.targets")}`,
      { rows: decisions.map((d) => ({ id: d.id, kind: d.kind, note: d.note, at: d.at, targets: d.targets || [] })) },
    );
  }
  if (!runs.length) return;
  await run(
    `UNWIND $rows AS rec CREATE (:AgentRun {id: rec.id, question: rec.question, answer: rec.answer, model: rec.model, at: rec.at,
       costUsd: rec.costUsd, steps: rec.nSteps, verified: rec.verified, unverified: rec.unverified})`,
    {
      rows: runs.map((r) => ({
        id: r.id, question: r.question, answer: r.answer, model: r.model, at: r.at, costUsd: r.costUsd,
        nSteps: r.steps.length, verified: r.citations.filter((c) => c.verified).length, unverified: r.citations.filter((c) => !c.verified).length,
      })),
    },
  );
  await run(
    `UNWIND $rows AS st MATCH (x:AgentRun {id: st.run})
     CREATE (x)-[:CALLED {step: st.step}]->(tc:ToolCall {tool: st.tool, args: st.args}) ${LINK("tc", "TOUCHED", "st.targets")}`,
    { rows: runs.flatMap((r) => r.steps.map((s, i) => ({ run: r.id, step: i + 1, tool: s.tool, args: s.args, targets: s.touched.slice(0, 40) }))) },
  );
  await run(
    `UNWIND $rows AS ci MATCH (x:AgentRun {id: ci.run})
     CREATE (x)-[:CITED {verified: ci.verified}]->(e:Evidence {ref: ci.ref, text: ci.text}) ${LINK("e", "ABOUT", "ci.targets")}`,
    { rows: runs.flatMap((r) => r.citations.map((c) => ({ run: r.id, ref: c.ref, text: c.text, verified: c.verified, targets: c.about.slice(0, 20) }))) },
  );
}

export async function record(rec: LedgerRecord) {
  persist(rec);
  await write(rec);
  listeners.forEach((l) => l());
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function recordDecision(kind: string, note: string, targets: string[]) {
  await record({ type: "decision", id: newId("D"), kind, note, at: new Date().toISOString(), targets });
}

export function exportLedger(): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), records: saved() }, null, 2);
}

export function clearLedger(db: DbName = graph.target) {
  localStorage.removeItem(storeKey(db));
}
