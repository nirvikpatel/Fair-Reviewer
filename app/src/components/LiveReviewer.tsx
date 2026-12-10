import { useState } from "react";
import { Check, Globe2, Search, UserPlus, X } from "lucide-react";
import { graph } from "../graph/client";
import { useData } from "../state/data";
import { href } from "../lib/router";
import { Badge, Callout, RuleBadge, Spinner } from "./ui";

interface Candidate { id: string; name: string; worksCount: number; citedBy: number; institution: string; orcid: string }
interface LiveWork {
  id: string; title: string; year: number; nAuthors: number;
  topic: { id: string; name: string } | null;
  authors: { id: string; name: string; institutions: { id: string; name: string; country: string }[] }[];
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `Request failed (${res.status})`);
  return body as T;
}

/** Fetch a real researcher from OpenAlex and write them into the graph as a reviewer. */
async function addReviewer(c: Candidate, log: (s: string) => void): Promise<{ coauthors: number; works: number; embedded: boolean }> {
  log("Fetching their 2019–2026 publications from OpenAlex");
  const { works } = await api<{ works: LiveWork[] }>(`/api/openalex/works?author=${encodeURIComponent(c.id)}`);

  log("Writing the reviewer, their papers and affiliations into the graph");
  await graph.query(
    `MERGE (p:Person {id: $id})
     SET p.name = $name, p.institution = $institution, p.worksCount = $worksCount, p.citedBy = $citedBy,
         p.orcid = $orcid, p.reviewer = true, p.live = true, p.synthetic = false, p.external = false,
         p.author = coalesce(p.author, false)
     SET p:Reviewer`,
    c,
  );
  const existing = new Set(
    (await graph.rows<{ id: string }>("MATCH (p:Person) WHERE p.id IN $ids RETURN p.id AS id", {
      ids: [...new Set(works.flatMap((w) => w.authors.map((a) => a.id)))],
    })).map((r) => r.id),
  );
  const pairs = new Map<string, { count: number; first: number; last: number; works: string[] }>();
  const affil = new Map<string, { name: string; country: string; years: number[] }>();
  const topics = new Map<string, { name: string; n: number }>();
  const keptWorks: LiveWork[] = [];
  for (const w of works) {
    if (w.topic) topics.set(w.topic.id, { name: w.topic.name, n: (topics.get(w.topic.id)?.n || 0) + 1 });
    if (!w.authors.length) continue;
    const me = w.authors.find((a) => a.id === c.id);
    for (const i of me?.institutions || []) {
      const cur = affil.get(i.id) || { name: i.name, country: i.country, years: [] };
      cur.years.push(w.year);
      affil.set(i.id, cur);
    }
    const others = w.authors.filter((a) => a.id !== c.id && existing.has(a.id));
    if (others.length) keptWorks.push(w);
    for (const o of others) {
      const cur = pairs.get(o.id) || { count: 0, first: w.year, last: w.year, works: [] };
      cur.count += 1;
      cur.first = Math.min(cur.first, w.year);
      cur.last = Math.max(cur.last, w.year);
      if (cur.works.length < 12) cur.works.push(w.id);
      pairs.set(o.id, cur);
    }
  }
  await graph.query(
    `UNWIND $rows AS row MERGE (w:Work {id: row.id}) ON CREATE SET w.title = row.title, w.year = row.year, w.nAuthors = row.nAuthors, w.synthetic = false
     WITH w, row UNWIND row.authors AS aid MATCH (a:Person {id: aid}) MERGE (a)-[:AUTHORED]->(w)`,
    { rows: keptWorks.map((w) => ({ id: w.id, title: w.title, year: w.year, nAuthors: w.nAuthors, authors: w.authors.map((a) => a.id).filter((id) => id === c.id || existing.has(id)) })) },
  );
  await graph.query(
    `MATCH (me:Person {id: $id}) UNWIND $rows AS row MATCH (o:Person {id: row.other})
     WHERE NOT (me)-[:COAUTHOR]-(o)
     CREATE (me)-[:COAUTHOR {count: row.count, firstYear: row.first, lastYear: row.last, works: row.works}]->(o)`,
    { id: c.id, rows: [...pairs].map(([other, v]) => ({ other, ...v })) },
  );
  await graph.query(
    `MATCH (me:Person {id: $id}) UNWIND $rows AS row
     MERGE (i:Institution {id: row.id}) ON CREATE SET i.name = row.name, i.country = row.country
     MERGE (me)-[a:AFFILIATED]->(i) SET a.firstYear = row.first, a.lastYear = row.last, a.papers = row.papers`,
    { id: c.id, rows: [...affil].map(([id, v]) => ({ id, name: v.name, country: v.country, first: Math.min(...v.years), last: Math.max(...v.years), papers: v.years.length })) },
  );
  await graph.query(
    `MATCH (me:Person {id: $id}) UNWIND $rows AS row
     MERGE (t:Topic {id: row.id}) ON CREATE SET t.name = row.name
     MERGE (me)-[e:EXPERT_IN]->(t) SET e.works = row.n`,
    { id: c.id, rows: [...topics].sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([id, v]) => ({ id, name: v.name, n: v.n })) },
  );

  log("Embedding their publication titles for topic matching (Workers AI)");
  let embedded = false;
  try {
    const text = `Research by ${c.name}: ${works.slice(0, 20).map((w) => w.title).join("; ")}`.slice(0, 2000);
    const { vectors } = await api<{ vectors: number[][] }>("/api/embed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: [text] }),
    });
    if (vectors[0]?.length) {
      await graph.query(`MATCH (p:Person {id: $id}) SET p.expertise = vector($v, ${vectors[0].length}, FLOAT32)`, { id: c.id, v: vectors[0] });
      embedded = true;
    }
  } catch {
    /* topic match unavailable; conflicts still work */
  }
  return { coauthors: pairs.size, works: works.length, embedded };
}

