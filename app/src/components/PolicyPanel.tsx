import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useData } from "../state/data";
import { DEFAULT_POLICY, type Policy } from "../graph/model";
import { Card, CardTitle, cx } from "./ui";

function NumberField({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="text-[12.5px] text-slate-400">{label}</span>
      <div className="mt-1 flex items-center gap-2">
        <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#818cf8]" />
        <span className="w-16 shrink-0 text-right text-[13px] tabular-nums text-white">
          {value} {unit}
        </span>
      </div>
    </label>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!value)} className="flex w-full items-start gap-3 text-left" aria-pressed={value}>
      <span className={cx("mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors", value ? "bg-brand-500" : "bg-white/10")}>
        <span className={cx("h-4 w-4 rounded-full bg-white transition-transform", value && "translate-x-4")} />
      </span>
      <span>
        <span className="block text-[13px] text-white">{label}</span>
        <span className="block text-[12px] text-slate-400">{hint}</span>
      </span>
    </button>
  );
}

export function PolicyPanel() {
  const { policy, setPolicy, analysis, busy } = useData();
  const set = (p: Partial<Policy>) => setPolicy({ ...policy, ...p });
  return (
    <Card>
      <CardTitle
        icon={<SlidersHorizontal size={16} />}
        right={
          <button className="btn-ghost px-2 py-1 text-[12px]" onClick={() => setPolicy(DEFAULT_POLICY)} title="Reset to defaults">
            <RotateCcw size={12} /> Reset
          </button>
        }
      >
        Conflict policy
      </CardTitle>
      <div className="space-y-4">
        <NumberField label="Co-authored within" value={policy.coauthorYears} min={1} max={8} unit="years" onChange={(v) => set({ coauthorYears: v })} />
        <NumberField label="Same institution within" value={policy.institutionYears} min={1} max={6} unit="years" onChange={(v) => set({ institutionYears: v })} />
        <NumberField label="Hidden tie: shared co-authors at least" value={policy.minShared} min={1} max={6} unit="people" onChange={(v) => set({ minShared: v })} />
        <NumberField label="Hidden tie: within" value={policy.sharedYears} min={1} max={8} unit="years" onChange={(v) => set({ sharedYears: v })} />
        <div className="space-y-3 border-t border-white/[0.06] pt-4">
          <Toggle label="Keep hidden ties off the paper" hint="Treat two-hop ties as conflicts when assigning" value={policy.excludeHidden} onChange={(v) => set({ excludeHidden: v })} />
          <Toggle label="Keep ring members off each other's papers" hint="Use the ring alert when assigning" value={policy.excludeRing} onChange={(v) => set({ excludeRing: v })} />
        </div>
      </div>
      <p className="mt-4 text-[12px] text-slate-500">
        {busy ? "Re-running the conflict queries…" : `Every change re-runs the Cypher rules in your browser (last run: ${analysis?.computedMs ?? 0} ms).`}
      </p>
    </Card>
  );
}
