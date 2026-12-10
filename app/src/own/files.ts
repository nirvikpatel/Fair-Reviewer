/**
 * Reading the chair's files. Everything here runs in the browser; nothing is
 * uploaded. People are identified by ORCID iD or OpenAlex author id, because
 * names alone are ambiguous and cost more OpenAlex lookups.
 *
 *   papers.csv     paper_id, title, abstract, author_ids
 *   reviewers.csv  reviewer_id, name, declared_conflicts
 *   pairs.csv      reviewer_id, paper_id, bid, assigned, score, affinity   (optional)
 *
 * Lists inside a cell (author_ids, declared_conflicts) are separated by ";" or "|".
 */
import { csvRecords } from "../lib/csv";

export const LIMITS = { papers: 300, reviewers: 300, people: 400, peopleWithKey: 1500, fileBytes: 2_000_000 };

export interface PersonRef {
  kind: "orcid" | "openalex";
  /** Normalised: 0000-0002-1825-0097 or A5023888391. */
  value: string;
}

export interface PaperRow { ref: string; title: string; abstract: string; authors: PersonRef[] }
export interface ReviewerRow { id: PersonRef; name: string; declared: PersonRef[] }
export interface PairRow { reviewer: PersonRef; paper: string; bid: string | null; assigned: boolean; score: number | null; affinity: number | null }

export interface Parsed<T> {
  rows: T[];
  errors: string[];
  warnings: string[];
}

export const refKey = (r: PersonRef) => `${r.kind}:${r.value}`;

const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
const OPENALEX_RE = /^A\d{4,12}$/;

/** An ORCID iD or OpenAlex author id, with or without its URL prefix. */
export function parsePersonRef(raw: string): PersonRef | null {
  const s = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?orcid\.org\//i, "")
    .replace(/^https?:\/\/(api\.)?openalex\.org\/(authors\/)?/i, "")
    .replace(/^orcid:/i, "")
    .toUpperCase();
  if (ORCID_RE.test(s)) return { kind: "orcid", value: s };
  if (OPENALEX_RE.test(s)) return { kind: "openalex", value: s };
  return null;
}

const pick = (rec: Record<string, string>, names: string[]) => {
  for (const n of names) if (rec[n] !== undefined && rec[n] !== "") return rec[n];
  return "";
};
const has = (headers: string[], names: string[]) => names.some((n) => headers.includes(n));
const splitList = (s: string) => s.split(/[;|]/).map((x) => x.trim()).filter(Boolean);

const H = {
  paperId: ["paper_id", "id", "paper", "submission_id", "submission", "number", "paper_number"],
  title: ["title", "paper_title"],
  abstract: ["abstract", "summary"],
  authors: ["author_ids", "authors", "author_orcids", "author_openalex_ids", "orcids"],
  reviewerId: ["reviewer_id", "id", "orcid", "openalex_id", "reviewer", "reviewer_orcid"],
  name: ["name", "reviewer_name", "full_name"],
  declared: ["declared_conflicts", "conflicts", "declared", "conflict_ids"],
  pairReviewer: ["reviewer_id", "reviewer", "reviewer_orcid", "orcid"],
  pairPaper: ["paper_id", "paper", "submission_id", "submission"],
  bid: ["bid", "bid_level", "preference"],
  assigned: ["assigned", "current_assignment", "is_assigned"],
  score: ["score", "review_score", "rating"],
  affinity: ["affinity", "topic_match", "similarity", "tpms"],
};

function rowErrors(list: string[], line: number, msg: string) {
  if (list.length < 12) list.push(`Row ${line}: ${msg}`);
  else if (list.length === 12) list.push("More problems not shown.");
}

export function parsePapers(text: string): Parsed<PaperRow> {
  const { headers, records } = csvRecords(text);
  const out: Parsed<PaperRow> = { rows: [], errors: [], warnings: [] };
  if (!has(headers, H.title) || !has(headers, H.authors)) {
    out.errors.push("papers.csv needs at least the columns title and author_ids.");
    return out;
  }
  if (!records.length) out.errors.push("papers.csv has no rows.");
  if (records.length > LIMITS.papers) out.errors.push(`papers.csv has ${records.length} rows; the limit is ${LIMITS.papers}.`);
  const seen = new Set<string>();
  records.slice(0, LIMITS.papers).forEach((rec, i) => {
    const line = i + 2;
    const ref = (pick(rec, H.paperId) || `row-${line}`).slice(0, 40);
    const title = pick(rec, H.title).replace(/\s+/g, " ").slice(0, 400);
    if (!title) return rowErrors(out.warnings, line, "no title, skipped.");
    if (seen.has(ref)) return rowErrors(out.warnings, line, `paper id ${ref} appears twice; the second row was skipped.`);
    const authors: PersonRef[] = [];
    for (const a of splitList(pick(rec, H.authors))) {
      const r = parsePersonRef(a);
      if (r) authors.push(r);
      else rowErrors(out.warnings, line, `"${a.slice(0, 40)}" is not an ORCID iD or OpenAlex author id.`);
    }
    if (!authors.length) return rowErrors(out.warnings, line, "no usable author ids, skipped.");
    seen.add(ref);
    out.rows.push({ ref, title, abstract: pick(rec, H.abstract).replace(/\s+/g, " ").slice(0, 3000), authors });
  });
  if (!out.rows.length && !out.errors.length) out.errors.push("No paper in papers.csv could be used.");
  return out;
}