export function LiveReviewer({ onClose }: { onClose: () => void }) {
  const { refresh, analysis, base } = useData();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [done, setDone] = useState<{ c: Candidate; coauthors: number; works: number; embedded: boolean } | null>(null);

  const search = async () => {
    setErr(null);
    setBusy(true);
    try {
      const r = await api<{ results: Candidate[] }>(`/api/openalex/authors?q=${encodeURIComponent(q.trim())}`);
      setResults(r.results);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const add = async (c: Candidate) => {
    setErr(null);
    setBusy(true);
    setSteps([]);
    try {
      const out = await addReviewer(c, (s) => setSteps((x) => [...x, s]));
      setSteps((x) => [...x, "Re-running every conflict rule and the assignment"]);
      await refresh();
      setDone({ c, ...out });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const mine = done && analysis ? [...analysis.conflicts.values()].filter((x) => x.reviewer === done.c.id) : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-black/60" aria-label="Close" onClick={onClose} />
      <div className="card fade-up relative w-full max-w-xl p-6">
        <button className="btn-ghost absolute right-4 top-4 px-2 py-1.5" onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>
        <div className="label mb-1 flex items-center gap-1.5 text-brand-300">
          <Globe2 size={12} /> Live from OpenAlex
        </div>
        <h2 className="text-lg font-semibold text-white">Add a real researcher to the committee</h2>
        <p className="mt-1 text-[13.5px] text-slate-400">
          Search anyone who publishes. Their real publications are written into this graph, and every rule re-runs against the {base?.submissions.length} papers.
        </p>

        {!done && (
          <>
            <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) search(); }}>
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input className="input pl-8" placeholder="e.g. Jure Leskovec" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
              </div>
              <button className="btn-primary" disabled={busy || q.trim().length < 2}>
                {busy && !steps.length ? <Spinner size={14} /> : <Search size={14} />} Search
              </button>
            </form>
            {results && (
              <ul className="mt-3 max-h-72 divide-y divide-white/[0.05] overflow-y-auto rounded-xl border border-white/[0.07]">
                {results.length === 0 && <li className="px-3 py-3 text-[13px] text-slate-400">No matches.</li>}
                {results.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-medium text-white">{r.name}</div>
                      <div className="truncate text-[12px] text-slate-400">
                        {r.institution || "Institution unknown"} · {r.worksCount.toLocaleString()} works · {r.id}
                      </div>
                    </div>
                    <button className="btn-ghost shrink-0 py-1.5 text-[12.5px]" disabled={busy || base?.people.get(r.id)?.reviewer} onClick={() => add(r)}>
                      <UserPlus size={13} /> {base?.people.get(r.id)?.reviewer ? "Already a reviewer" : "Add"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {steps.length > 0 && (
              <ol className="mt-4 space-y-1.5 text-[13px]">
                {steps.map((s, i) => (
                  <li key={i} className="flex items-center gap-2 text-slate-300">
                    {i === steps.length - 1 && busy ? <Spinner size={12} /> : <Check size={13} className="text-fair-400" />} {s}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}

        {err && <div className="mt-4"><Callout tone="hard">{err}</Callout></div>}

        {done && (
          <div className="mt-4 space-y-3">
            <Callout tone="fair" title={`${done.c.name} is now on the committee`}>
              {done.works} publications read, {done.coauthors} co-authors already in the graph
              {done.embedded ? ", expertise vector added." : ". Topic matching is unavailable right now, but every conflict rule ran."}
            </Callout>
            <div className="text-[14px] text-white">
              {mine.length ? `${mine.length} conflict${mine.length > 1 ? "s" : ""} found with the submissions:` : "No conflicts with any submission."}
            </div>
            <ul className="max-h-60 space-y-1.5 overflow-y-auto">
              {mine.slice(0, 20).map((c) => (
                <li key={c.key}>
                  <a className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-[13px] hover:bg-white/[0.06]" href={href("conflicts", c.key)} onClick={onClose}>
                    <span className="font-mono text-brand-300">{c.submission}</span>
                    <span className="flex flex-wrap justify-end gap-1">{c.rules.map((r) => <RuleBadge key={r} rule={r} />)}</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-[12px] text-slate-500">
              Hidden ties are found through people already in the graph. <Badge tone="slate">live</Badge> data stays in this tab until you reload.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
