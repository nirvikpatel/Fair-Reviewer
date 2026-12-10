import { useEffect, useMemo, useState } from "react";
import { Clock, Database, History, Network, Play, Table2 } from "lucide-react";
import { graph } from "../graph/client";
import { QUERIES } from "../graph/queries";
import { policyParams } from "../graph/analysis";
import { useReady } from "../state/data";
import { Card, CardTitle, cx, Empty, PageHeader, Spinner } from "../components/ui";
import { PathGraph } from "../components/PathGraph";
import { CONSOLE_KEY } from "../components/CypherBlock";
import type { EvidenceGraph, GNode } from "../graph/evidence";

const EXTRA = [
  {
    name: "schema-overview",
    description: "Which labels are connected by which relationship types, and how often.",
    cypher: "MATCH (a)-[r]->(b)\nRETURN labels(a)[0] AS from, type(r) AS rel, labels(b)[0] AS to, count(*) AS n\nORDER BY n DESC",
  },
  {
    name: "most-connected-reviewers",
    description: "Reviewers with the most recent co-authors in the graph.",
    cypher: "MATCH (r:Reviewer)-[c:COAUTHOR]-(x:Person)\nWHERE c.lastYear >= 2022\nRETURN r.name AS reviewer, count(DISTINCT x) AS recentCoauthors\nORDER BY recentCoauthors DESC LIMIT 10",
  },
  {
    name: "a-hidden-tie-as-a-path",
    description: "Two-hop co-author paths from a ring member to the others: the hidden ties, returned as paths.",
    cypher: "MATCH p = (a:Person {id: 'SYN-P1'})-[:COAUTHOR]-(hub:Person)-[:COAUTHOR]-(b:Reviewer)\nWHERE b <> a\nRETURN p LIMIT 10",
  },
  {
    name: "favored-cycle-as-a-path",
    description: "The ring's cycle, returned as a path you can see as a graph.",
    cypher: "MATCH p = (a:Reviewer {id: 'SYN-P1'})-[:FAVORED]->{4}(a)\nRETURN p LIMIT 1",
  },
  {
    name: "audit-ledger",
    description: "Decisions and AI runs recorded in the graph, with what they touched.",
    cypher: "MATCH (x)\nWHERE x:Decision OR x:AgentRun\nOPTIONAL MATCH (x)-[:ON|CALLED]->(y)\nRETURN labels(x)[0] AS kind, x.at AS at, coalesce(x.kind, x.question) AS what, count(y) AS links\nORDER BY at DESC LIMIT 25",
  },
];

const HIDE = new Set(["expertise", "embedding"]);

function clean(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.kind === "node" || o.kind === "relationship") {
      const props = Object.fromEntries(Object.entries((o.properties as Record<string, unknown>) || {}).filter(([k]) => !HIDE.has(k)));
      return { ...o, properties: props };
    }
    if ("dim" in o && "values" in o) return `vector(${o.dim})`;
    return Object.fromEntries(Object.entries(o).filter(([k]) => !HIDE.has(k)).map(([k, x]) => [k, clean(x)]));
  }
  return v;
}

function toGraph(rows: Record<string, unknown>[]): EvidenceGraph | null {
  const nodes = new Map<string, GNode>();
  const edges: EvidenceGraph["edges"] = [];
  const seenRel = new Set<string>();
  const visit = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (o.kind === "node") {
      const labels = (o.labels as string[]) || [];
      const p = (o.properties as Record<string, unknown>) || {};
      const kind: GNode["kind"] = labels.includes("Submission") ? "submission" : labels.includes("Institution") ? "institution"
        : p.synthetic && labels.includes("Reviewer") ? "ring" : labels.includes("Reviewer") ? "reviewer" : labels.includes("Work") ? "work" : labels.includes("Person") ? "person" : "work";
      nodes.set(`n${o.id}`, { id: `n${o.id}`, label: String(p.name || p.title || p.id || labels[0] || o.id).slice(0, 40), kind, synthetic: Boolean(p.synthetic), sub: labels.filter((l) => l !== "Author").join(":") });
    } else if (o.kind === "relationship") {
      const key = String(o.id);
      if (seenRel.has(key)) return;
      seenRel.add(key);
      const t = String(o.type);
      edges.push({ id: `r${o.id}`, source: `n${o.start_node}`, target: `n${o.end_node}`, label: t, kind: t === "FAVORED" ? "ring" : t === "COAUTHOR" ? "soft" : "plain" });
    } else {
      Object.values(o).forEach(visit);
    }
  };
  rows.forEach((r) => Object.values(r).forEach(visit));
  const valid = edges.filter((e) => nodes.has(e.source) && nodes.has(e.target));
  return nodes.size ? { nodes: [...nodes.values()], edges: valid } : null;
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}

