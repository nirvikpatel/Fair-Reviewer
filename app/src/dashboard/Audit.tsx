import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import { graph } from "../graph/client";
import { exportLedger, onLedgerChange } from "../ledger/ledger";
import { download } from "../lib/download";
import { Badge, Button, Card, CardBody, CardHeader, Disclosure, Empty, PageHeader } from "../components/ui";
import { Code } from "../components/Code";

interface DecisionRow { id: string; kind: string; note: string; at: string; targets: string[] }
interface RunRow { id: string; question: string; at: string; steps: number; verified: number; unverified: number }
interface StepRow { step: number; tool: string; args: string; touched: string[] }

const DECISIONS = `MATCH (d:Decision)
OPTIONAL MATCH (d)-[:ON]->(n)
RETURN d.id AS id, d.kind AS kind, d.note AS note, d.at AS at,
       collect(coalesce(n.name, n.id)) AS targets
ORDER BY at DESC`;
const RUNS = `MATCH (r:AgentRun)
RETURN r.id AS id, r.question AS question, r.at AS at, r.steps AS steps,
       r.verified AS verified, r.unverified AS unverified
ORDER BY at DESC`;

const KIND_LABEL: Record<string, string> = {
  "exclude-reviewer": "Excluded",
  "accept-risk": "Not disqualifying",
  "approve-assignment": "Approved",
  "flag-ring": "Ring flagged",
};

function RunSteps({ id }: { id: string }) {
  const [rows, setRows] = useState<StepRow[] | null>(null);
  useEffect(() => {
    graph
      .rows<StepRow>(
        `MATCH (:AgentRun {id: $id})-[c:CALLED]->(t:ToolCall)
         OPTIONAL MATCH (t)-[:TOUCHED]->(n)
         RETURN c.step AS step, t.tool AS tool, t.args AS args, collect(coalesce(n.name, n.id))[0..5] AS touched ORDER BY step`,
        { id },
      )
      .then(setRows);
  }, [id]);
  if (!rows) return null;
  return (
    <ol className="mt-2 space-y-1 text-[13px] text-muted-foreground">
      {rows.map((r) => (
        <li key={r.step}>
          {r.step}. <span className="font-mono text-foreground">{r.tool}</span>{r.touched.length > 0 && <> · {r.touched.join(", ")}</>}
        </li>
      ))}
    </ol>
  );
}

export default function Audit() {
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const load = useCallback(async () => {
    setDecisions(await graph.rows<DecisionRow>(DECISIONS));
    setRuns(await graph.rows<RunRow>(RUNS));
  }, []);
  useEffect(() => {
    load();
    return onLedgerChange(load);
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Decisions and AI answers are stored in the same Relate graph as the data, linked to the people and papers they touched. A copy is kept in this browser only."
        actions={<Button onClick={() => download("fair-reviewer-audit.json", exportLedger(), "application/json")}><Download size={15} /> Export</Button>}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={`Decisions (${decisions.length})`} />
          <CardBody className="pt-3">
            {decisions.length === 0 ? (
              <Empty>No decisions yet. Open a conflict, an assignment or the ring alert to record one.</Empty>
            ) : (
              <ul className="divide-y">
                {decisions.map((d) => (
                  <li key={d.id} className="py-3 first:pt-0">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={d.kind === "flag-ring" ? "loop" : d.kind === "exclude-reviewer" ? "conflict" : "clean"}>{KIND_LABEL[d.kind] || d.kind}</Badge>
                      <span className="text-xs text-muted-foreground">{new Date(d.at).toLocaleString()}</span>
                    </div>
                    <p className="mt-1.5 text-sm">{d.note}</p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">Linked to {d.targets.join(", ")}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={`AI answers (${runs.length})`} />
          <CardBody className="pt-3">
            {runs.length === 0 ? (
              <Empty>No AI answers yet. Ask the graph a question.</Empty>
            ) : (
              <ul className="divide-y">
                {runs.map((r) => (
                  <li key={r.id} className="py-3 first:pt-0">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-medium">{r.question}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{new Date(r.at).toLocaleTimeString()}</span>
                    </div>
                    <div className="mt-1 text-[13px] text-muted-foreground">
                      {r.steps} graph steps · {r.verified} citations confirmed{r.unverified ? ` · ${r.unverified} not confirmed` : ""}
                    </div>
                    <RunSteps id={r.id} />
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
      <div className="mt-6">
        <Disclosure summary="The Cypher behind this page">
          <div className="space-y-3">
            <Code code={DECISIONS} caption="decisions" />
            <Code code={RUNS} caption="ai answers" />
          </div>
        </Disclosure>
      </div>
    </div>
  );
}
