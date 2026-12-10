export type Rule = "AUTHOR" | "COAUTHOR" | "INSTITUTION" | "SHARED_COAUTHORS" | "DECLARED" | "RING";

export const RULES: Record<Rule, { label: string; short: string; severity: "hard" | "soft"; color: string; explain: string }> = {
  AUTHOR: {
    label: "Author of the paper",
    short: "Author",
    severity: "hard",
    color: "hard",
    explain: "The reviewer is one of the paper's authors.",
  },
  COAUTHOR: {
    label: "Recent co-author",
    short: "Co-author",
    severity: "hard",
    color: "hard",
    explain: "The reviewer wrote a paper with one of the authors inside the policy window.",
  },
  INSTITUTION: {
    label: "Same institution",
    short: "Institution",
    severity: "hard",
    color: "hard",
    explain: "The reviewer and an author published from the same institution inside the policy window.",
  },
  DECLARED: {
    label: "Declared conflict",
    short: "Declared",
    severity: "hard",
    color: "hard",
    explain: "The reviewer listed this author as a conflict. (In the demo, these lists are simulated.)",
  },
  SHARED_COAUTHORS: {
    label: "Hidden tie: shared co-authors",
    short: "Hidden tie",
    severity: "soft",
    color: "soft",
    explain: "The reviewer has no recent paper with the author, but both recently wrote with the same people. Direct-link checks miss this.",
  },
  RING: {
    label: "Suspected ring member",
    short: "Ring",
    severity: "hard",
    color: "ring",
    explain: "The reviewer and the author are in the same suspected collusion ring.",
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
