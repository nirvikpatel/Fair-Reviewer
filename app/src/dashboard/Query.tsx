import { useEffect, useMemo, useState } from "react";
import { Play } from "lucide-react";
import { graph } from "../graph/client";
import { QUERIES } from "../graph/queries";
import { policyParams } from "../graph/analysis";
import { useReady } from "../state/data";
import { Button, Card, Disclosure, Empty, Kbd, PageHeader, Segmented, Spinner } from "../components/ui";
import { PathGraph } from "../components/PathGraph";
import { CONSOLE_KEY } from "../components/CypherBlock";
import type { EvidenceGraph, GNode } from "../graph/evidence";

const EXTRA = [
  {
    name: "the-ring-as-a-path",
    description: "The ring's four-step cycle, returned as a path.",
    cypher: "MATCH p = (a:Reviewer {id: 'SYN-P1'})-[:FAVORED]->{4}(a)\nRETURN p LIMIT 1",
  },
  {
    name: "hidden-ties-as-paths",
    description: "Two-hop co-author paths from one ring member to other reviewers.",
    cypher: "MATCH p = (a:Person {id: 'SYN-P1'})-[:COAUTHOR]-(hub:Person)-[:COAUTHOR]-(b:Reviewer)\nWHERE b <> a\nRETURN p LIMIT 10",
  },
  {
    name: "schema-overview",
    description: "Which labels connect through which relationship types, and how often.",
    cypher: "MATCH (a)-[r]->(b)\nRETURN labels(a)[0] AS from, type(r) AS rel, labels(b)[0] AS to, count(*) AS n\nORDER BY n DESC",
  },
  {
    name: "most-connected-reviewers",
    description: "Reviewers with the most recent co-authors in the graph.",
    cypher: "MATCH (r:Reviewer)-[c:COAUTHOR]-(x:Person)\nWHERE c.lastYear >= 2022\nRETURN r.name AS reviewer, count(DISTINCT x) AS recentCoauthors\nORDER BY recentCoauthors DESC LIMIT 10",
  },
];

const HIDE = new Set(["expertise", "embedding"]);

function clean(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.kind === "node" || o.kind === "relationship") {
      return { ...o, properties: Object.fromEntries(Object.entries((o.properties as Record<string, unknown>) || {}).filter(([k]) => !HIDE.has(k))) };
    }
    if ("dim" in o && "values" in o) return `vector(${o.dim})`;
    return Object.fromEntries(Object.entries(o).filter(([k]) => !HIDE.has(k)).map(([k, x]) => [k, clean(x)]));
  }
  return v;
}

function toGraph(rows: Record<string, unknown>[]): EvidenceGraph | null {
  const nodes = new Map<string, GNode>();
  const edges: EvidenceGraph["edges"] = [];
  const seen = new Set<string>();
  const visit = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (o.kind === "node") {
      const labels = (o.labels as string[]) || [];
      const p = (o.properties as Record<string, unknown>) || {};
      const kind: GNode["kind"] = labels.includes("Submission") ? "submission" : labels.includes("Institution") ? "institution"
        : p.synthetic && labels.includes("Reviewer") ? "ring" : labels.includes("Reviewer") ? "reviewer" : labels.includes("Person") ? "person" : "work";
      nodes.set(`n${o.id}`, { id: `n${o.id}`, label: String(p.name || p.title || p.id || labels[0] || o.id).slice(0, 40), kind, synthetic: Boolean(p.synthetic), sub: labels.filter((l) => l !== "Author" && l !== "Person").join(", ") || labels[0] });
    } else if (o.kind === "relationship") {
      const key = String(o.id);
      if (seen.has(key)) return;
      seen.add(key);
      const t = String(o.type);
      edges.push({ id: `r${o.id}`, source: `n${o.start_node}`, target: `n${o.end_node}`, label: t, kind: t === "FAVORED" ? "ring" : t === "COAUTHOR" ? "soft" : "plain" });
    } else {
      Object.values(o).forEach(visit);
    }
  };
  rows.forEach((r) => Object.values(r).forEach(visit));
  return nodes.size ? { nodes: [...nodes.values()], edges: edges.filter((e) => nodes.has(e.source) && nodes.has(e.target)) } : null;
}

