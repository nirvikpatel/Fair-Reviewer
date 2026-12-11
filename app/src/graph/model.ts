export type Rule = "AUTHOR" | "COAUTHOR" | "INSTITUTION" | "SHARED_COAUTHORS" | "DECLARED" | "RING";

export const RULES: Record<Rule, { label: string; short: string; severity: "hard" | "soft"; color: string; explain: string }> = {
  AUTHOR: {
    label: "Author of the paper",
    short: "Author",
    severity: "hard",
    color: "hard",
    explain: "The reviewer wrote this paper, so they cannot judge it.",
  },
  COAUTHOR: {
    label: "Recent co-author (wrote a paper with an author)",
    short: "Co-author",
    severity: "hard",
    color: "hard",
    explain: "The reviewer wrote a paper together with one of the authors in the last few years (5 by default).",
  },
  INSTITUTION: {
    label: "Same university or employer",
    short: "Institution",
    severity: "hard",
    color: "hard",
    explain: "The reviewer and an author worked at the same university or organisation in the last few years (3 by default).",
  },
  DECLARED: {
    label: "Reported by the reviewer",
    short: "Reported",
    severity: "hard",
    color: "hard",
    explain: "The reviewer told the conference about this conflict themselves. (In the demo, these lists are simulated.)",
  },
  SHARED_COAUTHORS: {
    label: "Hidden link: they share co-authors",
    short: "Hidden link",
    severity: "soft",
    color: "soft",
    explain: "The reviewer and the author did not write together recently, but both wrote papers with the same people. Checks that only look at direct links miss this.",
  },
  RING: {
    label: "Suspected ring: reviewers who score each other up",
    short: "Ring",
    severity: "hard",
    color: "ring",
    explain: "The reviewer and the author are in a group that gave each other's papers high scores in a loop. A signal for a human to check, not proof.",
  },
};

export interface Policy {
  coauthorYears: number;
  institutionYears: number;
  sharedYears: number;
  minShared: number;
  excludeHidden: boolean;
  excludeRing: boolean;
}

export const DEFAULT_POLICY: Policy = {
  coauthorYears: 5,
  institutionYears: 3,
  sharedYears: 5,
  minShared: 2,
  excludeHidden: true,
  excludeRing: true,
};

export interface Person {
  id: string;
  name: string;
  institution: string;
  worksCount: number;
  citedBy: number;
  orcid: string;
  synthetic: boolean;
  reviewer: boolean;
  author: boolean;
  external: boolean;
  live?: boolean;
}

export interface Submission {
  id: string;
  title: string;
  abstract: string;
  synthetic: boolean;
  sourceWork: string;
  doi: string;
  /** The chair's own paper id from papers.csv (own committees only). */
  ref?: string;
  authors: string[];
  topics: string[];
}

export interface RuleHit {
  rule: Rule;
  author: string;
  via: string[];
  works: string[];
  institution: string | null;
  lastYear: number | null;
}

export interface Conflict {
  key: string;
  reviewer: string;
  submission: string;
  hits: RuleHit[];
  rules: Rule[];
  severity: "hard" | "soft";
  declared: boolean;
}

export interface Review {
  reviewer: string;
  submission: string;
  /** Null when an own committee lists an assignment without a score. */
  score: number | null;
  confidence: number | null;
}

export interface Ring {
  id: string;
  members: string[];
  cycles: { members: string[]; papers: string[]; scores: number[] }[];
  papers: string[];
  scoreGap: { submission: string; title: string; ringAvg: number; othersAvg: number | null; ringReviews: number; otherReviews: number }[];
  bidFocus: { member: string; name: string; bids: number; bidsOnRing: number; eagerOnRing: number }[];
  hiddenTies: { memberA: string; memberB: string; sharedCoauthors: string[]; directCoauthors: boolean }[];
  synthetic: boolean;
}

export interface AssignedReviewer {
  id: string;
  affinity: number;
  bid: string | null;
  overload: boolean;
}

export interface Assignment {
  submission: string;
  reviewers: AssignedReviewer[];
  missing: number;
}

export interface AssignmentStats {
  total: number;
  hardConflicts: number;
  softConflicts: number;
  ringInternal: number;
  byRule: Partial<Record<Rule, number>>;
  avgAffinity: number;
  papersShort: number;
}
