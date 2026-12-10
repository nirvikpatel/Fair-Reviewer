import { useMemo, useState } from "react";
import { Grid3x3, Search, ShieldAlert } from "lucide-react";
import { useReady } from "../state/data";
import { go } from "../lib/router";
import { Badge, Card, CardTitle, cx, Empty, PageHeader, RuleBadge, SyntheticBadge } from "../components/ui";
import { Drawer } from "../components/Drawer";
import { ConflictTitle, EvidencePanel } from "../components/EvidencePanel";
import { PolicyPanel } from "../components/PolicyPanel";
import { pairKey } from "../graph/analysis";
import { RULES, type Conflict, type Rule } from "../graph/model";

const FILTERS: (Rule | "ALL")[] = ["ALL", "COAUTHOR", "INSTITUTION", "SHARED_COAUTHORS", "DECLARED", "AUTHOR", "RING"];

function ConflictMap({ onPick }: { onPick: (c: Conflict) => void }) {
  const { base, analysis } = useReady();
  const [hover, setHover] = useState<Conflict | null>(null);
  const cell = 11;
  return (
    <Card>
      <CardTitle icon={<Grid3x3 size={16} />}>Conflict map</CardTitle>
      <p className="-mt-2 mb-3 text-[13px] text-slate-400">
        One row per reviewer, one column per submission. Red blocks the assignment, amber is a hidden tie, pink is the ring. Click a cell for its evidence.
      </p>
      <div className="overflow-x-auto">
        <svg width={base.submissions.length * cell + 4} height={base.reviewers.length * cell + 4} className="block">
          {base.reviewers.map((r, i) =>
            base.submissions.map((s, j) => {
              const c = analysis.conflicts.get(pairKey(r, s.id));
              const fill = !c ? "rgba(255,255,255,0.035)" : c.rules.includes("RING") ? "#e879f9" : c.severity === "hard" ? "#fb7185" : "#fbbf24";
              return (
                <rect
                  key={`${r}-${s.id}`}
                  x={j * cell + 2}
                  y={i * cell + 2}
                  width={cell - 2}
                  height={cell - 2}
                  rx={2}
                  fill={fill}
                  opacity={c ? 0.9 : 1}
                  className={c ? "cursor-pointer hover:opacity-100" : undefined}
                  onMouseEnter={() => setHover(c || null)}
                  onClick={() => c && onPick(c)}
                />
              );
            }),
          )}
        </svg>
      </div>
      <div className="mt-3 h-5 text-[12.5px] text-slate-400">
        {hover ? (
          <>
            <span className="text-white">{base.people.get(hover.reviewer)?.name}</span> × {hover.submission}:{" "}
            {hover.rules.map((r) => RULES[r].short).join(", ")}
          </>
        ) : (
          `${base.reviewers.length} reviewers × ${base.submissions.length} submissions`
        )}
      </div>
    </Card>
  );
}

