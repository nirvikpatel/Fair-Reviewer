import { useCallback, useEffect, useState } from "react";
import { Bot, Download, Gavel, ScrollText, Trash2 } from "lucide-react";
import { graph } from "../graph/client";
import { clearLedger, exportLedger, onLedgerChange } from "../ledger/ledger";
import { download } from "../lib/download";
import { Badge, Card, CardTitle, Empty, PageHeader } from "../components/ui";
import { CypherBlock } from "../components/CypherBlock";

interface DecisionRow { id: string; kind: string; note: string; at: string; targets: string[] }
interface RunRow { id: string; question: string; model: string; at: string; steps: number; verified: number; unverified: number; costUsd: number; answer: string }
interface StepRow { step: number; tool: string; args: string; touched: string[] }

const DECISIONS = `MATCH (d:Decision)
OPTIONAL MATCH (d)-[:ON]->(n)
RETURN d.id AS id, d.kind AS kind, d.note AS note, d.at AS at, collect(coalesce(n.name, n.id)) AS targets
ORDER BY at DESC`;
const RUNS = `MATCH (r:AgentRun)
RETURN r.id AS id, r.question AS question, r.model AS model, r.at AS at, r.steps AS steps,
       r.verified AS verified, r.unverified AS unverified, r.costUsd AS costUsd, r.answer AS answer
ORDER BY at DESC`;
const TOUCHED = `MATCH (:AgentRun)-[:CALLED]->(:ToolCall)-[:TOUCHED]->(p:Person)
RETURN p.name AS person, count(*) AS lookups
ORDER BY lookups DESC LIMIT 8`;

function RunSteps({ id }: { id: string }) {
  const [rows, setRows] = useState<StepRow[] | null>(null);
  useEffect(() => {
    graph
      .rows<StepRow>(
        `MATCH (:AgentRun {id: $id})-[c:CALLED]->(t:ToolCall)
         OPTIONAL MATCH (t)-[:TOUCHED]->(n)
         RETURN c.step AS step, t.tool AS tool, t.args AS args, collect(coalesce(n.name, n.id))[0..6] AS touched ORDER BY step`,
        { id },
      )
      .then(setRows);
  }, [id]);
  if (!rows) return null;
  return (
    <ol className="mt-2 space-y-1 text-[12.5px]">
      {rows.map((r) => (
        <li key={r.step} className="text-slate-400">
          <span className="text-slate-500">{r.step}.</span> <span className="font-mono text-brand-300">{r.tool}</span> <span className="font-mono text-slate-500">{r.args}</span>
          {r.touched.length > 0 && <span> → {r.touched.join(", ")}</span>}
        </li>
      ))}
    </ol>
  );
}

export default function Audit() {
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [touched, setTouched] = useState<{ person: string; lookups: number }[]>([]);

  const load = useCallback(async () => {
    setDecisions(await graph.rows<DecisionRow>(DECISIONS));
    setRuns(await graph.rows<RunRow>(RUNS));
    setTouched(await graph.rows(TOUCHED));
  }, []);
  useEffect(() => {
    load();
    return onLedgerChange(load);
  }, [load]);

  return (
    <div className="fade-up space-y-6">
      <PageHeader
        eyebrow="Accountability"
        title="Audit log, stored in the graph"
        actions={
          <>
            <button className="btn-ghost" onClick={() => download("fair-reviewer-audit.json", exportLedger(), "application/json")}>
              <Download size={15} /> Export JSON
            </button>
            <button className="btn-ghost" onClick={() => { clearLedger(); }} title="Clears the copy in this browser; the graph keeps it until reload">
              <Trash2 size={15} /> Clear saved copy
            </button>
          </>
        }
      >
        Every chair decision and every AI answer is written into the same Relate graph as the data it is about: decisions link to the people and papers
        they concern, and AI runs link to each tool call, the nodes it touched and the evidence it cited. So "what did the AI look at before it said
        that?" is a graph query. A copy is kept in this browser only.
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<Gavel size={16} />}>Decisions ({decisions.length})</CardTitle>
          {decisions.length === 0 ? (
            <Empty>No decisions yet. Open a conflict, the ring alert or an assignment and record one.</Empty>
          ) : (
            <ul className="space-y-2">
              {decisions.map((d) => (
                <li key={d.id} className="rounded-xl border border-white/[0.06] bg-ink-900/60 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={d.kind.includes("flag") ? "ring" : d.kind.includes("exclude") ? "hard" : "fair"}>{d.kind}</Badge>
                    <span className="text-[11.5px] text-slate-500">{new Date(d.at).toLocaleString()}</span>
                  </div>
                  <p className="mt-1.5 text-[13.5px] text-slate-200">{d.note}</p>
                  <p className="mt-1 text-[12px] text-slate-500">Linked to: {d.targets.join(", ")}</p>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3"><CypherBlock cypher={DECISIONS} /></div>
        </Card>
        <Card>
          <CardTitle icon={<Bot size={16} />}>AI answers ({runs.length})</CardTitle>
          {runs.length === 0 ? (
            <Empty>No AI runs yet. Ask the graph a question.</Empty>
          ) : (
            <ul className="space-y-2">
              {runs.map((r) => (
                <li key={r.id} className="rounded-xl border border-white/[0.06] bg-ink-900/60 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-medium text-white">{r.question}</span>
                    <span className="shrink-0 text-[11.5px] text-slate-500">{new Date(r.at).toLocaleTimeString()}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone="slate">{r.steps} tool calls</Badge>
                    <Badge tone="fair">{r.verified} verified</Badge>
                    {r.unverified > 0 && <Badge tone="hard">{r.unverified} unverified</Badge>}
                    <Badge tone="slate">${Number(r.costUsd).toFixed(4)}</Badge>
                  </div>
                  <RunSteps id={r.id} />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3"><CypherBlock cypher={RUNS} /></div>
        </Card>
      </div>
      <Card>
        <CardTitle icon={<ScrollText size={16} />}>Who did the AI look at most?</CardTitle>
        {touched.length === 0 ? <Empty>Ask a question first.</Empty> : (
          <div className="flex flex-wrap gap-2">
            {touched.map((t) => <Badge key={t.person} tone="brand">{t.person} · {t.lookups}</Badge>)}
          </div>
        )}
        <div className="mt-3"><CypherBlock cypher={TOUCHED} /></div>
      </Card>
    </div>
  );
}
