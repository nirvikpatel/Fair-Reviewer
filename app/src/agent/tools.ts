/**
 * The assistant's tools. They run in the browser against the local Relate
 * graph; the model only ever sees their JSON results.
 *
 * Every fact a tool returns carries an evidence id (E1, E2, ...). Each evidence
 * item keeps a re-check: a Cypher query that must still find the fact. After
 * the model answers, the app re-runs the re-check for every evidence id it
 * cited, so a citation is either confirmed by the graph or flagged.
 */
import { graph } from "../graph/client";
import type { BaseData } from "../graph/analysis";
import { pairKey, policyParams, isBlocked } from "../graph/analysis";
import { conflictEvidence, pathGraph } from "../graph/evidence";
import type { Analysis } from "../state/data";
import type { Policy, Rule } from "../graph/model";
import { RULES } from "../graph/model";

export interface Evidence {
  id: string;
  text: string;
  about: string[];
  check: () => Promise<boolean>;
}

export class EvidenceRegistry {
  private n = 0;
  readonly items = new Map<string, Evidence>();
  add(text: string, about: string[], check: () => Promise<boolean>): string {
    const id = `E${++this.n}`;
    this.items.set(id, { id, text, about, check });
    return id;
  }
}

export interface ToolContext {
  base: BaseData;
  analysis: Analysis;
  policy: Policy;
  evidence: EvidenceRegistry;
}

export interface ToolOutput {
  result: unknown;
  summary: string;
  touched: string[];
}

const exists = (cypher: string, params: Record<string, unknown>) => async () => {
  const rows = await graph.rows<{ n: number }>(cypher, params);
  return Number(rows[0]?.n || 0) > 0;
};

const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
function argId(v: unknown, what: string): string {
  const s = String(v ?? "").trim();
  if (!ID_RE.test(s)) throw new Error(`${what} must be an id returned by find_entity`);
  return s;
}
/** S-07, or the chair's own paper id from papers.csv (own committees). */
function subId(v: unknown, ctx?: ToolContext): string {
  const raw = String(v ?? "").trim();
  const byRef = ctx?.base.submissions.find((s) => s.ref && s.ref.toLowerCase() === raw.toLowerCase());
  if (byRef) return byRef.id;
  const m = raw.toUpperCase().match(/^S-?(\d{1,3})$/);
  if (!m) throw new Error("submission_id must look like S-07");
  const width = ctx?.base.submissions[0]?.id.length ? Math.max(2, ctx.base.submissions[0].id.length - 2) : 2;
  return `S-${m[1].padStart(width, "0")}`;
}

function personLabel(ctx: ToolContext, id: string) {
  const p = ctx.base.people.get(id);
  return p ? { id, name: p.name, institution: p.institution || undefined, synthetic: p.synthetic || undefined } : { id };
}

