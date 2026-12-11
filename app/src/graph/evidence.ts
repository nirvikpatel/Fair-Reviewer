/**
 * Turns a conflict into human-readable evidence: plain sentences, the small
 * subgraph that proves it, and the publications behind each link.
 */
import { graph } from "./client";
import type { BaseData } from "./analysis";
import { fetchPeople, nameOf, policyParams } from "./analysis";
import type { Conflict, Person, Policy, Rule } from "./model";

export type NodeKind = "reviewer" | "author" | "submission" | "institution" | "person" | "work" | "ring";

export interface GNode {
  id: string;
  label: string;
  kind: NodeKind;
  synthetic?: boolean;
  sub?: string;
}
export interface GEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: "conflict" | "soft" | "plain" | "ring" | "fair";
  /** strong: drawn thicker (the main loop); faded: drawn faint so the main loop reads first. */
  emphasis?: "strong" | "faded";
}
export interface EvidenceGraph {
  nodes: GNode[];
  edges: GEdge[];
}

export interface EvidenceLine {
  rule: Rule;
  text: string;
}

export interface ConflictEvidence {
  graph: EvidenceGraph;
  lines: EvidenceLine[];
  works: { id: string; title: string; year: number; synthetic: boolean }[];
  cypher: { name: string; params: Record<string, unknown> }[];
}

