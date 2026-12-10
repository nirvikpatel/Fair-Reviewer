import { useEffect, useState } from "react";
import { BookOpen, Database, FlaskConical, Lock, Scale, Share2, TriangleAlert } from "lucide-react";
import { graph } from "../graph/client";
import { useReady } from "../state/data";
import { Card, CardTitle, PageHeader } from "../components/ui";
import { PathGraph } from "../components/PathGraph";
import { CypherBlock } from "../components/CypherBlock";
import type { EvidenceGraph, GNode } from "../graph/evidence";

const SCHEMA = `MATCH (a)-[r]->(b)
WHERE NOT a:Decision AND NOT a:AgentRun AND NOT a:ToolCall AND NOT a:Evidence
RETURN labels(a)[0] AS from, type(r) AS rel, labels(b)[0] AS to, count(*) AS n`;

const KIND: Record<string, GNode["kind"]> = { Person: "reviewer", Submission: "submission", Institution: "institution", Work: "work", Topic: "person" };

export default function About() {
  const { info, base } = useReady();
  const [schema, setSchema] = useState<EvidenceGraph | null>(null);

  useEffect(() => {
    graph.rows<{ from: string; rel: string; to: string; n: number }>(SCHEMA).then((rows) => {
      const labels = new Set(rows.flatMap((r) => [r.from, r.to]));
      setSchema({
        nodes: [...labels].map((l) => ({ id: l, label: l, kind: KIND[l] || "work" })),
        edges: rows.map((r) => ({ id: `${r.from}-${r.rel}-${r.to}`, source: r.from, target: r.to, label: `${r.rel} · ${r.n.toLocaleString()}`, kind: r.rel === "FAVORED" ? "ring" : "plain" })),
      });
    });
  }, []);

  return (
    <div className="fade-up space-y-6">
      <PageHeader eyebrow="How it works" title="Data, graph model and limits">
        Fair Reviewer is a local-first tool for program chairs. The whole analysis runs on Relate, Neo4j's embedded graph database, compiled to
        WebAssembly and running in this tab.
      </PageHeader>

      <Card>
        <CardTitle icon={<Share2 size={16} />}>The graph model (a live query over the loaded graph)</CardTitle>
        {schema && <PathGraph data={schema} layout="circle" height={400} />}
        <div className="mt-3"><CypherBlock cypher={SCHEMA} /></div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<Database size={16} />}>Where the data comes from</CardTitle>
          <ul className="space-y-2.5 text-[13.5px] leading-relaxed text-slate-300">
            <li><b className="text-white">Real (OpenAlex, CC0):</b> {base.counts.works.toLocaleString()} publications from {info.meta.worksWindow[0]}–{info.meta.worksWindow[1]}, {base.counts.people.toLocaleString()} researchers, {base.counts.institutions.toLocaleString()} institutions and their topics. Submissions are real 2025 papers in "{info.meta.topic.name}" used as stand-ins.</li>
            <li><b className="text-white">Synthetic:</b> {info.meta.synthetic.join("; ")}. Real conferences never publish these.</li>
            <li><b className="text-white">Fictional ring:</b> the ring's members, their two shared co-authors, their institutions and their four papers are invented, and marked with a dashed outline.</li>
            <li><b className="text-white">Embeddings:</b> {info.meta.embedding.model} ({info.meta.embedding.dim} dimensions) on Cloudflare Workers AI, over paper abstracts and each reviewer's recent titles.</li>
            <li>Papers with more than {info.meta.maxAuthorsPerWork} authors are ignored for co-authorship, as most conflict policies do.</li>
          </ul>
        </Card>
        <Card>
          <CardTitle icon={<Scale size={16} />}>The rules, as graph patterns</CardTitle>
          <div className="space-y-2">
            {["conflict-author", "conflict-coauthor", "conflict-institution", "conflict-shared-coauthors", "conflict-declared", "ring-cycles"].map((n) => (
              <CypherBlock key={n} name={n} />
            ))}
          </div>
        </Card>
        <Card>
          <CardTitle icon={<Lock size={16} />}>Privacy and security</CardTitle>
          <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] text-slate-300">
            <li>The graph and every query stay in your browser. No reviewing data is uploaded.</li>
            <li>The AI sees only the questions you type and the small tool results it asks for, never the whole graph.</li>
            <li>The Cloudflare Worker fixes the system prompt and tools, validates every request, rate-limits per visitor and stops all AI calls at a hard $5/day budget.</li>
            <li>Strict Content-Security-Policy: scripts only from this site, no third-party trackers, no inline scripts.</li>
            <li>The OpenAlex key (if set) is a server secret and never reaches the browser.</li>
          </ul>
        </Card>
        <Card>
          <CardTitle icon={<TriangleAlert size={16} />}>Limits, honestly</CardTitle>
          <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] text-slate-300">
            <li>OpenAlex sometimes merges two people with the same name, or splits one person in two. Profiles with more than 1,500 works were left out of the committee for that reason.</li>
            <li>Same-institution conflicts use publication affiliations, which can lag a move by a year.</li>
            <li>A conflict is a relationship, not misconduct; a ring alert is a prompt for human review, never proof.</li>
            <li>Hidden ties for a live-added reviewer are found only through people already in the graph.</li>
            <li>The graph is held in memory; a few hundred thousand nodes is the comfortable size for a browser tab.</li>
          </ul>
        </Card>
      </div>

      <Card>
        <CardTitle icon={<BookOpen size={16} />}>Use the same graph outside the app</CardTitle>
        <p className="text-[13.5px] text-slate-300">
          The repository ships the graph as one Relate file, <span className="font-mono text-white">data/conference.rl</span>. Open it with the relate CLI, from Python,
          or serve it to your own AI agent over MCP with <span className="font-mono text-white">relate serve --mcp stdio --database data/conference.rl --read-only</span>.
          The README has the steps. <FlaskConical size={13} className="inline text-ring-300" /> <a className="link" href="https://github.com/nirvikpatel/Fair-Reviewer" target="_blank" rel="noreferrer">github.com/nirvikpatel/Fair-Reviewer</a>
        </p>
      </Card>
    </div>
  );
}
