import { useState } from "react";
import { ChevronDown, ChevronRight, Play } from "lucide-react";
import { queryInfo } from "../graph/queries";
import { go } from "../lib/router";

export const CONSOLE_KEY = "fair-reviewer.console";

export function openInConsole(cypher: string, params: Record<string, unknown> = {}) {
  sessionStorage.setItem(CONSOLE_KEY, JSON.stringify({ cypher, params }));
  go("explore");
}

/** Shows the Cypher behind a result, with a button to run it in the console. */
export function CypherBlock({ name, params, cypher: raw, defaultOpen = false }: { name?: string; params?: Record<string, unknown>; cypher?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const info = name ? queryInfo(name) : undefined;
  const cypher = raw || info?.cypher || "";
  if (!cypher) return null;
  const p = params && Object.keys(params).length ? params : undefined;
  return (
    <div className="rounded-xl border border-white/[0.07] bg-ink-950/70">
      <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-slate-300 hover:text-white" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="font-mono text-brand-300">{info ? info.name : "cypher"}</span>
        {info && <span className="truncate text-slate-500">{info.file}</span>}
      </button>
      {open && (
        <div className="border-t border-white/[0.06] px-3 pb-3 pt-2">
          {info?.description && <p className="mb-2 text-[12.5px] text-slate-400">{info.description}</p>}
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-black/40 p-3 font-mono text-[12px] leading-relaxed text-slate-200">{cypher}</pre>
          {p && <pre className="mt-2 overflow-x-auto rounded-lg bg-black/30 p-2 font-mono text-[11.5px] text-slate-400">params: {JSON.stringify(p)}</pre>}
          <button className="btn-ghost mt-2 py-1.5 text-[12.5px]" onClick={() => openInConsole(cypher, p || {})}>
            <Play size={13} /> Run it in the Cypher console
          </button>
        </div>
      )}
    </div>
  );
}