export default function Explore() {
  const { base, policy } = useReady();
  const defaults = useMemo(() => ({ ...policyParams(policy, base.conferenceYear), submission: "S-05", k: 5, members: ["SYN-P1", "SYN-P2", "SYN-P3", "SYN-P4"], from: "SYN-P1", to: "SYN-P4" }), [policy, base]);
  const library = useMemo(() => [...QUERIES.map((q) => ({ name: q.name, description: q.description, cypher: q.cypher })), ...EXTRA], []);
  const [cypher, setCypher] = useState(library.find((x) => x.name === "favored-cycle-as-a-path")!.cypher);
  const [params, setParams] = useState("{}");
  const [result, setResult] = useState<{ columns: string[]; rows: Record<string, unknown>[]; ms: number; stats: Record<string, number> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<"table" | "graph">("graph");
  const [showLog, setShowLog] = useState(false);

  const run = async (text = cypher, p = params) => {
    setRunning(true);
    setError(null);
    try {
      const parsed = p.trim() ? JSON.parse(p) : {};
      const t0 = performance.now();
      const res = await graph.query(text, parsed);
      setResult({ columns: res.columns, rows: res.rows.map((r) => clean(r) as Record<string, unknown>), ms: res.elapsedMs || Math.round(performance.now() - t0), stats: res.stats });
    } catch (e) {
      setError((e as Error).message);
      setResult(null);
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    const saved = sessionStorage.getItem(CONSOLE_KEY);
    if (saved) {
      sessionStorage.removeItem(CONSOLE_KEY);
      try {
        const { cypher: c, params: p } = JSON.parse(saved);
        setCypher(c);
        const ps = JSON.stringify(p || {}, null, 0);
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
  const pick = (name: string) => {
    const q = library.find((x) => x.name === name);
    if (!q) return;
    setCypher(q.cypher);
    const needed = Object.fromEntries([...q.cypher.matchAll(/\$(\w+)/g)].map((m) => [m[1], (defaults as Record<string, unknown>)[m[1]] ?? null]));
    const ps = JSON.stringify(needed);
    setParams(ps);
    run(q.cypher, ps);
  };

  return (
    <div className="fade-up space-y-6">
      <PageHeader eyebrow="Explore with Relate" title="Cypher console">
        Run any Cypher against the same in-browser Relate graph the app uses. The library holds every query behind the screens, loaded from
        the repo's <span className="font-mono text-[13px] text-slate-300">queries/*.cypher</span> files. Writes stay in this tab.
      </PageHeader>
      <div className="grid gap-6 xl:grid-cols-[300px_1fr]">
        <Card className="max-h-[680px] overflow-y-auto p-3">
          <div className="label mb-2 px-2 pt-1 flex items-center gap-1.5"><Database size={12} /> Query library</div>
          <ul className="space-y-0.5">
            {library.map((q) => (
              <li key={q.name}>
                <button onClick={() => pick(q.name)} className="w-full rounded-lg px-2.5 py-2 text-left hover:bg-white/[0.05]">
                  <div className="font-mono text-[12.5px] text-brand-300">{q.name}</div>
                  <div className="line-clamp-2 text-[12px] text-slate-400">{q.description}</div>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="min-w-0 space-y-4">
          <Card>
            <textarea
              className="input min-h-[150px] resize-y font-mono text-[13px] leading-relaxed"
              spellCheck={false}
              value={cypher}
              onChange={(e) => setCypher(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run();
              }}
              aria-label="Cypher query"
            />
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input className="input font-mono text-[12.5px]" value={params} onChange={(e) => setParams(e.target.value)} aria-label="Parameters as JSON" placeholder='{"submission": "S-05"}' />
              <button className="btn-primary shrink-0" onClick={() => run()} disabled={running}>
                {running ? <Spinner size={14} /> : <Play size={14} />} Run <span className="hidden text-[11px] opacity-70 sm:inline">Ctrl+Enter</span>
              </button>
            </div>
          </Card>
          {error && <div className="rounded-xl border border-hard-400/30 bg-hard-500/[0.07] px-4 py-3 font-mono text-[12.5px] text-hard-200">{error}</div>}
          {result && (
            <Card>
              <CardTitle
                icon={view === "graph" && g ? <Network size={16} /> : <Table2 size={16} />}
                right={
                  <div className="flex items-center gap-3 text-[12px] text-slate-400">
                    <span className="flex items-center gap-1"><Clock size={12} /> {result.ms} ms</span>
                    <span>{result.rows.length} rows</span>
                    {g && (
                      <div className="flex rounded-lg bg-white/[0.05] p-0.5">
                        {(["graph", "table"] as const).map((v) => (
                          <button key={v} onClick={() => setView(v)} className={cx("rounded-md px-2 py-0.5", view === v ? "bg-brand-500 text-white" : "")}>{v}</button>
                        ))}
                      </div>
                    )}
                  </div>
                }
              >
                Result
              </CardTitle>
              {result.rows.length === 0 ? (
                <Empty>No rows. {Object.entries(result.stats || {}).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(", ")}</Empty>
              ) : view === "graph" && g ? (
                <PathGraph data={g} layout={g.nodes.length > 14 ? "circle" : "chain"} height={440} />
              ) : (
                <div className="max-h-[520px] overflow-auto">
                  <table className="w-full text-[12.5px]">
                    <thead className="table-head sticky top-0 bg-ink-850">
                      <tr>{result.columns.map((c) => <th key={c} className="font-mono">{c}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {result.rows.slice(0, 300).map((r, i) => (
                        <tr key={i} className="table-row">
                          {result.columns.map((c) => <td key={c} className="max-w-[420px] break-words font-mono text-slate-300">{cell(r[c])}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
          <Card>
            <button className="flex w-full items-center gap-2 text-left text-[14px] font-semibold text-white" onClick={() => setShowLog(!showLog)}>
              <History size={16} className="text-brand-300" /> Every query this app has run ({graph.log.length})
            </button>
            {showLog && (
              <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                {graph.log.slice(0, 60).map((l, i) => (
                  <li key={i} className="rounded-lg bg-black/30 p-2">
                    <div className="mb-1 flex gap-3 text-[11px] text-slate-500"><span>{l.ms} ms</span><span>{l.rows} rows</span></div>
                    <pre className="whitespace-pre-wrap font-mono text-[11.5px] text-slate-300">{l.cypher.slice(0, 400)}</pre>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