function short(s: string, n = 38) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export async function conflictEvidence(c: Conflict, base: BaseData, policy: Policy): Promise<ConflictEvidence> {
  const params = policyParams(policy, base.conferenceYear);
  const sub = base.submissionById.get(c.submission);
  const nodes = new Map<string, GNode>();
  const edges: GEdge[] = [];
  const lines: EvidenceLine[] = [];
  const workIds = new Set<string>();
  const cypher: ConflictEvidence["cypher"] = [];

  let sharedShown = 0;
  const extraIds = new Set<string>();
  for (const h of c.hits) {
    if (!base.people.has(h.author)) extraIds.add(h.author);
    for (const v of h.via) if (h.rule === "SHARED_COAUTHORS" && !base.people.has(v)) extraIds.add(v);
  }
  const extra = new Map<string, Person>((await fetchPeople([...extraIds])).map((p) => [p.id, p]));
  const name = (id: string) => base.people.get(id)?.name || extra.get(id)?.name || id;
  const synthetic = (id: string) => Boolean(base.people.get(id)?.synthetic || extra.get(id)?.synthetic);

  const addNode = (n: GNode) => {
    if (!nodes.has(n.id)) nodes.set(n.id, n);
  };
  addNode({ id: c.reviewer, label: name(c.reviewer), kind: "reviewer", synthetic: synthetic(c.reviewer), sub: "Reviewer" });
  addNode({ id: c.submission, label: c.submission, kind: "submission", synthetic: sub?.synthetic, sub: short(sub?.title || "", 30) });
  const addAuthor = (a: string) => {
    addNode({ id: a, label: name(a), kind: "author", synthetic: synthetic(a), sub: "Author" });
    if (!edges.some((e) => e.source === a && e.target === c.submission)) {
      edges.push({ id: `sub:${a}`, source: a, target: c.submission, label: "SUBMITTED", kind: "plain" });
    }
  };

  for (const h of c.hits) {
    const R = name(c.reviewer);
    const A = name(h.author);
    if (h.rule === "AUTHOR") {
      edges.push({ id: `author:${c.reviewer}`, source: c.reviewer, target: c.submission, label: "SUBMITTED", kind: "conflict" });
      lines.push({ rule: h.rule, text: `${R} is an author of ${c.submission}.` });
      cypher.push({ name: "conflict-author", params: {} });
    } else if (h.rule === "COAUTHOR") {
      addAuthor(h.author);
      const rel = await graph.rows<{ count: number; firstYear: number; lastYear: number }>(
        "MATCH (:Person {id: $r})-[c:COAUTHOR]-(:Person {id: $a}) RETURN c.count AS count, c.firstYear AS firstYear, c.lastYear AS lastYear",
        { r: c.reviewer, a: h.author },
      );
      const e = rel[0];
      edges.push({ id: `co:${h.author}`, source: c.reviewer, target: h.author, label: `CO-AUTHORS · ${e?.lastYear ?? ""}`, kind: "conflict" });
      h.works.forEach((w) => workIds.add(w));
      lines.push({
        rule: h.rule,
        text: e
          ? `${R} and ${A} wrote ${e.count} paper${e.count === 1 ? "" : "s"} together (${e.firstYear === e.lastYear ? e.lastYear : `${e.firstYear}–${e.lastYear}`}).`
          : `${R} and ${A} are co-authors.`,
      });
      cypher.push({ name: "conflict-coauthor", params });
    } else if (h.rule === "INSTITUTION" && h.institution) {
      addAuthor(h.author);
      const rows = await graph.rows<{ inst: string; rf: number; rl: number; af: number; al: number }>(
        `MATCH (:Person {id: $r})-[x:AFFILIATED]->(i:Institution {id: $i})<-[y:AFFILIATED]-(:Person {id: $a})
         RETURN i.name AS inst, x.firstYear AS rf, x.lastYear AS rl, y.firstYear AS af, y.lastYear AS al`,
        { r: c.reviewer, a: h.author, i: h.institution },
      );
      const row = rows[0];
      const instName = row?.inst || base.institutions.get(h.institution) || h.institution;
      addNode({ id: h.institution, label: short(instName, 30), kind: "institution", sub: "Institution" });
      edges.push({ id: `ri:${h.institution}`, source: c.reviewer, target: h.institution, label: row ? `AFFILIATED · ${row.rf}–${row.rl}` : "AFFILIATED", kind: "conflict" });
      edges.push({ id: `ai:${h.author}:${h.institution}`, source: h.author, target: h.institution, label: row ? `AFFILIATED · ${row.af}–${row.al}` : "AFFILIATED", kind: "conflict" });
      lines.push({
        rule: h.rule,
        text: row
          ? `${R} (${row.rf}–${row.rl}) and ${A} (${row.af}–${row.al}) both published from ${instName}.`
          : `${R} and ${A} both published from ${instName}.`,
      });
      cypher.push({ name: "conflict-institution", params });
    } else if (h.rule === "SHARED_COAUTHORS") {
      addAuthor(h.author);
      const rows = await graph.rows<{ m: string; name: string; y1: number; y2: number; w1: string[]; w2: string[]; syn: boolean }>(
        `MATCH (:Person {id: $r})-[c1:COAUTHOR]-(m:Person)-[c2:COAUTHOR]-(:Person {id: $a})
         WHERE m.id IN $via
         RETURN m.id AS m, m.name AS name, c1.lastYear AS y1, c2.lastYear AS y2, c1.works AS w1, c2.works AS w2,
                coalesce(m.synthetic, false) AS syn
         ORDER BY y1 + y2 DESC LIMIT 6`,
        { r: c.reviewer, a: h.author, via: h.via },
      );
      for (const m of rows) {
        // Keep the picture readable: at most 8 shared co-authors drawn; the sentence lists them all.
        if (!nodes.has(m.m) && sharedShown >= 8) continue;
        if (!nodes.has(m.m)) sharedShown += 1;
        addNode({ id: m.m, label: m.name, kind: "person", synthetic: m.syn, sub: "Shared co-author" });
        edges.push({ id: `rm:${m.m}`, source: c.reviewer, target: m.m, label: `CO-AUTHORS · ${m.y1}`, kind: "soft" });
        edges.push({ id: `ma:${m.m}:${h.author}`, source: m.m, target: h.author, label: `CO-AUTHORS · ${m.y2}`, kind: "soft" });
        (m.w1 || []).slice(0, 2).forEach((w) => workIds.add(w));
        (m.w2 || []).slice(0, 2).forEach((w) => workIds.add(w));
      }
      const names = rows.map((m) => m.name);
      const more = h.via.length - names.length;
      const direct = await graph.rows<{ last: number }>(
        "MATCH (:Person {id: $r})-[c:COAUTHOR]-(:Person {id: $a}) RETURN max(c.lastYear) AS last",
        { r: c.reviewer, a: h.author },
      );
      const last = direct[0]?.last;
      const opener = last ? `${R} has not written with ${A} since ${last}` : `${R} never wrote with ${A}`;
      lines.push({
        rule: h.rule,
        text: `${opener}, but both wrote with ${listText(names)}${more > 0 ? ` and ${more} more` : ""} since ${params.sharedSince}.`,
      });
      cypher.push({ name: "conflict-shared-coauthors", params });
    } else if (h.rule === "DECLARED") {
      addAuthor(h.author);
      edges.push({ id: `decl:${h.author}`, source: c.reviewer, target: h.author, label: "DECLARED CONFLICT", kind: "conflict" });
      lines.push({ rule: h.rule, text: `${R} listed ${A} as a conflict (declarations are simulated).` });
      cypher.push({ name: "conflict-declared", params: {} });
    } else if (h.rule === "RING") {
      addAuthor(h.author);
      edges.push({ id: `ring:${h.author}`, source: c.reviewer, target: h.author, label: `SAME RING ${h.via[0] || ""}`, kind: "ring" });
      lines.push({ rule: h.rule, text: `${R} and ${A} are members of suspected ring ${h.via[0] || ""} (synthetic).` });
      cypher.push({ name: "ring-cycles", params: {} });
    }
  }

  const works = workIds.size
    ? await graph.rows<{ id: string; title: string; year: number; synthetic: boolean }>(
        "MATCH (w:Work) WHERE w.id IN $ids RETURN w.id AS id, w.title AS title, w.year AS year, coalesce(w.synthetic, false) AS synthetic ORDER BY year DESC",
        { ids: [...workIds].slice(0, 12) },
      )
    : [];

  return { graph: { nodes: [...nodes.values()], edges }, lines, works, cypher };
}

