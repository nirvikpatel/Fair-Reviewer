/**
 * Everything the screens show is computed here from Cypher results.
 * The graph does the connected work (paths, cycles, vector search); this file
 * only groups rows and runs the small assignment step.
 */
import { graph, type GraphLike } from "./client";
import { q } from "./queries";
import type { DbName, GraphMeta } from "./protocol";
import type {
  Assignment, AssignmentStats, Conflict, Person, Policy, Review, Ring, Rule, RuleHit, Submission,
} from "./model";
import { RULES } from "./model";

export interface BaseData {
  /** "demo" for the GraphLearn 2027 demo, "own" for a committee built from the visitor's files. */
  mode: DbName;
  conferenceYear: number;
  people: Map<string, Person>;
  reviewers: string[];
  submissions: Submission[];
  submissionById: Map<string, Submission>;
  affinity: Map<string, number>;
  topicOverlap: Map<string, { topics: string[]; papers: number }>;
  bids: Map<string, string>;
  baseline: Review[];
  institutions: Map<string, string>;
  counts: { works: number; people: number; institutions: number; coauthorLinks: number; declared: number };
  /** Lowest and highest topic match, for drawing relative bars. */
  affinityRange: [number, number];
}

export const pairKey = (reviewer: string, submission: string) => `${reviewer}|${submission}`;

export function policyParams(policy: Policy, year: number) {
  return {
    coauthorSince: year - policy.coauthorYears,
    institutionSince: year - policy.institutionYears,
    sharedSince: year - policy.sharedYears,
    minShared: policy.minShared,
  };
}

const PERSON_FIELDS =
  "p.id AS id, p.name AS name, coalesce(p.institution, '') AS institution, coalesce(p.worksCount, 0) AS worksCount, " +
  "coalesce(p.citedBy, 0) AS citedBy, coalesce(p.orcid, '') AS orcid, coalesce(p.synthetic, false) AS synthetic, " +
  "coalesce(p.reviewer, false) AS reviewer, coalesce(p.author, false) AS author, coalesce(p.external, false) AS external, " +
  "coalesce(p.live, false) AS live";

export async function fetchPeople(ids: string[]): Promise<Person[]> {
  if (!ids.length) return [];
  return graph.rows<Person>(`MATCH (p:Person) WHERE p.id IN $ids RETURN ${PERSON_FIELDS}`, { ids });
}

async function count(db: GraphLike, cypher: string): Promise<number> {
  const [row] = await db.rows<{ n: number }>(cypher);
  return Number(row?.n || 0);
}