async function findEntity(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const query = String(args.query ?? "").trim().slice(0, 120);
  const kind = String(args.kind ?? "any");
  if (!query) throw new Error("query is required");
  const out: Record<string, unknown>[] = [];
  const sm = query.toUpperCase().match(/\bS-?(\d{1,3})\b/);
  if (sm && kind !== "person") {
    const s = ctx.base.submissionById.get(subId(sm[0], ctx));
    if (s) out.push({ type: "submission", id: s.id, ref: s.ref || undefined, title: s.title, synthetic: s.synthetic || undefined });
  }
  if (kind !== "person") {
    const s = ctx.base.submissions.find((x) => x.ref && x.ref.toLowerCase() === query.toLowerCase());
    if (s && !out.some((o) => o.id === s.id)) out.push({ type: "submission", id: s.id, ref: s.ref, title: s.title });
  }
  const words = query.replace(/[^\p{L}\p{N}\s'-]/gu, " ").trim();
  if (words && kind !== "submission") {
    let people = await graph.rows<{ id: string; name: string; inst: string; reviewer: boolean; author: boolean; syn: boolean }>(
      `MATCH (p:Person) WHERE toLower(p.name) CONTAINS toLower($q)
       RETURN p.id AS id, p.name AS name, coalesce(p.institution, '') AS inst, coalesce(p.reviewer, false) AS reviewer,
              coalesce(p.author, false) AS author, coalesce(p.synthetic, false) AS syn
       ORDER BY reviewer DESC, author DESC, name LIMIT 6`,
      { q: words },
    );
    if (!people.length) {
      try {
        people = await graph.rows(
          `MATCH (p:Person) SEARCH p IN (FULLTEXT INDEX person_name FOR $q LIMIT 6) SCORE AS score
           RETURN p.id AS id, p.name AS name, coalesce(p.institution, '') AS inst, coalesce(p.reviewer, false) AS reviewer,
                  coalesce(p.author, false) AS author, coalesce(p.synthetic, false) AS syn ORDER BY score DESC`,
          { q: words },
        );
      } catch {
        /* full-text syntax error on odd input: keep the empty result */
      }
    }
    for (const p of people) {
      out.push({
        type: "person",
        id: p.id,
        name: p.name,
        role: [p.reviewer && "reviewer", p.author && "author", !p.reviewer && !p.author && "co-author"].filter(Boolean).join(", "),
        institution: p.inst || undefined,
        synthetic: p.syn || undefined,
      });
    }
  }
  if (words && kind !== "person" && out.filter((o) => o.type === "submission").length === 0) {
    const needle = words.toLowerCase();
    for (const s of ctx.base.submissions) {
      if (s.title.toLowerCase().includes(needle)) out.push({ type: "submission", id: s.id, title: s.title, synthetic: s.synthetic || undefined });
      if (out.length >= 6) break;
    }
  }
  return {
    result: { matches: out.slice(0, 6), note: out.length ? undefined : "No match in the graph." },
    summary: `${out.length} match${out.length === 1 ? "" : "es"}`,
    touched: out.map((o) => String(o.id)),
  };
}

const REL_TYPES = ["COAUTHOR", "AFFILIATED", "SUBMITTED", "BID", "REVIEWED", "DECLARED_CONFLICT", "EXPERT_IN", "ANY"];

const DETAIL_TYPES = new Set(["COAUTHOR", "AFFILIATED", "SUBMITTED", "BID", "REVIEWED", "DECLARED_CONFLICT", "EXPERT_IN"]);

async function nextHops(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const id = argId(args.node_id, "node_id");
  const type = REL_TYPES.includes(String(args.rel_type ?? "ANY")) ? String(args.rel_type ?? "ANY") : "ANY";
  // Count every relationship type first, then sample each type separately, so a
  // busy type (hundreds of co-authors) never hides a small one (declared conflicts).
  const counts = await graph.rows<{ type: string; n: number }>(
    `MATCH (n {id: $id})-[r]-()
     WHERE ($type = 'ANY' AND type(r) IN $types) OR type(r) = $type
     RETURN type(r) AS type, count(r) AS n ORDER BY n DESC`,
    { id, type, types: [...DETAIL_TYPES] },
  );
  if (!counts.length) {
    return { result: { node: id, relationships: [], note: "No relationships of that type from this node." }, summary: "0 relationships", touched: [id] };
  }
  const from = ctx.base.people.get(id)?.name || ctx.base.submissionById.get(id)?.id || id;
  const result: Record<string, unknown> = { node: { id, name: from }, relationships: {} as Record<string, unknown> };
  const touched = [id];
  for (const { type: t, n } of counts) {
    if (!DETAIL_TYPES.has(t)) continue;
    const list = await graph.rows<{ id: string; name: string; labels: string[]; props: Record<string, unknown> }>(
      `MATCH (n {id: $id})-[r:${t}]-(m)
       RETURN m.id AS id, coalesce(m.name, m.title, m.id) AS name, labels(m) AS labels,
              {lastYear: r.lastYear, firstYear: r.firstYear, count: r.count, level: r.level, score: r.score, works: r.works, papers: r.papers} AS props
       ORDER BY coalesce(r.lastYear, r.score, r.works, 0) DESC, name LIMIT 8`,
      { id },
    );
    const sample = list.map((r) => {
      touched.push(r.id);
      const detail =
        t === "COAUTHOR" ? `${r.props.count} paper(s) together, last in ${r.props.lastYear}`
        : t === "AFFILIATED" ? `published from it ${r.props.firstYear}–${r.props.lastYear}`
        : t === "BID" ? `bid "${r.props.level}"`
        : t === "REVIEWED" ? `score ${r.props.score}`
        : t === "EXPERT_IN" ? `${r.props.works} paper(s) on this topic`
        : "";
      const ev = ctx.evidence.add(`${from} ${t} ${r.name}${detail ? ` (${detail})` : ""}`, [id, r.id], exists(
        `MATCH (a {id: $a})-[r:${t}]-(b {id: $b}) RETURN count(r) AS n`, { a: id, b: r.id },
      ));
      return { id: r.id, name: r.name, kind: r.labels.filter((l) => l !== "Author").join("/"), detail: detail || undefined, evidence: ev };
    });
    (result.relationships as Record<string, unknown>)[t] = { total: n, shown: sample };
  }
  return { result, summary: counts.map((c) => `${c.n} ${c.type}`).join(", "), touched };
}

/** Per-rule counts for one reviewer and one submission, under the current policy. */
async function ruleCounts(r: string, s: string, policy: Policy, year: number): Promise<Record<Rule, number>> {
  const p = { ...policyParams(policy, year), r, s };
  const one = async (cypher: string) => Number((await graph.rows<{ n: number }>(cypher, p))[0]?.n || 0);
  return {
    AUTHOR: await one("MATCH (:Person {id: $r})-[x:SUBMITTED]->(:Submission {id: $s}) RETURN count(x) AS n"),
    COAUTHOR: await one(
      `MATCH (:Person {id: $r})-[c:COAUTHOR]-(a:Person)-[:SUBMITTED]->(:Submission {id: $s})
       WHERE a.id <> $r AND c.lastYear >= $coauthorSince RETURN count(c) AS n`),
    INSTITUTION: await one(
      `MATCH (:Person {id: $r})-[x:AFFILIATED]->(:Institution)<-[y:AFFILIATED]-(a:Person)-[:SUBMITTED]->(:Submission {id: $s})
       WHERE a.id <> $r AND x.lastYear >= $institutionSince AND y.lastYear >= $institutionSince RETURN count(*) AS n`),
    SHARED_COAUTHORS: await one(
      `MATCH (rv:Person {id: $r})-[c1:COAUTHOR]-(m:Person)-[c2:COAUTHOR]-(a:Person)-[:SUBMITTED]->(:Submission {id: $s})
       WHERE a.id <> $r AND m <> rv AND m <> a AND c1.lastYear >= $sharedSince AND c2.lastYear >= $sharedSince
         AND NOT EXISTS { MATCH (rv)-[c:COAUTHOR]-(a) WHERE c.lastYear >= $coauthorSince }
       WITH a, count(DISTINCT m) AS shared WHERE shared >= $minShared RETURN count(a) AS n`),
    DECLARED: await one(
      `MATCH (:Person {id: $r})-[d:DECLARED_CONFLICT]-(a:Person)-[:SUBMITTED]->(:Submission {id: $s}) RETURN count(d) AS n`),
    RING: await one(
      `MATCH (a:Person)-[:SUBMITTED]->(:Submission {id: $s}) WHERE a.id <> $r
       MATCH p = (rv:Reviewer {id: $r})-[:FAVORED]->{1,6}(rv)
       WHERE any(n IN nodes(p) WHERE n = a) RETURN count(p) AS n`),
  };
}

function ruleCheck(rule: Rule, r: string, s: string, policy: Policy, year: number) {
  return async () => (await ruleCounts(r, s, policy, year))[rule] > 0;
}

async function checkConflict(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const r = argId(args.reviewer_id, "reviewer_id");
  const s = subId(args.submission_id, ctx);
  const sub = ctx.base.submissionById.get(s);
  if (!sub) throw new Error(`No submission ${s}`);
  let person: { name: string; reviewer: boolean } | undefined = ctx.base.people.get(r);
  if (!person) {
    const [row] = await graph.rows<{ name: string }>("MATCH (p:Person {id: $r}) RETURN p.name AS name", { r });
    if (!row) throw new Error(`No person ${r} in the graph; use find_entity first`);
    person = { name: row.name, reviewer: false };
  }
  if (!person.reviewer) {
    const isAuthor = sub.authors.includes(r);
    const ev = ctx.evidence.add(
      isAuthor ? `${person.name} is an author of ${s}, not a reviewer` : `${person.name} is not on the program committee`,
      [r, s],
      isAuthor
        ? exists("MATCH (p:Person {id: $r})-[x:SUBMITTED]->(:Submission {id: $s}) WHERE NOT p:Reviewer RETURN count(x) AS n", { r, s })
        : exists("MATCH (p:Person {id: $r}) WHERE NOT p:Reviewer RETURN count(p) AS n", { r }),
    );
    return {
      result: {
        person: personLabel(ctx, r),
        submission: { id: s, title: sub.title },
        isReviewer: false,
        isAuthorOfThisSubmission: isAuthor,
        note: isAuthor
          ? `${person.name} wrote ${s}. Authors are not reviewers, so the question of a reviewing conflict does not arise. Say this plainly; do not say "no conflict".`
          : `${person.name} is not on the program committee, so reviewing-conflict rules do not apply. Use connection_path to show how they are connected.`,
        evidence: ev,
      },
      summary: isAuthor ? "author of this paper" : "not a reviewer",
      touched: [r, s],
    };
  }
  const reviewer = personLabel(ctx, r);
  const c = ctx.analysis.conflicts.get(pairKey(r, s));
  if (!c) {
    const ev = ctx.evidence.add(`No conflict rule fires for ${reviewer.name || r} and ${s} under the current policy`, [r, s], async () => {
      const counts = await ruleCounts(r, s, ctx.policy, ctx.base.conferenceYear);
      return Object.values(counts).every((n) => n === 0);
    });
    return {
      result: { reviewer, submission: { id: s, title: sub.title }, conflict: false, rulesChecked: Object.values(RULES).map((x) => x.label), evidence: ev },
      summary: "no conflict",
      touched: [r, s],
    };
  }
  const ev = await conflictEvidence(c, ctx.base, ctx.policy);
  const findings = c.hits.map((h, i) => {
    const line = ev.lines.find((l) => l.rule === h.rule)?.text || RULES[h.rule].label;
    const id = ctx.evidence.add(line, [r, s, h.author, ...h.via.slice(0, 4)], ruleCheck(h.rule, r, s, ctx.policy, ctx.base.conferenceYear));
    return { rule: RULES[h.rule].label, severity: RULES[h.rule].severity, statement: line, evidence: id, n: i + 1 };
  });
  return {
    result: {
      reviewer,
      submission: { id: s, title: sub.title },
      conflict: true,
      blocksAssignment: isBlocked(c, ctx.policy),
      declaredByReviewer: c.declared,
      findings,
      publications: ev.works.slice(0, 5).map((w) => ({ id: w.id, year: w.year, title: w.title })),
    },
    summary: `${findings.length} rule${findings.length === 1 ? "" : "s"} fired`,
    touched: [r, s, ...c.hits.map((h) => h.author)],
  };
}

/** Lists go out as one string, so they are never cut down to a few items to fit. */
const idList = (ids: string[], max = 120) => (ids.length > max ? `${ids.slice(0, max).join(", ")}, and ${ids.length - max} more` : ids.join(", "));

/**
 * One reviewer against every submission: which papers they can review, which they
 * cannot and why. Answers "which papers can X review?" completely, with re-checks
 * that run the rule queries again for every paper in each list.
 */
async function reviewerOverview(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const r = argId(args.reviewer_id, "reviewer_id");
  const p = ctx.base.people.get(r);
  if (!p) throw new Error(`No reviewer ${r} in the graph; use find_entity first`);
  const who = p.name || r;
  if (!p.reviewer) {
    const own = ctx.base.submissions.filter((s) => s.authors.includes(r)).map((s) => s.id);
    return {
      result: {
        person: personLabel(ctx, r),
        isReviewer: false,
        authorOf: own,
        note: `${who} is not on the program committee, so they review no papers. Say this plainly.`,
        evidence: ctx.evidence.add(`${who} is not on the program committee`, [r], exists("MATCH (p:Person {id: $r}) WHERE NOT p:Reviewer RETURN count(p) AS n", { r })),
      },
      summary: "not a reviewer",
      touched: [r],
    };
  }
  const total = ctx.base.submissions.length;
  const conflicted = ctx.base.submissions
    .map((s) => ({ s: s.id, c: ctx.analysis.conflicts.get(pairKey(r, s.id)) }))
    .filter((x): x is { s: string; c: NonNullable<typeof x.c> } => Boolean(x.c));
  const blocked = conflicted.filter((x) => isBlocked(x.c, ctx.policy));
  const flaggedOnly = conflicted.filter((x) => !isBlocked(x.c, ctx.policy));
  const clean = ctx.base.submissions.map((s) => s.id).filter((s) => !conflicted.some((x) => x.s === s));
  const year = ctx.base.conferenceYear;
  const pol = ctx.policy;

  const cleanEv = clean.length
    ? ctx.evidence.add(`No conflict rule fires for ${who} and any of these ${clean.length} papers: ${idList(clean)}`, [r, ...clean], async () => {
        for (const s of clean) {
          const counts = await ruleCounts(r, s, pol, year);
          if (Object.values(counts).some((n) => n > 0)) return false;
        }
        return true;
      })
    : undefined;
  const describe = (xs: typeof conflicted) => xs.map((x) => `${x.s} (${x.c.rules.map((rule) => RULES[rule].short).join(", ")})`);
  const rulesHold = (xs: typeof conflicted) => async () => {
    for (const x of xs) {
      const counts = await ruleCounts(r, x.s, pol, year);
      if (!x.c.rules.every((rule) => counts[rule] > 0)) return false;
    }
    return true;
  };
  const blockedEv = blocked.length
    ? ctx.evidence.add(`${who} has a conflict that blocks assignment with ${blocked.length} papers: ${idList(describe(blocked), 60)}`, [r, ...blocked.map((x) => x.s)], rulesHold(blocked))
    : undefined;
  const flaggedEv = flaggedOnly.length
    ? ctx.evidence.add(`${who} has a non-blocking flag with ${flaggedOnly.length} papers under the current policy: ${idList(describe(flaggedOnly), 60)}`, [r, ...flaggedOnly.map((x) => x.s)], rulesHold(flaggedOnly))
    : undefined;
  const assigned = ctx.analysis.fair.filter((a) => a.reviewers.some((x) => x.id === r)).map((a) => a.submission);

  return {
    result: {
      reviewer: personLabel(ctx, r),
      papersChecked: total,
      canReview: { count: clean.length, papers: idList(clean), evidence: cleanEv },
      cannotReview: { count: blocked.length, papersWithRules: idList(describe(blocked), 60), evidence: blockedEv },
      flaggedButAllowed: flaggedOnly.length ? { count: flaggedOnly.length, papersWithRules: idList(describe(flaggedOnly), 60), evidence: flaggedEv } : undefined,
      inFairAssignment: assigned.length ? idList(assigned) : "none",
      note:
        `These lists cover all ${total} submissions. Give both counts (${clean.length} can be reviewed, ${blocked.length} cannot) ` +
        "and say the lists are complete; do not present only some papers as the answer.",
    },
    summary: `${clean.length} clean, ${blocked.length} blocked of ${total}`,
    touched: [r, ...conflicted.map((x) => x.s).slice(0, 30)],
  };
}

async function connectionPath(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const a = argId(args.from_id, "from_id");
  const b = argId(args.to_id, "to_id");
  const res = await pathGraph(a, b, ctx.base.people);
  if (!res) return { result: { from: a, to: b, path: null, note: "No chain of up to 4 co-authorship or institution steps." }, summary: "no path", touched: [a, b] };
  const steps = res.steps.map((text, i) => {
    const x = res.graph.edges[i];
    const t = x.label.startsWith("CO-AUTHORS") ? "COAUTHOR" : "AFFILIATED";
    return { step: i + 1, statement: text, evidence: ctx.evidence.add(text, [x.source, x.target], exists(`MATCH (a {id: $a})-[r:${t}]-(b {id: $b}) RETURN count(r) AS n`, { a: x.source, b: x.target })) };
  });
  return { result: { from: personLabel(ctx, a), to: personLabel(ctx, b), hops: steps.length, steps }, summary: `${steps.length}-step path`, touched: res.graph.nodes.map((n) => n.id) };
}

async function suggestReviewers(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const s = subId(args.submission_id, ctx);
  const k = Math.max(1, Math.min(6, Number(args.k) || 3));
  const sub = ctx.base.submissionById.get(s);
  if (!sub) throw new Error(`No submission ${s}`);
  const assigned = ctx.analysis.fair.find((a) => a.submission === s)?.reviewers || [];
  const extra = ctx.base.reviewers
    .filter((r) => !assigned.some((a) => a.id === r) && !sub.authors.includes(r) && !isBlocked(ctx.analysis.conflicts.get(pairKey(r, s)), ctx.policy))
    .map((r) => ({ id: r, affinity: ctx.base.affinity.get(pairKey(r, s)) ?? 0 }))
    .sort((x, y) => y.affinity - x.affinity);
  const picks = [...assigned.map((a) => ({ id: a.id, affinity: a.affinity, assigned: true })), ...extra.map((e) => ({ ...e, assigned: false }))].slice(0, k);
  const suggestions = picks.map((p) => {
    const name = ctx.base.people.get(p.id)?.name || p.id;
    const overlap = ctx.base.topicOverlap.get(pairKey(p.id, s));
    const text = `${name} has expertise match ${p.affinity.toFixed(3)} with ${s} and no blocking conflict under the current policy`;
    return {
      ...personLabel(ctx, p.id),
      topicMatch: Number(p.affinity.toFixed(3)),
      sharedTopics: overlap?.topics.slice(0, 3),
      inFairAssignment: p.assigned,
      evidence: ctx.evidence.add(text, [p.id, s], async () => {
        const rows = await graph.rows<{ a: number }>(
          "MATCH (r:Person {id: $r}), (x:Submission {id: $s}) RETURN vector.similarity.cosine(r.expertise, x.embedding) AS a",
          { r: p.id, s },
        );
        return Math.abs(Number(rows[0]?.a) - p.affinity) < 1e-3 && !isBlocked(ctx.analysis.conflicts.get(pairKey(p.id, s)), ctx.policy);
      }),
    };
  });
  // Same definition as the Assignment page: the best-matching reviewers that a blocking conflict keeps off.
  const blockedAll = ctx.base.reviewers
    .map((r) => ({ id: r, affinity: ctx.base.affinity.get(pairKey(r, s)) ?? 0 }))
    .filter((n) => isBlocked(ctx.analysis.conflicts.get(pairKey(n.id, s)), ctx.policy))
    .sort((a, b) => b.affinity - a.affinity);
  const excluded = blockedAll
    .slice(0, 6)
    .map((n) => {
      const c = ctx.analysis.conflicts.get(pairKey(n.id, s))!;
      const h = c.hits[0];
      return {
        ...personLabel(ctx, n.id),
        topicMatch: Number(n.affinity.toFixed(3)),
        excludedBecause: c.rules.map((r) => RULES[r].label),
        evidence: ctx.evidence.add(
          `${ctx.base.people.get(n.id)?.name || n.id} is excluded from ${s}: ${c.rules.map((r) => RULES[r].label).join(", ")}`,
          [n.id, s, h.author],
          ruleCheck(h.rule, n.id, s, ctx.policy, ctx.base.conferenceYear),
        ),
      };
    });
  return {
    result: {
      submission: { id: s, title: sub.title },
      suggestions,
      excludedHighMatches: excluded,
      excludedTotal: blockedAll.length,
      note: `excludedHighMatches are the ${excluded.length} best-matching of ${blockedAll.length} reviewers kept off ${s}. Mention each of them, or say how many you left out.`,
    },
    summary: `${suggestions.length} suggested, ${excluded.length} excluded`,
    touched: [s, ...suggestions.map((x) => x.id), ...excluded.map((x) => x.id)],
  };
}

async function ringReport(ctx: ToolContext): Promise<ToolOutput> {
  const rings = ctx.analysis.rings.map((ring) => {
    const members = ring.members.map((m) => personLabel(ctx, m));
    const longest = ring.cycles[0];
    const names = (ids: string[]) => ids.map((m) => ctx.base.people.get(m)?.name || m);
    const cycleText = `${names(longest.members).join(" then ")} then back to ${names([longest.members[0]])[0]}: each bid eagerly on the next member's paper and scored it 8+`;
    const cycleEv = ctx.evidence.add(cycleText, ring.members, async () => {
      const rows = await graph.rows<{ members: string[] }>(
        `MATCH p = (a:Reviewer {id: $first})-[:FAVORED]->{2,6}(a) RETURN [n IN nodes(p) | n.id][0..-1] AS members`,
        { first: longest.members[0] },
      );
      return rows.some((r) => r.members.length === longest.members.length && r.members.every((m) => longest.members.includes(m)));
    });
    const gaps = ring.scoreGap.map((g) => ({
      submission: g.submission,
      ringAverage: Number(g.ringAvg.toFixed(1)),
      othersAverage: g.othersAvg === null ? null : Number(g.othersAvg.toFixed(1)),
      evidence: ctx.evidence.add(
        `${g.submission}: ring members scored it ${g.ringAvg.toFixed(1)} on average, other reviewers ${g.othersAvg === null ? "none" : g.othersAvg.toFixed(1)}`,
        [g.submission],
        async () => {
          const [row] = await graph.rows<{ ring: number | null; others: number | null }>(
            `MATCH (:Submission {id: $s})<-[rv:REVIEWED]-(r:Reviewer)
             RETURN avg(CASE WHEN r.id IN $m THEN rv.score END) AS ring, avg(CASE WHEN NOT r.id IN $m THEN rv.score END) AS others`,
            { s: g.submission, m: ring.members },
          );
          const close = (a: number | null | undefined, b: number | null) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 0.05);
          return close(row?.ring, g.ringAvg) && close(row?.others, g.othersAvg);
        },
      ),
    }));
    const ties = ring.hiddenTies.filter((t) => t.sharedCoauthors.length).slice(0, 6).map((t) => ({
      members: names([t.memberA, t.memberB]),
      sharedCoauthors: t.sharedCoauthors,
      wroteTogetherDirectly: t.directCoauthors,
      evidence: ctx.evidence.add(
        `${names([t.memberA])[0]} and ${names([t.memberB])[0]} share co-authors ${t.sharedCoauthors.join(", ")}${t.directCoauthors ? "" : " but never wrote together"}`,
        [t.memberA, t.memberB],
        exists("MATCH (:Person {id: $a})-[:COAUTHOR]-(m:Person)-[:COAUTHOR]-(:Person {id: $b}) RETURN count(DISTINCT m) AS n", { a: t.memberA, b: t.memberB }),
      ),
    }));
    return {
      ring: ring.id,
      synthetic: ring.synthetic,
      members,
      memberCount: ring.members.length,
      distinctLoopsAmongMembers: ring.cycles.length,
      longestCycle: { people: longest.members.length, statement: cycleText, evidence: cycleEv },
      scoreGaps: gaps,
      hiddenTies: ties,
    };
  });
  return {
    result: rings.length ? { rings, note: "A ring alert is a signal for human review, not proof." } : { rings: [], note: "No cycles of favourable reviews." },
    summary: `${rings.length} ring${rings.length === 1 ? "" : "s"}`,
    touched: ctx.analysis.rings.flatMap((r) => r.members),
  };
}

async function paperOverview(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const s = subId(args.submission_id, ctx);
  const sub = ctx.base.submissionById.get(s);
  if (!sub) throw new Error(`No submission ${s}`);
  const authors = sub.authors.map((a) => ({
    ...personLabel(ctx, a),
    evidence: ctx.evidence.add(`${ctx.base.people.get(a)?.name || a} is an author of ${s}`, [a, s], exists("MATCH (:Person {id: $a})-[x:SUBMITTED]->(:Submission {id: $s}) RETURN count(x) AS n", { a, s })),
  }));
  const when = ctx.base.mode === "own" ? "in the current assignment" : "in round one";
  const reviews = ctx.base.baseline.filter((r) => r.submission === s).map((r) => {
    const c = ctx.analysis.conflicts.get(pairKey(r.reviewer, s));
    const who = ctx.base.people.get(r.reviewer)?.name || r.reviewer;
    return {
      ...personLabel(ctx, r.reviewer),
      score: r.score ?? undefined,
      conflict: c ? c.rules.map((x) => RULES[x].label) : undefined,
      evidence:
        r.score === null
          ? ctx.evidence.add(`${who} is assigned to ${s} ${when}`, [r.reviewer, s],
              exists("MATCH (:Person {id: $r})-[x:REVIEWED]->(:Submission {id: $s}) RETURN count(x) AS n", { r: r.reviewer, s }))
          : ctx.evidence.add(`${who} reviewed ${s} ${when} and scored it ${r.score}`, [r.reviewer, s],
              exists("MATCH (:Person {id: $r})-[x:REVIEWED]->(:Submission {id: $s}) WHERE x.score = $score RETURN count(x) AS n", { r: r.reviewer, s, score: r.score })),
    };
  });
  const conflicts = [...ctx.analysis.conflicts.values()].filter((c) => c.submission === s);
  return {
    result: {
      submission: { id: s, title: sub.title, synthetic: sub.synthetic || undefined, topics: sub.topics },
      authors,
      [ctx.base.mode === "own" ? "currentReviewers" : "roundOneReviews"]: reviews,
      conflictsWithReviewers: { total: conflicts.length, blocking: conflicts.filter((c) => isBlocked(c, ctx.policy)).length },
    },
    summary: `${authors.length} authors, ${reviews.length} reviews`,
    touched: [s, ...sub.authors, ...reviews.map((r) => r.id)],
  };
}

export const TOOL_IMPLS: Record<string, (ctx: ToolContext, args: Record<string, unknown>) => Promise<ToolOutput>> = {
  find_entity: findEntity,
  next_hops: nextHops,
  check_conflict: checkConflict,
  reviewer_overview: reviewerOverview,
  connection_path: connectionPath,
  suggest_reviewers: suggestReviewers,
  ring_report: (ctx) => ringReport(ctx),
  paper_overview: paperOverview,
};

export const TOOL_LABELS: Record<string, string> = {
  find_entity: "Find in graph",
  next_hops: "Walk one step",
  check_conflict: "Check conflict rules",
  reviewer_overview: "One reviewer vs. every paper",
  connection_path: "Shortest connection",
  suggest_reviewers: "Fair reviewer suggestions",
  ring_report: "Ring report",
  paper_overview: "Paper overview",
};
