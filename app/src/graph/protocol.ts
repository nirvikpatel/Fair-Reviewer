export interface GraphMeta {
  conference: { id: string; name: string; year: number; fictional: boolean };
  generatedAt: string;
  source: string;
  topic: { id: string; name: string };
  worksWindow: [number, number];
  maxAuthorsPerWork: number;
  seed: number;
  embedding: { model: string; dim: number };
  reviewersPerPaper: number;
  reviewerLoad: number;
  synthetic: string[];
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
  | { id: number; op: "load"; url: string }
  | { id: number; op: "query"; cypher: string; params?: unknown }
  | { id: number; op: "batch"; statements: { cypher: string; params?: unknown }[] };

export type DbResponse =
  | { type: "progress"; id: number; step: string; pct: number }
  | { type: "result"; id: number; ok: true; result: unknown }
  | { type: "result"; id: number; ok: false; error: string };