export async function loadBase(meta: GraphMeta, db: GraphLike = graph): Promise<BaseData> {
  const conferenceYear = meta.conference.year;
  const people = await db.rows<Person>(
    `MATCH (p:Person) WHERE p.reviewer OR p.author OR p.synthetic RETURN ${PERSON_FIELDS}`,
  );
  const subs = await db.rows<Omit<Submission, "topics">>(
    `MATCH (s:Submission)
     OPTIONAL MATCH (s)<-[sb:SUBMITTED]-(a:Person)
     WITH s, a, sb ORDER BY sb.position
     RETURN s.id AS id, s.title AS title, coalesce(s.abstract, '') AS abstract, coalesce(s.synthetic, false) AS synthetic,
            coalesce(s.sourceWork, '') AS sourceWork, coalesce(s.doi, '') AS doi, coalesce(s.ref, '') AS ref,
            collect(a.id) AS authors
     ORDER BY id`,
  );
  const topics = await db.rows<{ id: string; topics: string[] }>(
    `MATCH (s:Submission)-[ab:ABOUT]->(t:Topic) WITH s, t ORDER BY ab.score DESC
     RETURN s.id AS id, collect(t.name) AS topics`,
  );
  const topicMap = new Map(topics.map((t) => [t.id, t.topics]));
  const submissions = subs.map((s) => ({ ...s, topics: topicMap.get(s.id) || [] }));

  const aff = await db.rows<{ reviewer: string; submission: string; affinity: number | null }>(q("all-affinities"));
  // Topic-match scores the chair uploaded (pairs.csv) replace the computed ones.
  const given = await db.rows<{ reviewer: string; submission: string; affinity: number }>(
    "MATCH (r:Reviewer)-[a:AFFINITY]->(s:Submission) RETURN r.id AS reviewer, s.id AS submission, a.score AS affinity",
  );
  const overlap = await db.rows<{ submission: string; reviewer: string; topics: string[]; papers: number }>(
    `MATCH (s:Submission)-[:ABOUT]->(t:Topic)<-[e:EXPERT_IN]-(r:Reviewer)
     RETURN s.id AS submission, r.id AS reviewer, collect(t.name) AS topics, sum(e.works) AS papers`,
  );
  const bids = await db.rows<{ reviewer: string; submission: string; level: string }>(
    "MATCH (r:Reviewer)-[b:BID]->(s:Submission) RETURN r.id AS reviewer, s.id AS submission, b.level AS level",
  );
  const baseline = await db.rows<Review>(
    `MATCH (r:Reviewer)-[rv:REVIEWED]->(s:Submission)
     RETURN r.id AS reviewer, s.id AS submission, rv.score AS score, rv.confidence AS confidence`,
  );
  const insts = await db.rows<{ id: string; name: string }>(
    "MATCH (i:Institution)<-[:AFFILIATED]-(:Reviewer) RETURN DISTINCT i.id AS id, i.name AS name",
  );
  // One count per query: an empty label must still give 0, not an empty result.
  const counts: BaseData["counts"] = {
    works: await count(db, "MATCH (w:Work) WHERE NOT coalesce(w.synthetic, false) RETURN count(w) AS n"),
    people: await count(db, "MATCH (p:Person) WHERE NOT coalesce(p.synthetic, false) RETURN count(p) AS n"),
    institutions: await count(db, "MATCH (i:Institution) WHERE NOT coalesce(i.synthetic, false) RETURN count(i) AS n"),
    coauthorLinks: await count(db, "MATCH ()-[c:COAUTHOR]->() RETURN count(c) AS n"),
    declared: await count(db, "MATCH ()-[d:DECLARED_CONFLICT]->() RETURN count(d) AS n"),
  };

  const affinity = new Map(aff.map((r) => [pairKey(r.reviewer, r.submission), Number(r.affinity ?? 0)]));
  for (const g of given) affinity.set(pairKey(g.reviewer, g.submission), Number(g.affinity));
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of affinity.values()) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const affinityRange: [number, number] = Number.isFinite(lo) ? [lo, hi] : [0, 1];

  const peopleMap = new Map(people.map((p) => [p.id, p]));
  return {
    mode: meta.mode === "own" ? "own" : "demo",
    conferenceYear,
    people: peopleMap,
    reviewers: people.filter((p) => p.reviewer).map((p) => p.id).sort((a, b) => nameOf(peopleMap, a).localeCompare(nameOf(peopleMap, b))),
    submissions,
    submissionById: new Map(submissions.map((s) => [s.id, s])),
    affinity,
    topicOverlap: new Map(overlap.map((r) => [pairKey(r.reviewer, r.submission), { topics: r.topics, papers: r.papers }])),
    bids: new Map(bids.map((b) => [pairKey(b.reviewer, b.submission), b.level])),
    baseline,
    institutions: new Map(insts.map((i) => [i.id, i.name])),
    counts,
    affinityRange,
  };
}

/** "S-03" in the demo; "S-03 · P17" when the chair's own file called the paper P17. */
export function paperLabel(s: Submission | undefined, id?: string): string {
  if (!s) return id || "";
  return s.ref && s.ref !== s.id ? `${s.id} · ${s.ref}` : s.id;
}

/** A 0..1 position of a topic match between the lowest and highest in this graph. */
export function relativeAffinity(base: BaseData, value: number): number {
  const [lo, hi] = base.affinityRange;
  return hi > lo ? (value - lo) / (hi - lo) : 1;
}

export function nameOf(people: Map<string, Person>, id: string): string {
  return people.get(id)?.name || id;
}

