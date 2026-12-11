/**
 * Build a committee graph in the browser from the chair's files and public
 * OpenAlex records. It produces the same graph-file format as
 * data/build_dataset.py, so the same loader, Cypher rules and screens apply.
 *
 * Only ORCID iDs and OpenAlex author ids are sent to OpenAlex. Paper titles,
 * abstracts, bids and scores stay in this tab.
 */
import type { GraphFile, OwnSummary } from "../graph/protocol";
import { TEXT_DIM, TEXT_MODEL, buildIdf, textVector, tokens } from "../lib/textvec";
import { LIMITS, refKey, type PairRow, type PaperRow, type PersonRef, type ReviewerRow } from "./files";

export interface BuildSettings {
  name: string;
  year: number;
  perPaper: number;
  load: number;
  /** The top of the chair's review-score scale; scores are rescaled to 10. */
  scoreMax: number;
  /** Optional free OpenAlex key. Kept in memory and sent only to api.openalex.org. */
  apiKey: string;
}

export interface BuildInput {
  papers: PaperRow[];
  reviewers: ReviewerRow[];
  pairs: PairRow[];
  settings: BuildSettings;
}

interface AuthorRec { id: string; name: string; orcid: string; worksCount: number; citedBy: number; institution: string }
interface Work {
  id: string;
  title: string;
  year: number;
  nAuthors: number;
  topic: { id: string; name: string; field: string } | null;
  authors: { id: string; name: string; institutions: { id: string; name: string; country: string }[] }[];
}

const API = "https://api.openalex.org";
const MAX_AUTHORS_PER_WORK = 25;
const WORKS_PER_PERSON = 200;
const CONCURRENCY = 3;
const AUTHOR_SELECT = "id,display_name,orcid,works_count,cited_by_count,last_known_institutions";
const WORK_SELECT = "id,display_name,publication_year,authorships,primary_topic";

// OpenAlex sometimes lists a venue or organisation as an author; they are not people.
const ORG_AUTHOR = /\b(association|society|conference|proceedings|committee|consortium|workshop|organi[sz]ation|organi[sz]ers?|collaboration|foundation)\b|\b(19|20)\d{2}\b/i;

const short = (id: unknown) => (typeof id === "string" ? id.split("/").pop() || "" : "");
const text = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class BuildError extends Error {
  constructor(message: string, readonly code: "budget" | "auth" | "network" | "stopped" | "input" | "other" = "other") {
    super(message);
  }
}

class OpenAlexClient {
  calls = 0;
  constructor(private apiKey: string, private signal?: AbortSignal) {}

  async get(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    if (this.apiKey) url.searchParams.set("api_key", this.apiKey);
    for (let attempt = 0; ; attempt++) {
      if (this.signal?.aborted) throw new BuildError("Stopped.", "stopped");
      let res: Response;
      try {
        res = await fetch(url.toString(), { headers: { Accept: "application/json" }, signal: this.signal });
      } catch (err) {
        if (this.signal?.aborted) throw new BuildError("Stopped.", "stopped");
        if (attempt < 3) {
          await sleep(800 * (attempt + 1));
          continue;
        }
        throw new BuildError(`Could not reach OpenAlex (${(err as Error).message}). Check your connection and try again.`, "network");
      }
      this.calls += 1;
      if (res.ok) return (await res.json()) as Record<string, unknown>;
      const body = await res.text().catch(() => "");
      if (res.status === 429 && /budget|daily|credit/i.test(body)) {
        throw new BuildError(
          "OpenAlex's free daily allowance for your network is used up. Add a free OpenAlex API key in the settings below, or try again tomorrow.",
          "budget",
        );
      }
      if ((res.status === 429 || res.status >= 500) && attempt < 4) {
        await sleep(1200 * (attempt + 1));
        continue;
      }
      if (res.status === 401 || res.status === 403) throw new BuildError("OpenAlex did not accept the API key. Check it, or leave the field empty.", "auth");
      throw new BuildError(`OpenAlex answered ${res.status}. Try again in a minute.`, "other");
    }
  }
}

function authorRec(a: Record<string, unknown>): AuthorRec {
  const inst = Array.isArray(a.last_known_institutions) ? (a.last_known_institutions[0] as Record<string, unknown> | undefined) : undefined;
  return {
    id: short(a.id),
    name: text(a.display_name, 120),
    orcid: text(a.orcid, 60).replace("https://orcid.org/", ""),
    worksCount: Number(a.works_count) || 0,
    citedBy: Number(a.cited_by_count) || 0,
    institution: inst ? text(inst.display_name, 160) : "",
  };
}