const cell = (v: unknown) => (v === null || v === undefined ? "null" : typeof v === "string" ? v : JSON.stringify(v));

/** For your own committee: the same examples without the demo's planted ids. */
const OWN_EXTRA = [
  {
    name: "hidden-ties-as-paths",
    description: "Two-hop co-author paths from reviewers to paper authors they never wrote with.",
    cypher:
      "MATCH p = (r:Reviewer)-[:COAUTHOR]-(m:Person)-[:COAUTHOR]-(a:Author)\nWHERE r <> a AND NOT (r)-[:COAUTHOR]-(a)\nRETURN p LIMIT 12",
  },
  {
    name: "any-ring-as-a-path",
    description: "A cycle of favourable reviews, if your bids and scores contain one.",
    cypher: "MATCH p = (a:Reviewer)-[:FAVORED]->{2,6}(a)\nRETURN p LIMIT 1",
  },
  EXTRA[2],
  EXTRA[3],
];

export default function Query() {
  const { base, policy, analysis } = useReady();
  const own = base.mode === "own";
  const defaults = useMemo(() => {
    if (!own) return { ...policyParams(policy, base.conferenceYear), submission: "S-05", k: 5, members: ["SYN-P1", "SYN-P2", "SYN-P3", "SYN-P4"], from: "SYN-P1", to: "SYN-P4" };
    const tie = [...analysis.conflicts.values()].find((c) => c.severity === "soft") || [...analysis.conflicts.values()][0];
    const author = tie ? base.submissionById.get(tie.submission)?.authors[0] : undefined;
    return {
      ...policyParams(policy, base.conferenceYear),
      submission: base.submissions[0]?.id || "S-01",
      k: 5,
      members: analysis.rings[0]?.members || base.reviewers.slice(0, 4),
      from: tie?.reviewer || base.reviewers[0],
      to: author || base.reviewers[1] || base.reviewers[0],
    };
  }, [own, policy, base, analysis]);
  const library = useMemo(() => [...(own ? OWN_EXTRA : EXTRA), ...QUERIES.map((q) => ({ name: q.name, description: q.description, cypher: q.cypher }))], [own]);
  const [selected, setSelected] = useState(library[0].name);
  const [cypher, setCypher] = useState(library[0].cypher);
  const [params, setParams] = useState("{}");
  const [result, setResult] = useState<{ columns: string[]; rows: Record<string, unknown>[]; ms: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<"graph" | "table">("graph");

  const run = async (text = cypher, p = params) => {
    setRunning(true);
    setError(null);
    try {
      const t0 = performance.now();
      const res = await graph.query(text, p.trim() ? JSON.parse(p) : {});
      setResult({ columns: res.columns, rows: res.rows.map((r) => clean(r) as Record<string, unknown>), ms: res.elapsedMs || Math.round(performance.now() - t0) });
    } catch (e) {
      setError((e as Error).message);
      setResult(null);
    } finally {
      setRunning(false);
    }
  };

  const pick = (name: string) => {
    const q = library.find((x) => x.name === name);
    if (!q) return;
    setSelected(name);
    setCypher(q.cypher);
    const needed = Object.fromEntries([...q.cypher.matchAll(/\$(\w+)/g)].map((m) => [m[1], (defaults as Record<string, unknown>)[m[1]] ?? null]));
    const ps = JSON.stringify(needed);
    setParams(ps);
    run(q.cypher, ps);
  };

  useEffect(() => {
    const saved = sessionStorage.getItem(CONSOLE_KEY);
    if (saved) {
      sessionStorage.removeItem(CONSOLE_KEY);
      try {
        const { cypher: c, params: p } = JSON.parse(saved);
        setSelected("");
        setCypher(c);
        const ps = JSON.stringify(p || {});
        setParams(ps);
        run(c, ps);
        return;
      } catch {
        /* ignore */
      }
    }
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const g = useMemo(() => (result ? toGraph(result.rows) : null), [result]);
  const log = graph.log.filter((l) => l.db === base.mode);
  const desc = library.find((x) => x.name === selected)?.description;

  return (
    <div>
      <PageHeader title="Cypher console" description="Run Cypher against the same Relate graph the dashboard uses, in this tab. The library holds every query behind the screens, from the repository's queries/*.cypher files." />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
          <select className="h-9 rounded-md border bg-background px-2 text-sm sm:w-72" value={selected} onChange={(e) => pick(e.target.value)} aria-label="Query library">
            <option value="" disabled>Custom query</option>
            {library.map((q) => <option key={q.name} value={q.name}>{q.name}</option>)}
          </select>
          {desc && <p className="text-[13px] text-muted-foreground">{desc}</p>}
        </div>
        <div className="p-4">
          <textarea
            className="min-h-[140px] w-full resize-y rounded-md border bg-subtle p-3 font-mono text-[13px] leading-relaxed outline-none focus:border-ring"
            spellCheck={false}
            value={cypher}
            onChange={(e) => { setCypher(e.target.value); setSelected(""); }}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run(); }}
            aria-label="Cypher query"
          />
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input className="h-9 flex-1 rounded-md border bg-background px-3 font-mono text-[12.5px] outline-none focus:border-ring" value={params} onChange={(e) => setParams(e.target.value)} aria-label="Parameters as JSON" />
            <Button variant="primary" onClick={() => run()} disabled={running}>
              {running ? <Spinner size={14} className="border-t-primary-foreground" /> : <Play size={14} />} Run <span className="hidden text-xs opacity-60 sm:inline">Ctrl Enter</span>
            </Button>
          </div>
        </div>
      </Card>

      {error && <div className="mt-4 rounded-lg border border-conflict/30 bg-conflict-soft px-4 py-3 font-mono text-[12.5px] text-conflict">{error}</div>}
      {result && (
        <Card className="mt-4">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3 text-[13px] text-muted-foreground">
            <span>{result.rows.length} rows · {result.ms} ms</span>
            {g && <Segmented value={view} onChange={setView} options={[{ value: "graph", label: "Graph" }, { value: "table", label: "Table" }]} />}
          </div>
          <div className="p-4">
            {result.rows.length === 0 ? (
              <Empty>No rows.</Empty>
            ) : view === "graph" && g ? (
              <PathGraph data={g} layout={g.nodes.length > 12 ? "circle" : "chain"} height={420} legend={false} />
            ) : (
              <div className="max-h-[520px] overflow-auto">
                <table className="w-full text-[12.5px]">
                  <thead className="table-head sticky top-0 border-b bg-background">
                    <tr>{result.columns.map((c) => <th key={c} className="font-mono">{c}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y">
                    {result.rows.slice(0, 300).map((r, i) => (
                      <tr key={i} className="table-row">
                        {result.columns.map((c) => <td key={c} className="max-w-[420px] break-words font-mono">{cell(r[c])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      )}

      <div className="mt-6">
        <Disclosure summary={`Every query the dashboard has run on this graph (${log.length})`}>
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {log.slice(0, 60).map((l, i) => (
              <li key={i} className="rounded-md bg-subtle p-2">
                <div className="mb-1 text-[11px] text-muted-foreground">{l.ms} ms · {l.rows} rows</div>
                <pre className="whitespace-pre-wrap font-mono text-[11.5px]">{l.cypher.slice(0, 400)}</pre>
              </li>
            ))}
          </ul>
        </Disclosure>
        <p className="mt-3 text-xs text-muted-foreground">Tip: <Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd> runs the query. Writes stay in this tab until you reload.</p>
      </div>
    </div>
  );
}
