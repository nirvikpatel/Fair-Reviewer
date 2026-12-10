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
import { graph } from "../graph/client";

const STORE_KEY = "fair-reviewer.ledger.v1";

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

function saved(): LedgerRecord[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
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
    localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(-200)));
  } catch {
    /* storage full or disabled: the in-graph ledger still works */
  }
}

const TARGETS = `UNWIND $targets AS t
  OPTIONAL MATCH (p:Person {id: t}) OPTIONAL MATCH (s:Submission {id: t})
  WITH x, coalesce(p, s) AS n WHERE n IS NOT NULL`;

async function write(rec: LedgerRecord) {
  if (rec.type === "decision") {
    await graph.query(
      `CREATE (x:Decision {id: $id, kind: $kind, note: $note, at: $at})
       WITH x ${TARGETS} CREATE (x)-[:ON]->(n)`,
      rec,
    );
    return;
  }
  await graph.query(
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
    await graph.query(
      `MATCH (x:AgentRun {id: $id})
       CREATE (x)-[:CALLED {step: $step}]->(t:ToolCall {tool: $tool, args: $args})
       WITH t AS x ${TARGETS} CREATE (x)-[:TOUCHED]->(n)`,
      { id: rec.id, step: i + 1, tool: s.tool, args: s.args, targets: s.touched.slice(0, 40) },
    );
  }
  for (const c of rec.citations) {
    await graph.query(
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

export async function initLedger() {
  for (const rec of saved()) {
    try {
      await write(rec);
    } catch {
      /* skip a record that no longer matches the graph */
    }
  }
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

export function clearLedger() {
  localStorage.removeItem(STORE_KEY);
}
