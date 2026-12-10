/** Promise wrapper around the Relate worker. */
import type { DbRequest, DbResponse, LoadInfo, QueryResult } from "./protocol";

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; onProgress?: (step: string, pct: number) => void };

class GraphClient {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  /** Every query the app runs, newest first, for the "Cypher behind this page" view. */
  readonly log: { cypher: string; params?: unknown; ms: number; rows: number; at: number }[] = [];

  constructor() {
    this.worker = new Worker(new URL("./db.worker.ts", import.meta.url), { type: "module", name: "relate" });
    this.worker.onmessage = (ev: MessageEvent<DbResponse>) => {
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
    this.worker.onerror = (ev) => {
      for (const p of this.pending.values()) p.reject(new Error(ev.message || "The graph engine failed to start."));
      this.pending.clear();
    };
  }

  private send<T>(req: DistributiveOmit<DbRequest, "id">, onProgress?: Pending["onProgress"]): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onProgress });
      this.worker.postMessage({ ...req, id } as DbRequest);
    });
  }

  load(url: string, onProgress: (step: string, pct: number) => void): Promise<LoadInfo> {
    return this.send<LoadInfo>({ op: "load", url }, onProgress);
  }

  async query<T = Record<string, unknown>>(cypher: string, params?: unknown): Promise<QueryResult<T>> {
    const t0 = performance.now();
    const res = await this.send<QueryResult<T>>({ op: "query", cypher, params });
    this.log.unshift({ cypher, params, ms: Math.round(performance.now() - t0), rows: res.rows.length, at: Date.now() });
    if (this.log.length > 200) this.log.length = 200;
    return res;
  }

  async rows<T = Record<string, unknown>>(cypher: string, params?: unknown): Promise<T[]> {
    return (await this.query<T>(cypher, params)).rows;
  }
}

export const graph = new GraphClient();