export default function Conflicts({ arg }: { arg: string | null }) {
  const { base, analysis, policy } = useReady();
  const [filter, setFilter] = useState<Rule | "ALL">("ALL");
  const [text, setText] = useState("");
  const [onlyUndeclared, setOnlyUndeclared] = useState(false);
  const [limit, setLimit] = useState(60);

  const open = arg ? analysis.conflicts.get(arg) || null : null;
  const close = () => go("conflicts");
  const pick = (c: Conflict) => go("conflicts", c.key);

  const counts = useMemo(() => {
    const out: Record<string, number> = { ALL: analysis.conflicts.size };
    for (const c of analysis.conflicts.values()) for (const r of c.rules) out[r] = (out[r] || 0) + 1;
    return out;
  }, [analysis]);

  const rows = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return [...analysis.conflicts.values()]
      .filter((c) => filter === "ALL" || c.rules.includes(filter))
      .filter((c) => !onlyUndeclared || (!c.declared && !c.rules.includes("AUTHOR")))
      .filter((c) => {
        if (!needle) return true;
        const r = base.people.get(c.reviewer)?.name || "";
        const s = base.submissionById.get(c.submission);
        const authors = s?.authors.map((a) => base.people.get(a)?.name || "").join(" ") || "";
        return `${r} ${c.submission} ${s?.title} ${authors}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => {
        const sev = (x: Conflict) => (x.rules.includes("RING") ? 0 : x.severity === "hard" ? 1 : 2);
        return sev(a) - sev(b) || b.rules.length - a.rules.length || a.submission.localeCompare(b.submission);
      });
  }, [analysis, base, filter, text, onlyUndeclared]);

  return (
    <div className="fade-up">
      <PageHeader eyebrow="Every reviewer × every paper" title="Conflicts of interest, with proof">
        Fair Reviewer checks all {(base.reviewers.length * base.submissions.length).toLocaleString()} reviewer-paper pairs with five rules written as
        Cypher graph patterns. Each flag opens the exact path in the graph and the publications behind it.
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cx(
                    "rounded-full px-3 py-1 text-[12.5px] transition-colors",
                    filter === f ? "bg-brand-500 text-white" : "bg-white/[0.05] text-slate-300 hover:bg-white/[0.09]",
                  )}
                >
                  {f === "ALL" ? "All" : RULES[f].short} <span className="opacity-70">{counts[f] || 0}</span>
                </button>
              ))}
            </div>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input className="input pl-9" placeholder="Search a reviewer, author, paper id or title" value={text} onChange={(e) => setText(e.target.value)} />
              </div>
              <label className="flex shrink-0 items-center gap-2 text-[13px] text-slate-300">
                <input type="checkbox" checked={onlyUndeclared} onChange={(e) => setOnlyUndeclared(e.target.checked)} className="accent-[#818cf8]" />
                Only conflicts nobody declared
              </label>
            </div>
            {rows.length === 0 ? (
              <Empty>No conflicts match these filters.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13.5px]">
                  <thead className="table-head border-b border-white/[0.06]">
                    <tr>
                      <th>Reviewer</th>
                      <th>Paper</th>
                      <th>Why</th>
                      <th className="text-right">Declared</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {rows.slice(0, limit).map((c) => {
                      const r = base.people.get(c.reviewer);
                      const s = base.submissionById.get(c.submission);
                      return (
                        <tr key={c.key} className="table-row cursor-pointer hover:bg-white/[0.03]" onClick={() => pick(c)}>
                          <td>
                            <div className="flex items-center gap-1.5 font-medium text-white">
                              {r?.name || c.reviewer} {r?.synthetic && <SyntheticBadge label="Fictional" />}
                            </div>
                            <div className="text-[12px] text-slate-500">{r?.institution}</div>
                          </td>
                          <td className="max-w-[300px]">
                            <div className="font-mono text-[12px] text-brand-300">{c.submission}</div>
                            <div className="line-clamp-1 text-slate-300">{s?.title}</div>
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {c.rules.map((rule) => (
                                <RuleBadge key={rule} rule={rule} />
                              ))}
                            </div>
                          </td>
                          <td className="text-right">
                            {c.rules.includes("AUTHOR") ? (
                              <span className="text-slate-500">n/a</span>
                            ) : c.declared ? (
                              <Badge tone="fair">Yes</Badge>
                            ) : (
                              <Badge tone="slate">No</Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {rows.length > limit && (
                  <button className="btn-ghost mt-3" onClick={() => setLimit(limit + 100)}>
                    Show more ({rows.length - limit} left)
                  </button>
                )}
              </div>
            )}
          </Card>
          <ConflictMap onPick={pick} />
        </div>
        <div className="space-y-6">
          <PolicyPanel />
          <Card>
            <CardTitle icon={<ShieldAlert size={16} />}>The rules</CardTitle>
            <ul className="space-y-3 text-[13px]">
              {(Object.keys(RULES) as Rule[]).map((r) => (
                <li key={r}>
                  <RuleBadge rule={r} />
                  <p className="mt-1 text-slate-400">{RULES[r].explain}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <Drawer open={Boolean(open)} onClose={close} title={open ? <ConflictTitle c={open} base={base} /> : null}>
        {open && <EvidencePanel c={open} base={base} policy={policy} />}
      </Drawer>
    </div>
  );
}