function toWork(w: Record<string, unknown>): Work {
  const auths = Array.isArray(w.authorships) ? (w.authorships as Record<string, unknown>[]) : [];
  const t = (w.primary_topic || {}) as Record<string, unknown>;
  return {
    id: short(w.id),
    title: text(w.display_name, 300),
    year: Number(w.publication_year) || 0,
    nAuthors: auths.length,
    topic: t.id ? { id: short(t.id), name: text(t.display_name, 160), field: text((t.field as Record<string, unknown> | undefined)?.display_name, 80) } : null,
    authors:
      auths.length > MAX_AUTHORS_PER_WORK
        ? []
        : auths
            .map((a) => {
              const au = (a.author || {}) as Record<string, unknown>;
              const insts = Array.isArray(a.institutions) ? (a.institutions as Record<string, unknown>[]) : [];
              return {
                id: short(au.id),
                name: text(au.display_name, 120),
                institutions: insts.slice(0, 3).map((i) => ({ id: short(i.id), name: text(i.display_name, 160), country: text(i.country_code, 4) })),
              };
            })
            .filter((a) => a.id && !ORG_AUTHOR.test(a.name)),
  };
}

/** Map every ORCID iD / OpenAlex id in the files to one OpenAlex author. */
async function resolve(oa: OpenAlexClient, refs: PersonRef[], onStep: (s: string, pct: number) => void): Promise<Map<string, AuthorRec>> {
  const out = new Map<string, AuthorRec>();
  const orcids = [...new Set(refs.filter((r) => r.kind === "orcid").map((r) => r.value))];
  const ids = [...new Set(refs.filter((r) => r.kind === "openalex").map((r) => r.value))];
  const total = Math.ceil(orcids.length / 50) + Math.ceil(ids.length / 50) || 1;
  let done = 0;
  for (let i = 0; i < orcids.length; i += 50) {
    const chunk = orcids.slice(i, i + 50);
    const body = await oa.get("/authors", { filter: `orcid:${chunk.join("|")}`, select: AUTHOR_SELECT, per_page: "200" });
    // One ORCID can belong to several OpenAlex profiles (a split person); keep the fullest.
    for (const a of (body.results as Record<string, unknown>[]) || []) {
      const rec = authorRec(a);
      const key = `orcid:${rec.orcid.toUpperCase()}`;
      const cur = out.get(key);
      if (!cur || rec.worksCount > cur.worksCount) out.set(key, rec);
    }
    onStep(`Finding ${orcids.length + ids.length} people on OpenAlex`, 4 + (++done / total) * 6);
  }
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const body = await oa.get("/authors", { filter: `openalex:${chunk.join("|")}`, select: AUTHOR_SELECT, per_page: "100" });
    const byId = new Map(((body.results as Record<string, unknown>[]) || []).map((a) => [short(a.id), authorRec(a)]));
    const merged = ((body.meta as Record<string, unknown> | undefined)?.merged_ids as { id: string; merge_into_id: string }[] | undefined) || [];
    const mergedInto = new Map(merged.map((m) => [short(m.id), short(m.merge_into_id)]));
    for (const id of chunk) {
      const rec = byId.get(id) || byId.get(mergedInto.get(id) || "");
      if (rec) out.set(`openalex:${id}`, rec);
    }
    onStep(`Finding ${orcids.length + ids.length} people on OpenAlex`, 4 + (++done / total) * 6);
  }
  return out;
}

/** Run fn over items, n at a time. The first failure stops every worker before its next item. */
async function pool<T>(items: T[], n: number, fn: (item: T, i: number) => Promise<void>) {
  let next = 0;
  let failed = false;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (!failed && next < items.length) {
        const i = next++;
        try {
          await fn(items[i], i);
        } catch (err) {
          failed = true;
          throw err;
        }
      }
    }),
  );
}

