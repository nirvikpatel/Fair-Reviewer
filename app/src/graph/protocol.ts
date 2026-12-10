/** Which graph a request is for: the demo conference or the visitor's own committee. */
export type DbName = "demo" | "own";

export interface OwnSummary {
  builtAt: string;
  papers: number;
  reviewers: number;
  people: number;
  /** Ids from the visitor's files that OpenAlex did not know. */
  unresolved: { id: string; role: "reviewer" | "author" }[];
  openalexCalls: number;
  hasPairs: boolean;
  hasBids: boolean;
  hasScores: boolean;
  hasAssignment: boolean;
  hasDeclared: boolean;
  hasAffinity: boolean;
  scoreMax: number;
  /** Set when the sample was loaded from a copy built earlier, instead of live from OpenAlex. */
  note?: string;
}

export interface GraphMeta {
  conference: { id: string; name: string; year: number; fictional: boolean };
  generatedAt: string;
  source: string;
  topic: { id: string; name: string };
  worksWindow: [number, number];
  maxAuthorsPerWork: number;
  seed: number;
  /** idf is set for graphs built in the browser, so live additions use the same weights. */
  embedding: { model: string; dim: number; idf?: Record<string, number> };
  reviewersPerPaper: number;
  reviewerLoad: number;
  synthetic: string[];
  /** Missing in the demo file, which predates own committees. */
  mode?: DbName;
  own?: OwnSummary;
}

export interface GraphFile {
  meta: GraphMeta;
  nodes: Record<string, Record<string, unknown>[]>;
  rels: Record<string, unknown[][]>;
  vectors: { Reviewer: Record<string, number[]>; Submission: Record<string, number[]> };
}

export interface LoadInfo {
  meta: GraphMeta;
  nodes: number;
  relationships: number;
  engineVersion: string;
  loadMs: number;
  engineMs: number;
}

export interface QueryResult<T = Record<string, unknown>> {
  columns: string[];
  rows: T[];
  stats: Record<string, number>;
  elapsedMs: number;
}

export type DbRequest =
  | { id: number; op: "load"; db: DbName; url: string }
  | { id: number; op: "loadData"; db: DbName; graph: GraphFile }
  | { id: number; op: "query"; db: DbName; cypher: string; params?: unknown }
  | { id: number; op: "batch"; db: DbName; statements: { cypher: string; params?: unknown }[] }
  | { id: number; op: "drop"; db: DbName };

export type DbResponse =
  | { type: "progress"; id: number; step: string; pct: number }
  | { type: "result"; id: number; ok: true; result: unknown }
  | { type: "result"; id: number; ok: false; error: string };
