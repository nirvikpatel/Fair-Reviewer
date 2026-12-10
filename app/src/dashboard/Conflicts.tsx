import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { useReady } from "../state/data";
import { go } from "../lib/router";
import { download, toCsv } from "../lib/download";
import { Button, Card, Empty, PageHeader, RuleBadge, Segmented, SyntheticBadge, cx } from "../components/ui";
import { Drawer } from "../components/Drawer";
import { ConflictTitle, EvidencePanel } from "../components/EvidencePanel";
import { PolicyButton } from "../components/PolicyPanel";
import { isBlocked, pairKey, paperLabel } from "../graph/analysis";
import { RULES, type Conflict, type Rule } from "../graph/model";

type Filter = "ALL" | Rule;
const FILTERS: Filter[] = ["ALL", "COAUTHOR", "INSTITUTION", "SHARED_COAUTHORS", "DECLARED", "RING"];

function ConflictMap({ onPick }: { onPick: (c: Conflict) => void }) {
  const { base, analysis } = useReady();
  const [hover, setHover] = useState<Conflict | null>(null);
  const cell = 12;
  return (
    <div>
      <div className="overflow-x-auto">
        <svg width={base.submissions.length * cell + 2} height={base.reviewers.length * cell + 2} className="block">
          {base.reviewers.map((r, i) =>
            base.submissions.map((s, j) => {
              const c = analysis.conflicts.get(pairKey(r, s.id));
              const fill = !c ? "var(--muted)" : c.rules.includes("RING") ? "var(--loop)" : c.severity === "hard" ? "var(--conflict)" : "var(--tie)";
              return (
                <rect
                  key={`${r}-${s.id}`}
                  x={j * cell + 1}
                  y={i * cell + 1}
                  width={cell - 2}
                  height={cell - 2}
                  rx={2}
                  fill={fill}
                  opacity={c ? 0.85 : 1}
                  className={c ? "cursor-pointer" : undefined}
                  onMouseEnter={() => setHover(c || null)}
                  onClick={() => c && onPick(c)}
                />
              );
            }),
          )}
        </svg>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted-foreground">
        <span className="min-h-5">
          {hover ? (
            <>
              <span className="font-medium text-foreground">{base.people.get(hover.reviewer)?.name}</span> and {paperLabel(base.submissionById.get(hover.submission), hover.submission)}:{" "}
              {hover.rules.map((r) => RULES[r].short).join(", ")}
            </>
          ) : (
            `Rows: ${base.reviewers.length} reviewers. Columns: ${base.submissions.length} papers. Click a colored cell.`
          )}
        </span>
        <span className="flex gap-3">
          {[["Conflict", "var(--conflict)"], ["Hidden link", "var(--tie)"], ["Ring", "var(--loop)"]].map(([l, c]) => (
            <span key={l} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{l}</span>
          ))}
        </span>
      </div>
    </div>
  );
}

