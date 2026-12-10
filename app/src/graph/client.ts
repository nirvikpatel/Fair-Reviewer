/** Promise wrapper around the Relate worker. */
import type { DbName, DbRequest, DbResponse, GraphFile, LoadInfo, QueryResult } from "./protocol";

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; onProgress?: (step: string, pct: number) => void };

/** The query surface the analysis code needs, bound to one graph. */
export interface GraphLike {
  query<T = Record<string, unknown>>(cypher: string, params?: unknown): Promise<QueryResult<T>>;
  rows<T = Record<string, unknown>>(cypher: string, params?: unknown): Promise<T[]>;
}

class GraphClient implements GraphLike {
  private _worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  /** The graph the dashboard is showing. Page-level queries go here. */
  target: DbName = "demo";
  /** Every query the app runs, newest first, for the "Cypher behind this page" view. */
  readonly log: { cypher: string; params?: unknown; ms: number; rows: number; at: number; db: DbName }[] = [];

  /** Created on first use, so pages that never touch the graph never start the engine. */
  private get worker(): Worker {
    if (!this._worker) this._worker = this.spawn();
    return this._worker;
  }

  private spawn(): Worker {
    const worker = new Worker(new URL("./db.worker.ts", import.meta.url), { type: "module", name: "relate" });
    worker.onmessage = (ev: MessageEvent<DbResponse>) => {
      const msg = ev.data;
      const p = this.pending.get(msg.id);
      if (!p) return;
      if (msg.type === "progress") {
        p.onProgress?.(msg.step, msg.pct);
        return;
      }
      this.pending.delete(msg.id);
      if (msg.ok) p.resolve(msg.result);
      else p.reject(new Error(msg.error));
    };
    worker.onerror = (ev) => {
      for (const p of this.pending.values()) p.reject(new Error(ev.message || "The graph engine failed to start."));
      this.pending.clear();
      // A worker file from an older deploy cannot load; start fresh next time.
      worker.terminate();
      if (this._worker === worker) this._worker = null;
    };
    return worker;
  }

  private send<T>(req: DistributiveOmit<DbRequest, "id">, onProgress?: Pending["onProgress"]): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onProgress });
      this.worker.postMessage({ ...req, id } as DbRequest);
    });
  }

  load(db: DbName, url: string, onProgress: (step: string, pct: number) => void): Promise<LoadInfo> {
    return this.send<LoadInfo>({ op: "load", db, url }, onProgress);
  }

  loadData(db: DbName, graph: GraphFile, onProgress: (step: string, pct: number) => void): Promise<LoadInfo> {
    return this.send<LoadInfo>({ op: "loadData", db, graph }, onProgress);
  }

  drop(db: DbName): Promise<void> {
    return this.send<void>({ op: "drop", db });
  }

  async queryOn<T = Record<string, unknown>>(db: DbName, cypher: string, params?: unknown): Promise<QueryResult<T>> {
    const t0 = performance.now();
    const res = await this.send<QueryResult<T>>({ op: "query", db, cypher, params });
    this.log.unshift({ cypher, params, ms: Math.round(performance.now() - t0), rows: res.rows.length, at: Date.now(), db });
    if (this.log.length > 200) this.log.length = 200;
    return res;
  }

  query<T = Record<string, unknown>>(cypher: string, params?: unknown): Promise<QueryResult<T>> {
    return this.queryOn<T>(this.target, cypher, params);
  }

  async rows<T = Record<string, unknown>>(cypher: string, params?: unknown): Promise<T[]> {
    return (await this.query<T>(cypher, params)).rows;
  }

  /** A client bound to one graph, whatever the dashboard is showing meanwhile. */
  on(db: DbName): GraphLike {
    return {
      query: <T,>(cypher: string, params?: unknown) => this.queryOn<T>(db, cypher, params),
      rows: async <T,>(cypher: string, params?: unknown) => (await this.queryOn<T>(db, cypher, params)).rows,
    };
  }
}

export const graph = new GraphClient();