export function parseReviewers(text: string): Parsed<ReviewerRow> {
  const { headers, records } = csvRecords(text);
  const out: Parsed<ReviewerRow> = { rows: [], errors: [], warnings: [] };
  if (!has(headers, H.reviewerId)) {
    out.errors.push("reviewers.csv needs a reviewer_id column (ORCID iD or OpenAlex author id).");
    return out;
  }
  if (!records.length) out.errors.push("reviewers.csv has no rows.");
  if (records.length > LIMITS.reviewers) out.errors.push(`reviewers.csv has ${records.length} rows; the limit is ${LIMITS.reviewers}.`);
  const seen = new Set<string>();
  records.slice(0, LIMITS.reviewers).forEach((rec, i) => {
    const line = i + 2;
    const raw = pick(rec, H.reviewerId);
    const id = parsePersonRef(raw);
    if (!id) return rowErrors(out.warnings, line, `"${raw.slice(0, 40)}" is not an ORCID iD or OpenAlex author id, skipped.`);
    if (seen.has(refKey(id))) return rowErrors(out.warnings, line, `${id.value} appears twice; the second row was skipped.`);
    seen.add(refKey(id));
    const declared: PersonRef[] = [];
    for (const d of splitList(pick(rec, H.declared))) {
      const r = parsePersonRef(d);
      if (r) declared.push(r);
      else rowErrors(out.warnings, line, `declared conflict "${d.slice(0, 40)}" is not an ORCID iD or OpenAlex author id.`);
    }
    out.rows.push({ id, name: pick(rec, H.name).slice(0, 120), declared });
  });
  if (!out.rows.length && !out.errors.length) out.errors.push("No reviewer in reviewers.csv could be used.");
  return out;
}

/** Bid words, including OpenReview's (Very High, High, Neutral, Low, Very Low). */
const BID_LEVELS: Record<string, string> = {
  eager: "eager", high: "eager", "very high": "eager", yes: "eager",
  willing: "willing", medium: "willing", neutral: "willing", "in a pinch": "willing", maybe: "willing",
  low: "low", "very low": "no", "not willing": "no", no: "no", none: "no",
};

export function parsePairs(text: string, paperRefs: Set<string>, reviewerKeys: Set<string>): Parsed<PairRow> {
  const { headers, records } = csvRecords(text);
  const out: Parsed<PairRow> = { rows: [], errors: [], warnings: [] };
  if (!has(headers, H.pairReviewer) || !has(headers, H.pairPaper)) {
    out.errors.push("pairs.csv needs the columns reviewer_id and paper_id.");
    return out;
  }
  if (records.length > 50_000) out.errors.push("pairs.csv has more than 50,000 rows.");
  records.slice(0, 50_000).forEach((rec, i) => {
    const line = i + 2;
    const reviewer = parsePersonRef(pick(rec, H.pairReviewer));
    const paper = pick(rec, H.pairPaper);
    if (!reviewer) return rowErrors(out.warnings, line, "reviewer_id is not an ORCID iD or OpenAlex author id, skipped.");
    if (!reviewerKeys.has(refKey(reviewer))) return rowErrors(out.warnings, line, `${reviewer.value} is not in reviewers.csv, skipped.`);
    if (!paperRefs.has(paper)) return rowErrors(out.warnings, line, `paper ${paper.slice(0, 40)} is not in papers.csv, skipped.`);
    const bidRaw = pick(rec, H.bid).toLowerCase();
    const bid = bidRaw ? BID_LEVELS[bidRaw] ?? null : null;
    if (bidRaw && !bid) rowErrors(out.warnings, line, `bid "${bidRaw.slice(0, 20)}" not understood; use eager, willing, low or no.`);
    const assigned = /^(1|y|yes|true|x|assigned)$/i.test(pick(rec, H.assigned));
    const scoreRaw = pick(rec, H.score);
    const score = scoreRaw === "" ? null : Number(scoreRaw);
    if (score !== null && !Number.isFinite(score)) return rowErrors(out.warnings, line, "score is not a number, skipped.");
    const affRaw = pick(rec, H.affinity);
    const affinity = affRaw === "" ? null : Number(affRaw);
    if (affinity !== null && !Number.isFinite(affinity)) return rowErrors(out.warnings, line, "affinity is not a number, skipped.");
    out.rows.push({ reviewer, paper, bid: bid === "no" ? null : bid, assigned: assigned || score !== null, score, affinity });
  });
  return out;
}

export const TEMPLATES = {
  papers:
    "paper_id,title,abstract,author_ids\n" +
    'P1,"Your paper title","The abstract, used only in your browser for topic matching.","0000-0002-1825-0097;A5023888391"\n',
  reviewers:
    "reviewer_id,name,declared_conflicts\n" +
    "0000-0001-5109-3700,Reviewer One,0000-0002-1825-0097\n" +
    "A5012345678,Reviewer Two,\n",
  pairs:
    "reviewer_id,paper_id,bid,assigned,score,affinity\n" +
    "0000-0001-5109-3700,P1,eager,yes,8,0.82\n",
};
