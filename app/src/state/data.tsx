import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { graph, type GraphLike } from "../graph/client";
import type { DbName, GraphFile, GraphMeta, LoadInfo } from "../graph/protocol";
import type { Assignment, AssignmentStats, Conflict, Policy, Ring } from "../graph/model";
import { DEFAULT_POLICY } from "../graph/model";
import {
  addRingConflicts, assignFair, computeConflicts, computeRings, loadBase, statsFor, type BaseData,
} from "../graph/analysis";
import { clearLedger, initLedger } from "../ledger/ledger";
import { clearCommittee, loadCommittee, saveCommittee } from "../own/store";

export type Mode = DbName;

export interface Analysis {
  conflicts: Map<string, Conflict>;
  rings: Ring[];
  fair: Assignment[];
  baselineStats: AssignmentStats;
  fairStats: AssignmentStats;
  computedMs: number;
}

/** One graph's state. "empty" means the visitor has not built their own committee yet. */
export interface Slot {
  status: "idle" | "loading" | "ready" | "error" | "empty";
  step: string;
  pct: number;
  error: string | null;
  info: LoadInfo | null;
  base: BaseData | null;
  analysis: Analysis | null;
  policy: Policy;
  version: number;
}

interface DataState {
  /** Which graph the dashboard shows. The demo is the default. */
  mode: Mode;
  setMode: (m: Mode) => void;
  /** Start loading the demo graph (safe to call many times). */
  start: () => void;
  /** Bring back a committee saved in this browser, if any (safe to call many times). */
  restoreOwn: () => void;
  /** Load a committee graph built from the visitor's files, then save it in this browser. */
  buildOwn: (file: GraphFile, onProgress: (step: string, pct: number) => void) => Promise<void>;
  /** Remove the visitor's committee from the tab and from this browser. */
  clearOwn: () => Promise<void>;
  /** Both graphs, for the mode switch and the setup page. */
  slots: Record<Mode, Slot>;
  // The fields below describe the active mode's graph.
  status: Slot["status"];
  step: string;
  pct: number;
  error: string | null;
  info: LoadInfo | null;
  base: BaseData | null;
  analysis: Analysis | null;
  policy: Policy;
  setPolicy: (p: Policy) => void;
  busy: boolean;
  /** Re-read the graph (after the live "add a reviewer" step writes to it). */
  refresh: () => Promise<void>;
  version: number;
}

const Ctx = createContext<DataState | null>(null);
const MODE_KEY = "fair-reviewer.mode";

const emptySlot = (status: Slot["status"]): Slot => ({
  status, step: "Starting", pct: 0, error: null, info: null, base: null, analysis: null, policy: DEFAULT_POLICY, version: 0,
});

async function analyze(base: BaseData, policy: Policy, db: GraphLike, meta: GraphMeta): Promise<Analysis> {
  const t0 = performance.now();
  const conflicts = await computeConflicts(policy, base.conferenceYear, db);
  const rings = await computeRings(base.people, db);
  addRingConflicts(conflicts, rings, base);
  const perPaper = Math.max(1, Math.min(10, Number(meta.reviewersPerPaper) || 3));
  const load = Math.max(1, Math.min(50, Number(meta.reviewerLoad) || 4));
  const fair = assignFair(base, conflicts, policy, perPaper, load);
  const fairPairs = fair.flatMap((a) => a.reviewers.map((r) => ({ reviewer: r.id, submission: a.submission })));
  return {
    conflicts,
    rings,
    fair,
    baselineStats: statsFor(base.baseline, base, conflicts, rings),
    fairStats: statsFor(fairPairs, base, conflicts, rings, fair.filter((a) => a.missing > 0).length),
    computedMs: Math.round(performance.now() - t0),
  };
}

