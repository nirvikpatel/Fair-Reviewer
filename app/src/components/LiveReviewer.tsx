import { useEffect, useState } from "react";
import { Check, Search, UserPlus, X } from "lucide-react";
import { graph } from "../graph/client";
import { useData } from "../state/data";
import { href } from "../lib/router";
import { Button, RuleBadge, Spinner } from "./ui";

import { authorWorks, searchAuthors, type Candidate, type LiveWork } from "../lib/openalex";
import { textVector, tokens } from "../lib/textvec";
import type { GraphMeta } from "../graph/protocol";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `Request failed (${res.status})`);
  return body as T;
}

/**
 * Fetch a real researcher from OpenAlex and write them into the graph as a reviewer.
 * The demo graph uses Workers AI embeddings; a committee built from your files uses
 * the in-browser TF-IDF vectors, so the new reviewer is embedded the same way.
 */
async function addReviewer(c: Candidate, log: (s: string) => void, embedding: GraphMeta["embedding"]): Promise<{ coauthors: number; works: number; embedded: boolean }> {
  log("Fetching their 2019–2026 publications from OpenAlex");
  const works: LiveWork[] = await authorWorks(c.id);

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

  let embedded = false;
  if (embedding.idf) {
    log("Computing their topic profile in your browser");
    const v = textVector(tokens(works.slice(0, 40).map((w) => w.title).join(". ")), embedding.idf, embedding.dim);
    if (v) {
      await graph.query(`MATCH (p:Person {id: $id}) SET p.expertise = vector($v, ${v.length}, FLOAT32)`, { id: c.id, v });
      embedded = true;
    }
    return { coauthors: pairs.size, works: works.length, embedded };
  }
  log("Embedding their publication titles for expertise matching (Workers AI)");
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
    /* expertise match unavailable; conflicts still work */
  }
  return { coauthors: pairs.size, works: works.length, embedded };
}

export function LiveReviewer({ onClose }: { onClose: () => void }) {
  const { refresh, analysis, base, info } = useData();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [done, setDone] = useState<{ c: Candidate; coauthors: number; works: number; embedded: boolean } | null>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [busy, onClose]);

  const search = async () => {
    setErr(null);
    setBusy(true);
    try {
      setResults(await searchAuthors(q));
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
      const out = await addReviewer(c, (s) => setSteps((x) => [...x, s]), info?.meta.embedding || { model: "", dim: 384 });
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
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-[10vh]" role="dialog" aria-modal="true" aria-labelledby="live-title">
      <button className="fixed inset-0 bg-black/25" aria-label="Close" onClick={() => !busy && onClose()} />
      <div className="relative w-full max-w-lg rounded-xl border bg-background p-6 shadow-xl">
        <button className="absolute right-4 top-4 rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" onClick={onClose} aria-label="Close" disabled={busy}>
          <X size={16} />
        </button>
        <h2 id="live-title" className="text-lg font-semibold tracking-tight">Add a real researcher</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Search OpenAlex for anyone who publishes. Their real publications are written into this graph and every rule re-runs against the {base?.submissions.length} papers.
        </p>

        {!done && (
          <>
            <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) search(); }}>
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input autoFocus className="h-9 w-full rounded-md border bg-background pl-8 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring" placeholder="For example, Jure Leskovec" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
              </div>
              <Button variant="primary" disabled={busy || q.trim().length < 2}>
                {busy && !steps.length ? <Spinner size={14} className="border-t-primary-foreground" /> : null} Search
              </Button>
            </form>
            {results && (
              <ul className="mt-3 max-h-72 divide-y overflow-y-auto rounded-lg border">
                {results.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">No matches.</li>}
                {results.map((r) => {
                  const already = Boolean(base?.people.get(r.id)?.reviewer);
                  return (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{r.name}</div>
                        <div className="truncate text-[13px] text-muted-foreground">{r.institution || "Institution unknown"} · {r.worksCount.toLocaleString()} works</div>
                      </div>
                      <Button size="sm" disabled={busy || already} onClick={() => add(r)}>
                        <UserPlus size={13} /> {already ? "On the committee" : "Add"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {steps.length > 0 && (
              <ol className="mt-4 space-y-1.5 text-sm">
                {steps.map((s, i) => (
                  <li key={i} className="flex items-center gap-2 text-muted-foreground">
                    {i === steps.length - 1 && busy ? <Spinner size={12} /> : <Check size={14} className="text-clean" />} {s}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}

        {err && <p className="mt-4 rounded-lg border border-conflict/30 bg-conflict-soft px-3 py-2 text-sm text-conflict">{err}</p>}

        {done && (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border bg-subtle px-4 py-3 text-sm">
              <div className="font-medium">{done.c.name} is on the committee</div>
              <div className="mt-0.5 text-muted-foreground">
                {done.works} publications read · {done.coauthors} co-authors already in the graph{done.embedded ? " · expertise added" : " · expertise match unavailable right now"}
              </div>
            </div>
            <div className="text-sm font-medium">{mine.length ? `${mine.length} conflict${mine.length > 1 ? "s" : ""} with the submissions` : "No conflicts with any submission"}</div>
            {mine.length > 0 && (
              <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border">
                {mine.slice(0, 20).map((c) => (
                  <li key={c.key}>
                    <a className="flex items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-subtle" href={href("conflicts", c.key)} onClick={onClose}>
                      <span className="font-mono text-xs text-muted-foreground">{c.submission}</span>
                      <span className="flex flex-wrap justify-end gap-1">{c.rules.map((r) => <RuleBadge key={r} rule={r} />)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">Hidden links are found through people already in the graph. Live additions stay in this tab until you reload.</p>
            <Button onClick={onClose}>Done</Button>
          </div>
        )}
      </div>
    </div>
  );
}
