import { AlertTriangle, Check } from "lucide-react";
import { useData } from "../state/data";
import { Logo } from "./Logo";

const STEPS = [
  { at: 0, label: "Start the Relate engine in WebAssembly" },
  { at: 14, label: "Download the publication graph (OpenAlex + synthetic layer)" },
  { at: 22, label: "Load people, papers, institutions and topics" },
  { at: 50, label: "Load co-authorship, affiliations, bids and reviews" },
  { at: 90, label: "Add expertise vectors and the vector index" },
  { at: 95, label: "Derive FAVORED edges, then find conflicts and rings" },
];

export function LoadingScreen() {
  const { step, pct, error, status } = useData();
  return (
    <div className="hero-grid flex h-full items-center justify-center px-6">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex items-center gap-3">
          <Logo size={44} />
          <div>
            <div className="text-xl font-semibold text-white">Fair Reviewer</div>
            <div className="text-sm text-slate-400">Hidden conflicts and collusion rings, found with a graph</div>
          </div>
        </div>
        {status === "error" ? (
          <div className="card card-pad border-hard-400/30">
            <div className="mb-2 flex items-center gap-2 font-semibold text-hard-300">
              <AlertTriangle size={18} /> The graph could not load
            </div>
            <p className="text-sm text-slate-300">{error}</p>
            <p className="mt-3 text-sm text-slate-400">
              Fair Reviewer needs a recent browser with WebAssembly and Web Workers (Chrome, Edge, Firefox or Safari). Try reloading the page.
            </p>
          </div>
        ) : (
          <div className="card card-pad">
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="font-medium text-white">Building the graph in your browser</span>
              <span className="tabular-nums text-slate-400">{Math.round(pct)}%</span>
            </div>
            <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-fair-400 transition-all duration-300" style={{ width: `${pct}%` }} />
            </div>
            <ol className="space-y-2.5">
              {STEPS.map((s, i) => {
                const next = STEPS[i + 1]?.at ?? 101;
                const done = pct >= next;
                const active = pct >= s.at && !done;
                return (
                  <li key={s.label} className="flex items-center gap-2.5 text-[13.5px]">
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${done ? "border-fair-400 bg-fair-500/20 text-fair-300" : active ? "border-brand-400 text-brand-300" : "border-white/15 text-slate-600"}`}>
                      {done ? <Check size={12} /> : <span className={`h-1.5 w-1.5 rounded-full ${active ? "animate-pulse-soft bg-brand-400" : "bg-slate-600"}`} />}
                    </span>
                    <span className={done ? "text-slate-300" : active ? "text-white" : "text-slate-500"}>{s.label}</span>
                  </li>
                );
              })}
            </ol>
            <div className="mt-5 truncate border-t border-white/[0.06] pt-3 font-mono text-[12px] text-slate-500">{step}</div>
          </div>
        )}
        <p className="mt-4 text-center text-[12px] text-slate-500">No server database. Your browser runs every query.</p>
      </div>
    </div>
  );
}