export async function buildCommittee(input: BuildInput, onStep: (step: string, pct: number) => void, signal?: AbortSignal): Promise<GraphFile> {
  const { papers, reviewers, pairs, settings } = input;
  const year = settings.year;
  const from = year - 8;
  const oa = new OpenAlexClient(settings.apiKey.trim(), signal);

  const coreRefs = [...reviewers.map((r) => r.id), ...papers.flatMap((p) => p.authors)];
  const coreKeys = new Set(coreRefs.map(refKey));
  const limit = settings.apiKey.trim() ? LIMITS.peopleWithKey : LIMITS.people;
  if (coreKeys.size > limit) {
    throw new BuildError(
      `Your files name ${coreKeys.size} different people; the limit is ${limit}${settings.apiKey.trim() ? "" : " without an OpenAlex API key (add a free key to raise it to " + LIMITS.peopleWithKey + ")"}.`,
      "input",
    );
  }

  // 1. Who is who on OpenAlex.
  onStep("Finding people on OpenAlex", 3);
  const resolved = await resolve(oa, [...coreRefs, ...reviewers.flatMap((r) => r.declared)], onStep);
  const idOf = (r: PersonRef) => resolved.get(refKey(r))?.id;

  const unresolved: OwnSummary["unresolved"] = [];
  const reviewerIds: string[] = [];
  const reviewerName = new Map<string, string>();
  for (const r of reviewers) {
    const id = idOf(r.id);
    if (!id) unresolved.push({ id: r.id.value, role: "reviewer" });
    else if (!reviewerIds.includes(id)) {
      reviewerIds.push(id);
      if (r.name) reviewerName.set(id, r.name);
    }
  }
  if (!reviewerIds.length) throw new BuildError("None of the reviewers were found on OpenAlex. Check that reviewer_id holds ORCID iDs or OpenAlex author ids.", "input");
  const authorIds = new Set<string>();
  const missingAuthors = new Set<string>();
  for (const p of papers) {
    for (const a of p.authors) {
      const id = idOf(a);
      if (id) authorIds.add(id);
      else missingAuthors.add(a.value);
    }
  }
  for (const a of missingAuthors) unresolved.push({ id: a, role: "author" });
  const core = new Set<string>([...reviewerIds, ...authorIds]);
  const info = new Map<string, AuthorRec>();
  for (const rec of resolved.values()) info.set(rec.id, rec);

  // 2. Everyone's recent publications.
  const coreList = [...core];
  const works = new Map<string, Work>();
  const personWorks = new Map<string, string[]>();
  let fetched = 0;
  await pool(coreList, CONCURRENCY, async (pid) => {
    const body = await oa.get("/works", {
      filter: `authorships.author.id:${pid},publication_year:${from}-${year}`,
      select: WORK_SELECT,
      sort: "publication_date:desc",
      per_page: String(WORKS_PER_PERSON),
    });
    const list: string[] = [];
    for (const raw of (body.results as Record<string, unknown>[]) || []) {
      const w = toWork(raw);
      if (!w.id) continue;
      if (!works.has(w.id)) works.set(w.id, w);
      list.push(w.id);
    }
    personWorks.set(pid, list);
    fetched += 1;
    onStep(`Reading publications ${from}–${year}: ${fetched} of ${coreList.length} people`, 10 + (fetched / coreList.length) * 74);
  });

  // 3. Co-authorship, affiliations and expertise (same rules as data/build_dataset.py).
  onStep("Linking co-authors, institutions and topics", 86);
  const names = new Map<string, string>();
  const pairWorks = new Map<string, { a: string; b: string; years: number[]; works: Set<string> }>();
  const extLinks = new Map<string, Set<string>>();
  const affil = new Map<string, { person: string; inst: string; years: number[] }>();
  const institutions = new Map<string, { id: string; name: string; country: string }>();
  const topicCounts = new Map<string, Map<string, number>>();
  const topics = new Map<string, { id: string; name: string; field: string }>();
  const titles = new Map<string, string[]>();

  for (const pid of core) {
    for (const wid of personWorks.get(pid) || []) {
      const w = works.get(wid)!;
      const t = titles.get(pid) || [];
      if (t.length < 40 && w.title) t.push(w.title);
      titles.set(pid, t);
      if (w.topic) {
        topics.set(w.topic.id, w.topic);
        const tc = topicCounts.get(pid) || new Map<string, number>();
        tc.set(w.topic.id, (tc.get(w.topic.id) || 0) + 1);
        topicCounts.set(pid, tc);
      }
    }
  }
  for (const w of works.values()) {
    if (!w.authors.length) continue;
    const ids = [...new Set(w.authors.map((a) => a.id))];
    for (const a of w.authors) {
      if (!names.has(a.id)) names.set(a.id, a.name);
      if (core.has(a.id)) {
        for (const i of a.institutions) {
          if (!i.id) continue;
          institutions.set(i.id, { id: i.id, name: i.name || i.id, country: i.country });
          const key = `${a.id}|${i.id}`;
          const cur = affil.get(key) || { person: a.id, inst: i.id, years: [] };
          cur.years.push(w.year);
          affil.set(key, cur);
        }
      }
    }
    const coreHere = ids.filter((x) => core.has(x));
    for (const x of coreHere) {
      for (const y of ids) {
        if (y === x) continue;
        const [a, b] = x < y ? [x, y] : [y, x];
        const key = `${a}|${b}`;
        const cur = pairWorks.get(key) || { a, b, years: [], works: new Set<string>() };
        cur.years.push(w.year);
        cur.works.add(w.id);
        pairWorks.set(key, cur);
        if (!core.has(y)) {
          const s = extLinks.get(y) || new Set<string>();
          s.add(x);
          extLinks.set(y, s);
        }
      }
    }
  }

  // Keep an outside co-author only when they link a reviewer to a paper author:
  // those are the people a hidden (two-hop) tie runs through.
  const reviewerSet = new Set(reviewerIds);
  const keptExternal = new Set<string>();
  for (const [e, linked] of extLinks) {
    const revs = [...linked].filter((x) => reviewerSet.has(x));
    if (revs.length && [...linked].some((y) => authorIds.has(y) && revs.some((r) => r !== y))) keptExternal.add(e);
  }
  const graphPeople = new Set<string>([...core, ...keptExternal]);

  const coauthorRows: unknown[][] = [];
  const evidenceWorks = new Set<string>();
  for (const p of pairWorks.values()) {
    if (!graphPeople.has(p.a) || !graphPeople.has(p.b)) continue;
    const wids = [...p.works].sort();
    coauthorRows.push([p.a, p.b, wids.length, Math.min(...p.years), Math.max(...p.years), wids.slice(0, 12)]);
    wids.slice(0, 12).forEach((x) => evidenceWorks.add(x));
  }
  const authoredRows: unknown[][] = [];
  for (const wid of [...evidenceWorks].sort()) {
    works.get(wid)!.authors.forEach((a, pos) => {
      if (graphPeople.has(a.id)) authoredRows.push([a.id, wid, pos]);
    });
  }
  const affilRows = [...affil.values()].map((a) => [a.person, a.inst, Math.min(...a.years), Math.max(...a.years), a.years.length]);
  const usedInsts = new Set(affilRows.map((r) => r[1] as string));

  // 4. Papers, the chair's own pairs, declared conflicts.
  const refToSid = new Map<string, string>();
  const width = Math.max(2, String(papers.length).length);
  const submissions = papers.map((p, i) => {
    const sid = `S-${String(i + 1).padStart(width, "0")}`;
    refToSid.set(p.ref, sid);
    return { id: sid, ref: p.ref, title: p.title, abstract: p.abstract, sourceWork: "", doi: "", synthetic: false };
  });
  const submittedRows: unknown[][] = [];
  papers.forEach((p) => {
    const seen = new Set<string>();
    p.authors.forEach((a) => {
      const id = idOf(a);
      if (id && !seen.has(id)) {
        seen.add(id);
        submittedRows.push([id, refToSid.get(p.ref), seen.size - 1]);
      }
    });
  });

  const bidRows: unknown[][] = [];
  const reviewRows: unknown[][] = [];
  const affinityRows: unknown[][] = [];
  const scoreMax = settings.scoreMax > 0 ? settings.scoreMax : 10;
  const seenPair = new Set<string>();
  for (const pr of pairs) {
    const r = idOf(pr.reviewer);
    const s = refToSid.get(pr.paper);
    if (!r || !s || !reviewerSet.has(r)) continue;
    const key = `${r}|${s}`;
    if (seenPair.has(key)) continue;
    seenPair.add(key);
    if (pr.bid) bidRows.push([r, s, pr.bid]);
    if (pr.assigned) reviewRows.push([r, s, pr.score === null ? null : Math.round((pr.score / scoreMax) * 100) / 10, null]);
    if (pr.affinity !== null) affinityRows.push([r, s, pr.affinity]);
  }
  const declaredRows: unknown[][] = [];
  for (const r of reviewers) {
    const rid = idOf(r.id);
    if (!rid) continue;
    for (const d of r.declared) {
      const did = idOf(d);
      if (did && did !== rid) declaredRows.push([rid, did]);
    }
  }

  // 5. Topic matching, computed here: no text leaves the browser.
  onStep("Computing topic matches in your browser", 92);
  const subDocs = submissions.map((s) => tokens(`${s.title}. ${s.title}. ${s.abstract}`));
  const revDocs = reviewerIds.map((r) => tokens((titles.get(r) || []).join(". ")));
  const idf = buildIdf([...subDocs, ...revDocs]);
  const subVec: Record<string, number[]> = {};
  submissions.forEach((s, i) => {
    const v = textVector(subDocs[i], idf);
    if (v) subVec[s.id] = v;
  });
  const revVec: Record<string, number[]> = {};
  reviewerIds.forEach((r, i) => {
    const v = textVector(revDocs[i], idf);
    if (v) revVec[r] = v;
  });

  const expertRows: unknown[][] = [];
  for (const r of reviewerIds) {
    [...(topicCounts.get(r) || new Map()).entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).forEach(([tid, n]) => expertRows.push([r, tid, n]));
  }
  const usedTopics = new Set(expertRows.map((e) => e[1] as string));

  const people = [...graphPeople].sort().map((pid) => {
    const a = info.get(pid);
    return {
      id: pid,
      name: a?.name || reviewerName.get(pid) || names.get(pid) || pid,
      orcid: a?.orcid || "",
      worksCount: a?.worksCount || 0,
      citedBy: a?.citedBy || 0,
      institution: a?.institution || "",
      reviewer: reviewerSet.has(pid),
      author: authorIds.has(pid),
      external: !core.has(pid),
      synthetic: false,
    };
  });
  const workNodes = [...evidenceWorks].sort().map((wid) => {
    const w = works.get(wid)!;
    return { id: wid, title: w.title, year: w.year, nAuthors: w.nAuthors, synthetic: false };
  });

  const summary: OwnSummary = {
    builtAt: new Date().toISOString(),
    papers: submissions.length,
    reviewers: reviewerIds.length,
    people: graphPeople.size,
    unresolved,
    openalexCalls: oa.calls,
    hasPairs: pairs.length > 0,
    hasBids: bidRows.length > 0,
    hasScores: reviewRows.some((r) => r[2] !== null),
    hasAssignment: reviewRows.length > 0,
    hasDeclared: declaredRows.length > 0,
    hasAffinity: affinityRows.length > 0,
    scoreMax,
  };
  const name = settings.name.trim().slice(0, 80) || "Your committee";
  return {
    meta: {
      conference: { id: "OWN", name, year, fictional: false },
      generatedAt: summary.builtAt,
      source: "Your files + OpenAlex (CC0)",
      topic: { id: "", name: "" },
      worksWindow: [from, year],
      maxAuthorsPerWork: MAX_AUTHORS_PER_WORK,
      seed: 0,
      embedding: { model: TEXT_MODEL, dim: TEXT_DIM, idf },
      reviewersPerPaper: settings.perPaper,
      reviewerLoad: settings.load,
      synthetic: [],
      mode: "own",
      own: summary,
    },
    nodes: {
      Conference: [{ id: "OWN", name, year, fictional: false }],
      Person: people,
      Institution: [...usedInsts].map((i) => institutions.get(i)!).filter(Boolean),
      Topic: [...usedTopics].map((t) => topics.get(t)!).filter(Boolean),
      Work: workNodes,
      Submission: submissions,
    },
    rels: {
      AUTHORED: authoredRows,
      COAUTHOR: coauthorRows,
      AFFILIATED: affilRows,
      EXPERT_IN: expertRows,
      ABOUT: [],
      SUBMITTED: submittedRows,
      BID: bidRows,
      REVIEWED: reviewRows,
      DECLARED_CONFLICT: declaredRows,
      AFFINITY: affinityRows,
    },
    vectors: { Reviewer: revVec, Submission: subVec },
  };
}

/** Basic shape check for a committee file the chair saved earlier. */
export function isGraphFile(x: unknown): x is GraphFile {
  if (!x || typeof x !== "object") return false;
  const g = x as GraphFile;
  const dim = Number(g.meta?.embedding?.dim);
  return Boolean(
    g.meta?.conference && Number.isInteger(dim) && dim >= 2 && dim <= 4096 && Number.isFinite(Number(g.meta.conference.year)) &&
      g.nodes && typeof g.nodes === "object" && g.rels && typeof g.rels === "object" && g.vectors?.Reviewer && g.vectors?.Submission &&
      Array.isArray(g.nodes.Person) && Array.isArray(g.nodes.Submission),
  );
}