export function listText(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** The ring as a graph: members, their papers, FAVORED edges and the hidden hubs. */
/**
 * The ring's members and the favourable reviews between them. With `loop` (one cycle, in order), the
 * members are placed in that order and its edges are marked strong, the rest faded, so the main loop
 * reads as a circle instead of crossing diagonals.
 */
export async function ringGraph(members: string[], people: Map<string, Person>, loop?: string[]): Promise<EvidenceGraph> {
  const nodes = new Map<string, GNode>();
  const edges: GEdge[] = [];
  const favored = await graph.rows<{ r: string; a: string; s: string; score: number }>(
    "MATCH (r:Reviewer)-[f:FAVORED]->(a:Person) WHERE r.id IN $m AND a.id IN $m RETURN r.id AS r, a.id AS a, f.submission AS s, f.score AS score",
    { m: members },
  );
  const hubs = await graph.rows<{ x: string; m: string; name: string; syn: boolean }>(
    `UNWIND $m AS x MATCH (:Person {id: x})-[:COAUTHOR]-(h:Person)
     WITH h, collect(DISTINCT x) AS xs WHERE size(xs) >= 2
     UNWIND xs AS x RETURN x, h.id AS m, h.name AS name, coalesce(h.synthetic, false) AS syn`,
    { m: members },
  );
  const order = loop?.length ? [...loop.filter((m) => members.includes(m)), ...members.filter((m) => !loop.includes(m))] : members;
  for (const m of order) {
    nodes.set(m, { id: m, label: nameOf(people, m), kind: "ring", synthetic: people.get(m)?.synthetic, sub: people.get(m)?.institution });
  }
  // Members are drawn around a circle in this order; only label edges between
  // neighbours so the labels of the diagonals do not pile up in the middle.
  const adjacent = (a: string, b: string) => {
    const i = order.indexOf(a);
    const j = order.indexOf(b);
    const d = Math.abs(i - j);
    return d === 1 || d === order.length - 1;
  };
  const onLoop = (a: string, b: string) => {
    if (!loop?.length) return false;
    const i = loop.indexOf(a);
    return i >= 0 && loop[(i + 1) % loop.length] === b;
  };
  for (const f of favored) {
    const main = onLoop(f.r, f.a);
    const label = (loop?.length ? main : adjacent(f.r, f.a)) ? `${f.s} · scored ${f.score}` : "";
    edges.push({ id: `f:${f.r}:${f.a}:${f.s}`, source: f.r, target: f.a, label, kind: "ring", emphasis: loop?.length ? (main ? "strong" : "faded") : undefined });
  }
  for (const h of hubs) {
    if (!nodes.has(h.m)) nodes.set(h.m, { id: h.m, label: h.name, kind: "person", synthetic: h.syn, sub: "Shared co-author" });
    edges.push({ id: `h:${h.m}:${h.x}`, source: h.m, target: h.x, label: "", kind: "soft" });
  }
  return { nodes: [...nodes.values()], edges };
}

export async function pathGraph(fromId: string, toId: string, people: Map<string, Person>): Promise<{ graph: EvidenceGraph; steps: string[] } | null> {
  const rows = await graph.rows<{ ns: { id: string; name: string; kind: string; syn: boolean }[]; rs: { type: string; lastYear: number | null; firstYear: number | null }[] }>(
    `MATCH (a:Person {id: $from}), (b:Person {id: $to})
     MATCH p = SHORTEST 1 (a)-[:COAUTHOR|AFFILIATED]-{1,4}(b)
     RETURN [n IN nodes(p) | {id: n.id, name: n.name, kind: CASE WHEN n:Institution THEN 'institution' ELSE 'person' END,
             syn: coalesce(n.synthetic, false)}] AS ns,
            [r IN relationships(p) | {type: type(r), firstYear: r.firstYear, lastYear: r.lastYear}] AS rs`,
    { from: fromId, to: toId },
  );
  const row = rows[0];
  if (!row) return null;
  const nodes: GNode[] = row.ns.map((n, i) => ({
    id: n.id,
    label: n.name || people.get(n.id)?.name || n.id,
    kind: n.kind === "institution" ? "institution" : i === 0 ? "reviewer" : i === row.ns.length - 1 ? "author" : "person",
    synthetic: n.syn,
  }));
  const edges: GEdge[] = row.rs.map((r, i) => ({
    id: `p${i}`,
    source: row.ns[i].id,
    target: row.ns[i + 1].id,
    label: `${r.type === "COAUTHOR" ? "CO-AUTHORS" : "AFFILIATED"} · ${r.lastYear ?? ""}`,
    kind: "plain",
  }));
  const steps = row.rs.map((r, i) => {
    const a = nodes[i].label;
    const b = nodes[i + 1].label;
    if (r.type === "COAUTHOR") return `${a} co-wrote with ${b} (last in ${r.lastYear}).`;
    return nodes[i].kind === "institution" ? `${b} published from ${a} (until ${r.lastYear}).` : `${a} published from ${b} (until ${r.lastYear}).`;
  });
  return { graph: { nodes, edges }, steps };
}