function initialMode(): Mode {
  try {
    return sessionStorage.getItem(MODE_KEY) === "own" ? "own" : "demo";
  } catch {
    return "demo";
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>(initialMode);
  const [slots, setSlots] = useState<Record<Mode, Slot>>({ demo: emptySlot("idle"), own: emptySlot("idle") });
  const [busy, setBusy] = useState(false);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const started = useRef(false);
  const restoring = useRef(false);
  /** Bumped by every build or removal, so a slower restore never overwrites newer data. */
  const ownGen = useRef(0);

  graph.target = mode;

  const patch = useCallback((m: Mode, p: Partial<Slot> | ((s: Slot) => Partial<Slot>)) => {
    setSlots((all) => ({ ...all, [m]: { ...all[m], ...(typeof p === "function" ? p(all[m]) : p) } }));
  }, []);

  /** Load a graph into the worker under a name and analyse it with the default policy. */
  const prepare = useCallback(
    async (m: Mode, info: LoadInfo) => {
      patch(m, { step: "Finding conflicts and rings with Cypher" });
      const db = graph.on(m);
      const b = await loadBase(info.meta, db);
      await initLedger(m);
      const policy = slotsRef.current[m].policy;
      const a = await analyze(b, policy, db, info.meta);
      patch(m, (s) => ({ status: "ready", info, base: b, analysis: a, error: null, pct: 100, version: s.version + 1 }));
    },
    [patch],
  );

  const start = useCallback(() => {
    if (started.current) return;
    started.current = true;
    patch("demo", { status: "loading" });
    (async () => {
      try {
        const info = await graph.load("demo", "/data/graphlearn-2027.json", (step, pct) => patch("demo", { step, pct }));
        await prepare("demo", info);
      } catch (err) {
        patch("demo", { status: "error", error: err instanceof Error ? err.message : String(err) });
      }
    })();
  }, [patch, prepare]);

  const restoreOwn = useCallback(() => {
    if (restoring.current || slotsRef.current.own.status === "ready") return;
    restoring.current = true;
    const gen = ownGen.current;
    patch("own", { status: "loading", step: "Looking for a committee saved in this browser", pct: 5 });
    (async () => {
      try {
        const file = await loadCommittee();
        if (gen !== ownGen.current) return;
        if (!file) {
          patch("own", { status: "empty" });
          return;
        }
        const info = await graph.loadData("own", file, (step, pct) => patch("own", { step, pct }));
        if (gen !== ownGen.current) return;
        await prepare("own", info);
      } catch {
        if (gen !== ownGen.current) return;
        // A stored committee that no longer loads is discarded rather than blocking the page.
        await clearCommittee();
        patch("own", { status: "empty" });
      }
    })();
  }, [patch, prepare]);

  const buildOwn = useCallback(
    async (file: GraphFile, onProgress: (step: string, pct: number) => void) => {
      const gen = ++ownGen.current;
      restoring.current = true;
      const info = await graph.loadData("own", file, onProgress);
      if (gen !== ownGen.current) return;
      await prepare("own", info);
      await saveCommittee(file);
    },
    [prepare],
  );

  const clearOwn = useCallback(async () => {
    ownGen.current += 1;
    await graph.drop("own").catch(() => undefined);
    await clearCommittee();
    clearLedger("own");
    patch("own", { ...emptySlot("empty"), version: slotsRef.current.own.version + 1 });
  }, [patch]);

  const setMode = useCallback((m: Mode) => {
    graph.target = m;
    setModeState(m);
    try {
      sessionStorage.setItem(MODE_KEY, m);
    } catch {
      /* private mode */
    }
  }, []);

  // Whatever the mode, make sure its graph is on its way.
  useEffect(() => {
    if (mode === "own") restoreOwn();
  }, [mode, restoreOwn]);

  const active = slots[mode];

  const setPolicy = useCallback(
    (p: Policy) => {
      const m = mode;
      const s = slotsRef.current[m];
      patch(m, { policy: p });
      if (!s.base || !s.info) return;
      setBusy(true);
      analyze(s.base, p, graph.on(m), s.info.meta)
        .then((a) => patch(m, (cur) => ({ analysis: a, version: cur.version + 1 })))
        .finally(() => setBusy(false));
    },
    [mode, patch],
  );

  const refresh = useCallback(async () => {
    const m = mode;
    const s = slotsRef.current[m];
    if (!s.info) return;
    setBusy(true);
    try {
      const db = graph.on(m);
      const b = await loadBase(s.info.meta, db);
      const a = await analyze(b, s.policy, db, s.info.meta);
      patch(m, (cur) => ({ base: b, analysis: a, version: cur.version + 1 }));
    } finally {
      setBusy(false);
    }
  }, [mode, patch]);

  const value = useMemo<DataState>(
    () => ({
      mode, setMode, start, restoreOwn, buildOwn, clearOwn, slots,
      status: active.status, step: active.step, pct: active.pct, error: active.error,
      info: active.info, base: active.base, analysis: active.analysis, policy: active.policy,
      setPolicy, busy, refresh, version: active.version,
    }),
    [mode, setMode, start, restoreOwn, buildOwn, clearOwn, slots, active, setPolicy, busy, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData(): DataState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useData outside DataProvider");
  return v;
}

/** For pages that render only once the graph is ready. */
export function useReady() {
  const d = useData();
  if (!d.base || !d.analysis || !d.info) throw new Error("graph not ready");
  return { ...d, base: d.base, analysis: d.analysis, info: d.info };
}
