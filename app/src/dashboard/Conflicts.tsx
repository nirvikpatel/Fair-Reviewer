import { useMemo, useState } from "react";
import { Check, ChevronRight, Download, Search } from "lucide-react";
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
type Severity = "all" | "hard" | "soft";
const PAGE = 20;

type Sort = "unreported" | "blocking" | "hidden" | "name";
const SORTS: { value: Sort; label: string }[] = [
  { value: "unreported", label: "Not reported first" },
  { value: "blocking", label: "Blocking first" },
  { value: "hidden", label: "Hidden links first" },
  { value: "name", label: "Reviewer name" },
];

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
  const initialRule = query.get("rule") as Filter | null;
  const [filter, setFilter] = useState<Filter>(initialRule && FILTERS.includes(initialRule) ? initialRule : "ALL");
  const [sev, setSev] = useState<Severity>("all");
  const [view, setView] = useState<"list" | "map">("list");
  const [text, setText] = useState(query.get("q") || "");
  const [onlyUndeclared, setOnlyUndeclared] = useState(query.get("filter") === "undeclared");
  const [limit, setLimit] = useState(PAGE);
  // Lead with what the usual check misses: conflicts nobody reported. Without reported lists, blocking first.
  const [sort, setSort] = useState<Sort>(base.counts.declared > 0 ? "unreported" : "blocking");
  const demo = base.mode === "demo";

  const open = arg ? analysis.conflicts.get(arg) || null : null;
  const close = () => go("conflicts", null, onlyUndeclared ? { filter: "undeclared" } : undefined);
  const pick = (c: Conflict) => go("conflicts", c.key);

  const counts = useMemo(() => {
    const out: Record<string, number> = { ALL: analysis.conflicts.size, hard: 0, soft: 0, undeclared: 0 };
    for (const c of analysis.conflicts.values()) {
      for (const r of c.rules) out[r] = (out[r] || 0) + 1;
      out[c.severity] += 1;
      if (c.rules.includes("COAUTHOR") && !c.declared) out.undeclared += 1;
    }
    return out;
  }, [analysis]);

  const rows = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return [...analysis.conflicts.values()]
      .filter((c) => filter === "ALL" || c.rules.includes(filter))
      .filter((c) => sev === "all" || c.severity === sev)
      .filter((c) => !onlyUndeclared || (c.rules.includes("COAUTHOR") && !c.declared))
      .filter((c) => {
        if (!needle) return true;
        const s = base.submissionById.get(c.submission);
        const names = [c.reviewer, ...(s?.authors || [])].map((a) => base.people.get(a)?.name || "").join(" ");
        return `${names} ${c.submission} ${s?.ref || ""} ${s?.title}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => {
        const blocking = (x: Conflict) => (isBlocked(x, policy) ? (x.severity === "hard" ? (x.rules.includes("RING") ? 1 : 0) : 2) : 3);
        const rank = (x: Conflict) => {
          if (sort === "unreported") return x.declared || x.rules.includes("AUTHOR") ? 3 : x.rules.includes("COAUTHOR") ? 0 : x.severity === "hard" ? 1 : 2;
          if (sort === "hidden") return x.severity === "soft" ? 0 : 1 + blocking(x);
          if (sort === "blocking") return blocking(x);
          return 0;
        };
        const name = (x: Conflict) => base.people.get(x.reviewer)?.name || x.reviewer;
        return (
          rank(a) - rank(b) ||
          (sort === "name" ? name(a).localeCompare(name(b)) : 0) ||
          b.rules.length - a.rules.length ||
          a.submission.localeCompare(b.submission)
        );
      });
  }, [analysis, base, policy, filter, sev, text, onlyUndeclared, sort]);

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

      <div className="mb-2 grid gap-3 sm:grid-cols-3">
        {[
          { key: "hard", value: counts.hard, tone: "text-conflict", label: "Direct conflicts", text: "Co-author, same institution, reported or ring. These block an assignment." },
          {
            key: "soft", value: counts.soft, tone: "text-tie", label: "Hidden links only",
            text: `No direct link, but ${policy.minShared}+ shared co-authors. ${policy.excludeHidden ? "Kept off assignments by the current policy." : "A warning to check; not blocked by the current policy."}`,
          },
          {
            key: "undeclared", value: counts.undeclared, tone: "text-conflict", label: "Co-author conflicts nobody reported",
            text: demo ? "Measured against the demo's simulated lists of reported conflicts." : "Recent co-authors missing from the reported conflicts.",
          },
        ].map((card) => {
          const active = card.key === "undeclared" ? onlyUndeclared : sev === card.key;
          return (
            <button
              key={card.key}
              onClick={() => {
                setLimit(PAGE);
                if (card.key === "undeclared") setOnlyUndeclared(!onlyUndeclared);
                else setSev(active ? "all" : (card.key as Severity));
              }}
              aria-pressed={active}
              className={cx(
                "rounded-xl border bg-card p-4 text-left transition-colors hover:border-foreground/40 hover:bg-subtle",
                active && "border-foreground bg-subtle ring-1 ring-foreground",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={cx("text-2xl font-semibold tracking-tight tabular-nums", card.tone)}>{card.value.toLocaleString()}</div>
                <span
                  className={cx(
                    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium",
                    active ? "bg-foreground text-background" : "border text-muted-foreground",
                  )}
                >
                  {active ? <><Check size={12} /> Filtering</> : "Filter"}
                </span>
              </div>
              <div className="mt-0.5 text-sm font-medium">{card.label}</div>
              <div className="mt-1 text-[12.5px] leading-snug text-muted-foreground">{card.text}</div>
            </button>
          );
        })}
      </div>
      <p className="mb-5 text-[13px] text-muted-foreground">
        {counts.ALL.toLocaleString()} pairs have at least one finding. A pair can match several rules, so the counts on the tabs below overlap. Click a card to filter.
      </p>

      <Card>
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <Segmented
            value={filter}
            onChange={(v) => { setFilter(v); setLimit(PAGE); }}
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
                <input type="checkbox" checked={onlyUndeclared} onChange={(e) => { setOnlyUndeclared(e.target.checked); setLimit(PAGE); }} className="accent-neutral-900" />
                Only co-author conflicts nobody reported
              </label>
              <label className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
                Sort
                <select
                  className="h-9 rounded-md border bg-background px-2 text-sm text-foreground outline-none focus:border-ring"
                  value={sort}
                  onChange={(e) => { setSort(e.target.value as Sort); setLimit(PAGE); }}
                >
                  {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            </div>
            {rows.length === 0 ? (
              <div className="px-4 pb-4"><Empty>No conflicts match these filters.</Empty></div>
            ) : (
              // relative: keeps the table's screen-reader-only label inside this scroll area on phones.
              <div className="relative overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="table-head border-y bg-subtle">
                    <tr>
                      <th className="!pl-5">Reviewer</th>
                      <th>Paper</th>
                      <th>Reason</th>
                      <th>Assignment</th>
                      <th className="text-right" title={demo ? "Did the reviewer report this conflict? Simulated in the demo." : "Did the reviewer report this conflict?"}>Reported{demo ? " (simulated)" : ""}</th>
                      <th className="!pr-4"><span className="sr-only">Evidence</span></th>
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
                            <div className="line-clamp-1" title={s?.title}>{s?.title}</div>
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {c.rules.filter((rule) => rule !== "DECLARED" || c.rules.length === 1).map((rule) => <RuleBadge key={rule} rule={rule} />)}
                            </div>
                          </td>
                          <td className="whitespace-nowrap text-[13px]">
                            {isBlocked(c, policy) ? (
                              <span className={c.severity === "hard" ? "text-conflict" : "text-tie"}>{c.severity === "hard" ? "Blocked" : "Kept off (policy)"}</span>
                            ) : (
                              <span className="text-muted-foreground">Check</span>
                            )}
                          </td>
                          <td className={cx("whitespace-nowrap text-right text-[13px]", c.declared ? "" : "text-muted-foreground")}>
                            {c.rules.includes("AUTHOR") ? "–" : c.declared ? "Reported" : "Not reported"}
                          </td>
                          <td className="!pr-4 text-right">
                            <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[13px] text-muted-foreground">
                              Evidence <ChevronRight size={14} />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="flex items-center justify-between border-t px-5 py-3 text-[13px] text-muted-foreground">
                  <span>{Math.min(limit, rows.length)} of {rows.length}</span>
                  {rows.length > limit && (
                    <span className="flex gap-2">
                      <Button size="sm" onClick={() => setLimit(limit + 40)}>Show 40 more</Button>
                      <Button size="sm" variant="ghost" onClick={() => setLimit(rows.length)}>Show all</Button>
                    </span>
                  )}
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