const RULE_QUERIES = [
  "conflict-author",
  "conflict-coauthor",
  "conflict-institution",
  "conflict-shared-coauthors",
  "conflict-declared",
];

export async function computeConflicts(policy: Policy, year: number, db: GraphLike = graph): Promise<Map<string, Conflict>> {
  const params = policyParams(policy, year);
  const out = new Map<string, Conflict>();
  for (const name of RULE_QUERIES) {
    const rows = await db.rows<{
      reviewer: string; submission: string; rule: Rule; author: string;
      via: string[]; works: string[]; institution: string | null; lastYear: number | null;
    }>(q(name), params);
    for (const r of rows) {
      const key = pairKey(r.reviewer, r.submission);
      let c = out.get(key);
      if (!c) {
        c = { key, reviewer: r.reviewer, submission: r.submission, hits: [], rules: [], severity: "soft", declared: false };
        out.set(key, c);
      }
      const hit: RuleHit = {
        rule: r.rule, author: r.author, via: r.via || [], works: r.works || [],
        institution: r.institution, lastYear: r.lastYear,
      };
      c.hits.push(hit);
    }
  }
  for (const c of out.values()) finalize(c);
  return out;
}

function finalize(c: Conflict) {
  c.rules = [...new Set(c.hits.map((h) => h.rule))];
  c.severity = c.rules.some((r) => RULES[r].severity === "hard") ? "hard" : "soft";
  c.declared = c.rules.includes("DECLARED");
}

/** Union cycles that share members into one ring each, then gather the ring's evidence. */
export async function computeRings(people: Map<string, Person>, db: GraphLike = graph): Promise<Ring[]> {
  const cycles = await db.rows<{ members: string[]; papers: string[]; scores: number[] }>(q("ring-cycles"));
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x) ?? x;
    if (p === x) return x;
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  for (const c of cycles) {
    for (const m of c.members) if (!parent.has(m)) parent.set(m, m);
    for (const m of c.members.slice(1)) parent.set(find(m), find(c.members[0]));
  }
  const groups = new Map<string, string[]>();
  for (const m of parent.keys()) {
    const root = find(m);
    groups.set(root, [...(groups.get(root) || []), m]);
  }
  const rings: Ring[] = [];
  let n = 1;
  for (const members of groups.values()) {
    members.sort();
    const mine = cycles.filter((c) => c.members.every((m) => members.includes(m)));
    const scoreGap = await db.rows<Ring["scoreGap"][number]>(q("ring-score-gap"), { members });
    const bidFocus = await db.rows<Ring["bidFocus"][number]>(q("ring-bid-focus"), { members });
    const hiddenTies = await db.rows<Ring["hiddenTies"][number]>(q("ring-hidden-ties"), { members });
    rings.push({
      id: `R${n++}`,
      members,
      cycles: mine.sort((a, b) => b.members.length - a.members.length),
      papers: [...new Set(mine.flatMap((c) => c.papers))].sort(),
      scoreGap,
      bidFocus,
      hiddenTies,
      synthetic: members.every((m) => people.get(m)?.synthetic),
    });
  }
  return rings.sort((a, b) => b.members.length - a.members.length);
}

/** Ring members are in conflict with each other's papers. */
export function addRingConflicts(conflicts: Map<string, Conflict>, rings: Ring[], base: BaseData) {
  for (const ring of rings) {
    for (const s of base.submissions) {
      const authorsInRing = s.authors.filter((a) => ring.members.includes(a));
      if (!authorsInRing.length) continue;
      for (const m of ring.members) {
        if (authorsInRing.includes(m) && authorsInRing.length === 1) continue;
        const key = pairKey(m, s.id);
        let c = conflicts.get(key);
        if (!c) {
          c = { key, reviewer: m, submission: s.id, hits: [], rules: [], severity: "hard", declared: false };
          conflicts.set(key, c);
        }
        if (!c.hits.some((h) => h.rule === "RING")) {
          c.hits.push({ rule: "RING", author: authorsInRing.find((a) => a !== m) || authorsInRing[0], via: [ring.id], works: [], institution: null, lastYear: null });
          finalize(c);
        }
      }
    }
  }
}

