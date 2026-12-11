import { useEffect, useRef, useState } from "react";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useData } from "../state/data";
import { DEFAULT_POLICY, type Policy } from "../graph/model";
import { Button, cx } from "./ui";

function Field({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="flex items-center justify-between text-[13px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{value} {unit}</span>
      </div>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1.5 w-full accent-neutral-900" />
    </label>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!value)} className="flex w-full items-center justify-between gap-3 text-left text-[13px]" aria-pressed={value}>
      <span>{label}</span>
      <span className={cx("flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors", value ? "bg-foreground" : "bg-muted")}>
        <span className={cx("h-4 w-4 rounded-full bg-background shadow-xs transition-transform", value && "translate-x-4")} />
      </span>
    </button>
  );
}

/** "Policy" button that opens the conflict-policy settings. Every change re-runs the Cypher rules. */
export function PolicyButton() {
  const { policy, setPolicy, analysis, busy } = useData();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const set = (p: Partial<Policy>) => setPolicy({ ...policy, ...p });
  const changed = JSON.stringify(policy) !== JSON.stringify(DEFAULT_POLICY);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <Button onClick={() => setOpen(!open)} aria-expanded={open}>
        <SlidersHorizontal size={15} /> Policy {changed && <span className="h-1.5 w-1.5 rounded-full bg-foreground" />}
      </Button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 rounded-xl border bg-background p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Conflict policy</div>
            <button className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setPolicy(DEFAULT_POLICY)}>
              <RotateCcw size={12} /> Reset
            </button>
          </div>
          <div className="mt-4 space-y-4">
            <Field label="Co-authored within" value={policy.coauthorYears} min={1} max={8} unit="years" onChange={(v) => set({ coauthorYears: v })} />
            <Field label="Same institution within" value={policy.institutionYears} min={1} max={6} unit="years" onChange={(v) => set({ institutionYears: v })} />
            <Field label="Hidden link: shared co-authors" value={policy.minShared} min={1} max={6} unit="or more" onChange={(v) => set({ minShared: v })} />
            <Field label="Hidden link: within" value={policy.sharedYears} min={1} max={8} unit="years" onChange={(v) => set({ sharedYears: v })} />
            <div className="space-y-3 border-t pt-4">
              <Toggle label="Keep hidden links off the paper" value={policy.excludeHidden} onChange={(v) => set({ excludeHidden: v })} />
              <Toggle label="Keep ring members off each other's papers" value={policy.excludeRing} onChange={(v) => set({ excludeRing: v })} />
            </div>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            {busy ? "Re-running the rules…" : `Changes re-run every Cypher rule in your browser (last run ${analysis?.computedMs ?? 0} ms).`}
          </p>
        </div>
      )}
    </div>
  );
}
