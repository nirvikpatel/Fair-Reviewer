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
import { pairKey, policyParams, topicOnly, isBlocked } from "../graph/analysis";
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
function subId(v: unknown): string {
  const s = String(v ?? "").trim().toUpperCase();
  const m = s.match(/^S-?(\d{1,3})$/);
  if (!m) throw new Error("submission_id must look like S-07");
  return `S-${m[1].padStart(2, "0")}`;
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
    const s = ctx.base.submissionById.get(`S-${sm[1].padStart(2, "0")}`);
    if (s) out.push({ type: "submission", id: s.id, title: s.title, synthetic: s.synthetic || undefined });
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

async function nextHops(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const id = argId(args.node_id, "node_id");
  const type = REL_TYPES.includes(String(args.rel_type ?? "ANY")) ? String(args.rel_type ?? "ANY") : "ANY";
  const rows = await graph.rows<{ type: string; out: boolean; id: string; name: string; labels: string[]; props: Record<string, unknown> }>(
    `MATCH (n {id: $id})-[r]-(m)
     WHERE ($type = 'ANY' AND NOT type(r) IN ['AUTHORED', 'FAVORED', 'ON', 'TOUCHED', 'ABOUT', 'CALLED', 'CITED']) OR type(r) = $type
     RETURN type(r) AS type, startNode(r) = n AS out, m.id AS id, coalesce(m.name, m.title, m.id) AS name, labels(m) AS labels,
            {lastYear: r.lastYear, firstYear: r.firstYear, count: r.count, level: r.level, score: r.score, works: r.works, papers: r.papers} AS props
     LIMIT 400`,
    { id, type },
  );
  if (!rows.length) {
    return { result: { node: id, relationships: [], note: "No relationships of that type from this node." }, summary: "0 relationships", touched: [id] };
  }
  const groups = new Map<string, typeof rows>();
  for (const r of rows) groups.set(r.type, [...(groups.get(r.type) || []), r]);
  const from = ctx.base.people.get(id)?.name || ctx.base.submissionById.get(id)?.id || id;
  const result: Record<string, unknown> = { node: { id, name: from }, relationships: {} as Record<string, unknown> };
  const touched = [id];
  for (const [t, list] of groups) {
    list.sort((a, b) => Number(b.props.lastYear || b.props.score || 0) - Number(a.props.lastYear || a.props.score || 0));
    const sample = list.slice(0, 8).map((r) => {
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
    (result.relationships as Record<string, unknown>)[t] = { total: list.length, shown: sample };
  }
  return { result, summary: [...groups].map(([t, l]) => `${l.length} ${t}`).join(", "), touched };
}

function ruleCheck(rule: Rule, r: string, s: string, author: string, policy: Policy, year: number, via: string[], institution: string | null) {
  const p = policyParams(policy, year);
  switch (rule) {
    case "AUTHOR":
      return exists("MATCH (:Person {id: $r})-[x:SUBMITTED]->(:Submission {id: $s}) RETURN count(x) AS n", { r, s });
    case "COAUTHOR":
      return exists("MATCH (:Person {id: $r})-[c:COAUTHOR]-(:Person {id: $a}) WHERE c.lastYear >= $since RETURN count(c) AS n", { r, a: author, since: p.coauthorSince });
    case "INSTITUTION":
      return exists(
        "MATCH (:Person {id: $r})-[x:AFFILIATED]->(:Institution {id: $i})<-[y:AFFILIATED]-(:Person {id: $a}) WHERE x.lastYear >= $since AND y.lastYear >= $since RETURN count(*) AS n",
        { r, a: author, i: institution, since: p.institutionSince },
      );
    case "SHARED_COAUTHORS":
      return exists("MATCH (:Person {id: $r})-[:COAUTHOR]-(m:Person)-[:COAUTHOR]-(:Person {id: $a}) WHERE m.id IN $via RETURN count(DISTINCT m) AS n", { r, a: author, via });
    case "DECLARED":
      return exists("MATCH (:Person {id: $r})-[d:DECLARED_CONFLICT]-(:Person {id: $a}) RETURN count(d) AS n", { r, a: author });
    case "RING":
      return exists("MATCH p = (:Reviewer {id: $r})-[:FAVORED]->{1,6}(:Reviewer {id: $r}) RETURN count(p) AS n", { r });
  }
}

async function checkConflict(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const r = argId(args.reviewer_id, "reviewer_id");
  const s = subId(args.submission_id);
  const sub = ctx.base.submissionById.get(s);
  if (!sub) throw new Error(`No submission ${s}`);
  const reviewer = personLabel(ctx, r);
  const c = ctx.analysis.conflicts.get(pairKey(r, s));
  if (!c) {
    const ev = ctx.evidence.add(`No conflict rule fires for ${reviewer.name || r} and ${s} under the current policy`, [r, s], async () => !ctx.analysis.conflicts.has(pairKey(r, s)));
    return {
      result: { reviewer, submission: { id: s, title: sub.title }, conflict: false, rulesChecked: Object.values(RULES).map((x) => x.label), evidence: ev },
      summary: "no conflict",
      touched: [r, s],
    };
  }
  const ev = await conflictEvidence(c, ctx.base, ctx.policy);
  const findings = c.hits.map((h, i) => {
    const line = ev.lines.find((l) => l.rule === h.rule)?.text || RULES[h.rule].label;
    const id = ctx.evidence.add(line, [r, s, h.author, ...h.via.slice(0, 4)], ruleCheck(h.rule, r, s, h.author, ctx.policy, ctx.base.conferenceYear, h.via, h.institution)!);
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
  const s = subId(args.submission_id);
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
    const text = `${name} has topic match ${p.affinity.toFixed(3)} with ${s} and no blocking conflict under the current policy`;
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
  const naive = topicOnly(ctx.base, s, 6);
  const excluded = naive
    .filter((n) => isBlocked(ctx.analysis.conflicts.get(pairKey(n.id, s)), ctx.policy))
    .slice(0, 4)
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
          ruleCheck(h.rule, n.id, s, h.author, ctx.policy, ctx.base.conferenceYear, h.via, h.institution)!,
        ),
      };
    });
  return {
    result: { submission: { id: s, title: sub.title }, suggestions, excludedHighMatches: excluded },
    summary: `${suggestions.length} suggested, ${excluded.length} excluded`,
    touched: [s, ...suggestions.map((x) => x.id), ...excluded.map((x) => x.id)],
  };
}

async function ringReport(ctx: ToolContext): Promise<ToolOutput> {
  const rings = ctx.analysis.rings.map((ring) => {
    const members = ring.members.map((m) => personLabel(ctx, m));
    const longest = ring.cycles[0];
    const names = (ids: string[]) => ids.map((m) => ctx.base.people.get(m)?.name || m);
    const cycleText = `${names(longest.members).join(" → ")} → ${names([longest.members[0]])[0]}: each bid eagerly on the next member's paper and scored it 8+`;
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
        exists("MATCH (:Submission {id: $s})<-[rv:REVIEWED]-(r:Reviewer) WHERE r.id IN $m AND rv.score >= 8 RETURN count(rv) AS n", { s: g.submission, m: ring.members }),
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
    return { ring: ring.id, synthetic: ring.synthetic, members, cycles: ring.cycles.length, longestCycle: { statement: cycleText, evidence: cycleEv }, scoreGaps: gaps, hiddenTies: ties };
  });
  return {
    result: rings.length ? { rings, note: "A ring alert is a signal for human review, not proof." } : { rings: [], note: "No cycles of favourable reviews." },
    summary: `${rings.length} ring${rings.length === 1 ? "" : "s"}`,
    touched: ctx.analysis.rings.flatMap((r) => r.members),
  };
}

async function paperOverview(ctx: ToolContext, args: Record<string, unknown>): Promise<ToolOutput> {
  const s = subId(args.submission_id);
  const sub = ctx.base.submissionById.get(s);
  if (!sub) throw new Error(`No submission ${s}`);
  const authors = sub.authors.map((a) => ({
    ...personLabel(ctx, a),
    evidence: ctx.evidence.add(`${ctx.base.people.get(a)?.name || a} is an author of ${s}`, [a, s], exists("MATCH (:Person {id: $a})-[x:SUBMITTED]->(:Submission {id: $s}) RETURN count(x) AS n", { a, s })),
  }));
  const reviews = ctx.base.baseline.filter((r) => r.submission === s).map((r) => {
    const c = ctx.analysis.conflicts.get(pairKey(r.reviewer, s));
    return {
      ...personLabel(ctx, r.reviewer),
      score: r.score,
      conflict: c ? c.rules.map((x) => RULES[x].label) : undefined,
      evidence: ctx.evidence.add(`${ctx.base.people.get(r.reviewer)?.name || r.reviewer} reviewed ${s} in round one and scored it ${r.score}`, [r.reviewer, s],
        exists("MATCH (:Person {id: $r})-[x:REVIEWED]->(:Submission {id: $s}) WHERE x.score = $score RETURN count(x) AS n", { r: r.reviewer, s, score: r.score })),
    };
  });
  const conflicts = [...ctx.analysis.conflicts.values()].filter((c) => c.submission === s);
  return {
    result: {
      submission: { id: s, title: sub.title, synthetic: sub.synthetic || undefined, topics: sub.topics },
      authors,
      roundOneReviews: reviews,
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
  connection_path: connectionPath,
  suggest_reviewers: suggestReviewers,
  ring_report: (ctx) => ringReport(ctx),
  paper_overview: paperOverview,
};

export const TOOL_LABELS: Record<string, string> = {
  find_entity: "Find in graph",
  next_hops: "Walk one step",
  check_conflict: "Check conflict rules",
  connection_path: "Shortest connection",
  suggest_reviewers: "Fair reviewer suggestions",
  ring_report: "Ring report",
  paper_overview: "Paper overview",
};