export function isBlocked(c: Conflict | undefined, policy: Policy): boolean {
  if (!c) return false;
  if (c.rules.some((r) => r !== "RING" && RULES[r].severity === "hard")) return true;
  if (c.rules.includes("RING") && policy.excludeRing) return true;
  return c.rules.includes("SHARED_COAUTHORS") && policy.excludeHidden;
}

const BID_BONUS: Record<string, number> = { eager: 0.05, willing: 0.025 };

/** Greedy assignment: best affinity first, no blocked pairs, at most `load` papers per reviewer. */
export function assignFair(base: BaseData, conflicts: Map<string, Conflict>, policy: Policy, perPaper: number, load: number): Assignment[] {
  const candidates: { score: number; affinity: number; r: string; s: string }[] = [];
  for (const s of base.submissions) {
    for (const r of base.reviewers) {
      const key = pairKey(r, s.id);
      if (isBlocked(conflicts.get(key), policy)) continue;
      const affinity = base.affinity.get(key) ?? 0;
      candidates.push({ score: affinity + (BID_BONUS[base.bids.get(key) || ""] || 0), affinity, r, s: s.id });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const loadOf = new Map<string, number>();
  const result = new Map<string, Assignment>(base.submissions.map((s) => [s.id, { submission: s.id, reviewers: [], missing: perPaper }]));
  const take = (c: (typeof candidates)[number], overload: boolean) => {
    const a = result.get(c.s)!;
    if (a.reviewers.length >= perPaper || a.reviewers.some((x) => x.id === c.r)) return;
    a.reviewers.push({ id: c.r, affinity: c.affinity, bid: base.bids.get(pairKey(c.r, c.s)) || null, overload });
    a.missing = perPaper - a.reviewers.length;
    loadOf.set(c.r, (loadOf.get(c.r) || 0) + 1);
  };
  for (const c of candidates) if ((loadOf.get(c.r) || 0) < load) take(c, false);
  // Second pass: if a paper is still short, allow one extra paper for the best remaining reviewer.
  for (const c of candidates) if ((loadOf.get(c.r) || 0) < load + 1 && result.get(c.s)!.missing > 0) take(c, true);
  for (const a of result.values()) a.reviewers.sort((x, y) => y.affinity - x.affinity);
  return [...result.values()];
}

export function statsFor(
  pairs: { reviewer: string; submission: string }[],
  base: BaseData,
  conflicts: Map<string, Conflict>,
  rings: Ring[],
  papersShort = 0,
): AssignmentStats {
  const stats: AssignmentStats = { total: pairs.length, hardConflicts: 0, softConflicts: 0, ringInternal: 0, byRule: {}, avgAffinity: 0, papersShort };
  let sum = 0;
  for (const p of pairs) {
    const c = conflicts.get(pairKey(p.reviewer, p.submission));
    sum += base.affinity.get(pairKey(p.reviewer, p.submission)) ?? 0;
    if (c) {
      if (c.severity === "hard") stats.hardConflicts += 1;
      else stats.softConflicts += 1;
      for (const r of c.rules) stats.byRule[r] = (stats.byRule[r] || 0) + 1;
    }
    const s = base.submissionById.get(p.submission);
    if (s && rings.some((ring) => ring.members.includes(p.reviewer) && s.authors.some((a) => a !== p.reviewer && ring.members.includes(a)))) {
      stats.ringInternal += 1;
    }
  }
  stats.avgAffinity = pairs.length ? sum / pairs.length : 0;
  return stats;
}

/** What plain topic matching would pick: highest affinity, excluding only the paper's own authors. */
export function topicOnly(base: BaseData, submission: string, k: number) {
  const s = base.submissionById.get(submission);
  return base.reviewers
    .filter((r) => !s?.authors.includes(r))
    .map((r) => ({ id: r, affinity: base.affinity.get(pairKey(r, submission)) ?? 0 }))
    .sort((a, b) => b.affinity - a.affinity)
    .slice(0, k);
}
