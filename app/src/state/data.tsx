import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { graph } from "../graph/client";
import type { LoadInfo } from "../graph/protocol";
import type { Assignment, AssignmentStats, Conflict, Policy, Ring } from "../graph/model";
import { DEFAULT_POLICY } from "../graph/model";
import {
  addRingConflicts, assignFair, computeConflicts, computeRings, loadBase, statsFor, type BaseData,
} from "../graph/analysis";
import { initLedger } from "../ledger/ledger";

export interface Analysis {
  conflicts: Map<string, Conflict>;
  rings: Ring[];
  fair: Assignment[];
  baselineStats: AssignmentStats;
  fairStats: AssignmentStats;
  computedMs: number;
}

interface DataState {
  status: "idle" | "loading" | "ready" | "error";
  /** Start loading the graph (safe to call many times). */
  start: () => void;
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

async function analyze(base: BaseData, policy: Policy): Promise<Analysis> {
  const t0 = performance.now();
  const conflicts = await computeConflicts(policy, base.conferenceYear);
  const rings = await computeRings(base.people);
  addRingConflicts(conflicts, rings, base);
  const perPaper = 3;
  const load = 4;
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

export function DataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<DataState["status"]>("idle");
  const [step, setStep] = useState("Starting");
  const [pct, setPct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<LoadInfo | null>(null);
  const [base, setBase] = useState<BaseData | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [policy, setPolicyState] = useState<Policy>(DEFAULT_POLICY);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const started = useRef(false);

  const start = useCallback(() => {
    if (started.current) return;
    started.current = true;
    setStatus("loading");
    (async () => {
      try {
        const loaded = await graph.load("/data/graphlearn-2027.json", (s, p) => {
          setStep(s);
          setPct(p);
        });
        setInfo(loaded);
        setStep("Finding conflicts and rings with Cypher");
        const b = await loadBase(loaded.meta.conference.year);
        await initLedger();
        const a = await analyze(b, DEFAULT_POLICY);
        setBase(b);
        setAnalysis(a);
        setStatus("ready");
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setStatus("error");
      }
    })();
  }, []);

  const setPolicy = useCallback(
    (p: Policy) => {
      setPolicyState(p);
      if (!base) return;
      setBusy(true);
      analyze(base, p)
        .then((a) => {
          setAnalysis(a);
          setVersion((v) => v + 1);
        })
        .finally(() => setBusy(false));
    },
    [base],
  );

  const refresh = useCallback(async () => {
    if (!info) return;
    setBusy(true);
    try {
      const b = await loadBase(info.meta.conference.year);
      const a = await analyze(b, policy);
      setBase(b);
      setAnalysis(a);
      setVersion((v) => v + 1);
    } finally {
      setBusy(false);
    }
  }, [info, policy]);

  const value = useMemo<DataState>(
    () => ({ status, start, step, pct, error, info, base, analysis, policy, setPolicy, busy, refresh, version }),
    [status, start, step, pct, error, info, base, analysis, policy, setPolicy, busy, refresh, version],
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