export default function Conflicts({ arg, query }: { arg: string | null; query: URLSearchParams }) {
  const { base, analysis, policy } = useReady();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [view, setView] = useState<"list" | "map">("list");
  const [text, setText] = useState("");
  const [onlyUndeclared, setOnlyUndeclared] = useState(query.get("filter") === "undeclared");
  const [limit, setLimit] = useState(50);

  const open = arg ? analysis.conflicts.get(arg) || null : null;
  const close = () => go("conflicts", null, onlyUndeclared ? { filter: "undeclared" } : undefined);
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
      .filter((c) => !onlyUndeclared || (c.rules.includes("COAUTHOR") && !c.declared))
      .filter((c) => {
        if (!needle) return true;
        const s = base.submissionById.get(c.submission);
        const names = [c.reviewer, ...(s?.authors || [])].map((a) => base.people.get(a)?.name || "").join(" ");
        return `${names} ${c.submission} ${s?.ref || ""} ${s?.title}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => {
        const sev = (x: Conflict) => (x.severity === "hard" ? (x.rules.includes("RING") ? 1 : 0) : 2);
        return sev(a) - sev(b) || b.rules.length - a.rules.length || a.submission.localeCompare(b.submission);
      });
  }, [analysis, base, filter, text, onlyUndeclared]);

  const exportCsv = () => {
    const out: (string | number)[][] = [["paper_id", "submission_id", "reviewer_openalex_id", "reviewer_orcid", "reviewer_name", "rules", "blocks_assignment", "declared"]];
    for (const c of analysis.conflicts.values()) {
      const p = base.people.get(c.reviewer);
      out.push([
        base.submissionById.get(c.submission)?.ref || c.submission, c.submission, c.reviewer, p?.orcid || "", p?.name || c.reviewer,
        c.rules.map((r) => RULES[r].short).join("; "), isBlocked(c, policy) ? "yes" : "no", c.declared ? "yes" : "no",
      ]);
    }
    download("conflicts.csv", toCsv(out), "text/csv");
  };

  return (
    <div>
      <PageHeader
        title="Conflicts"
        description={`Every reviewer checked against every paper: ${(base.reviewers.length * base.submissions.length).toLocaleString()} pairs. Open a row to see the path and the publications behind it.`}
        actions={
          <>
            <PolicyButton />
            <Button onClick={exportCsv}>
              <Download size={15} /> Export
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            value={filter}
            onChange={(v) => { setFilter(v); setLimit(50); }}
            options={FILTERS.map((f) => ({
              value: f,
              label: (
                <span>
                  {f === "ALL" ? "All" : RULES[f].short} <span className="text-muted-foreground tabular-nums">{counts[f] || 0}</span>
                </span>
              ),
            }))}
          />
          <Segmented value={view} onChange={setView} options={[{ value: "list", label: "List" }, { value: "map", label: "Map" }]} />
        </div>

        {view === "map" ? (
          <div className="p-5"><ConflictMap onPick={pick} /></div>
        ) : (
          <>
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  className="h-9 w-full rounded-md border bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
                  placeholder="Search a reviewer, author, paper id or title"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
              <label className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" checked={onlyUndeclared} onChange={(e) => setOnlyUndeclared(e.target.checked)} className="accent-neutral-900" />
                Only co-author conflicts nobody reported
              </label>
            </div>
            {rows.length === 0 ? (
              <div className="px-4 pb-4"><Empty>No conflicts match these filters.</Empty></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="table-head border-y bg-subtle">
                    <tr>
                      <th className="!pl-5">Reviewer</th>
                      <th>Paper</th>
                      <th>Reason</th>
                      <th className="!pr-5 text-right">Reported</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.slice(0, limit).map((c) => {
                      const r = base.people.get(c.reviewer);
                      const s = base.submissionById.get(c.submission);
                      return (
                        <tr key={c.key} className="table-row cursor-pointer hover:bg-subtle" onClick={() => pick(c)}>
                          <td className="!pl-5">
                            <div className="flex items-center gap-1.5 font-medium">{r?.name || c.reviewer} {r?.synthetic && <SyntheticBadge />}</div>
                            <div className="text-[13px] text-muted-foreground">{r?.institution}</div>
                          </td>
                          <td className="max-w-[320px]">
                            <div className="font-mono text-xs text-muted-foreground">{paperLabel(s, c.submission)}</div>
                            <div className="line-clamp-1">{s?.title}</div>
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {c.rules.filter((rule) => rule !== "DECLARED" || c.rules.length === 1).map((rule) => <RuleBadge key={rule} rule={rule} />)}
                            </div>
                          </td>
                          <td className={cx("!pr-5 text-right", c.declared ? "" : "text-muted-foreground")}>
                            {c.rules.includes("AUTHOR") ? "–" : c.declared ? "Yes" : "No"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="flex items-center justify-between border-t px-5 py-3 text-[13px] text-muted-foreground">
                  <span>{Math.min(limit, rows.length)} of {rows.length}</span>
                  {rows.length > limit && <Button size="sm" onClick={() => setLimit(limit + 100)}>Show more</Button>}
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <Drawer open={Boolean(open)} onClose={close} title={open ? <ConflictTitle c={open} base={base} /> : null}>
        {open && <EvidencePanel c={open} base={base} policy={policy} />}
      </Drawer>
    </div>
  );
}
