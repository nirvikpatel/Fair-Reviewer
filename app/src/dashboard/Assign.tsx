import { useMemo, useState } from "react";
import { ArrowRight, Check, Download, ExternalLink, Search, TriangleAlert, UserPlus } from "lucide-react";
import { useReady } from "../state/data";
import { go, href } from "../lib/router";
import { download, toCsv } from "../lib/download";
import { Badge, Button, Card, Disclosure, Meter, PageHeader, RuleBadge, SyntheticBadge, cx } from "../components/ui";
import { PolicyButton } from "../components/PolicyPanel";
import { LiveReviewer } from "../components/LiveReviewer";
import { isBlocked, pairKey, paperLabel, relativeAffinity, topicOnly } from "../graph/analysis";
import { recordDecision } from "../ledger/ledger";
import { expertiseRetained } from "./attention";

function PaperDetail({ id }: { id: string }) {
  const { base, analysis, policy } = useReady();
  const s = base.submissionById.get(id);
  const fair = analysis.fair.find((a) => a.submission === id);
  const [saved, setSaved] = useState(false);
  if (!s || !fair) return <p className="text-sm text-muted-foreground">Unknown submission {id}.</p>;

  const name = (p: string) => base.people.get(p)?.name || p;
  const naive = topicOnly(base, id, 3);
  const excluded = base.reviewers
    .map((r) => ({ id: r, affinity: base.affinity.get(pairKey(r, id)) ?? 0, c: analysis.conflicts.get(pairKey(r, id)) }))
    .filter((x) => x.c && isBlocked(x.c, policy))
    .sort((a, b) => b.affinity - a.affinity)
    .slice(0, 6);
  const roundOne = base.baseline.filter((r) => r.submission === id);
  // Bars are the match itself on its 0 to 1 scale; only scores uploaded on another scale are drawn relative to this committee.
  const [lo, hi] = base.affinityRange;
  const unitScale = lo >= 0 && hi <= 1;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono">{paperLabel(s)}</span>
          {s.synthetic ? (
            <SyntheticBadge label="Fictional paper" />
          ) : base.mode === "demo" ? (
            <span>A real 2025 paper, used here as a pretend submission</span>
          ) : (
            <span>From your papers.csv</span>
          )}
          {s.sourceWork && (
            <a className="inline-flex items-center gap-1 hover:text-foreground" href={`https://openalex.org/${s.sourceWork}`} target="_blank" rel="noreferrer">
              OpenAlex <ExternalLink size={11} />
            </a>
          )}
        </div>
        <h2 className="mt-1.5 text-lg font-semibold leading-snug tracking-tight">{s.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{s.authors.map(name).join(", ")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border p-4">
          <div className="text-sm font-medium">Expertise matching alone</div>
          <p className="text-[13px] text-muted-foreground">The three closest profiles by text</p>
          <ul className="mt-3 space-y-3">
            {naive.map((n) => {
              const c = analysis.conflicts.get(pairKey(n.id, id));
              return (
                <li key={n.id} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{name(n.id)}</span>
                    <span className="tabular-nums text-muted-foreground">{n.affinity.toFixed(3)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {c ? (
                      <>
                        {c.rules.map((r) => <RuleBadge key={r} rule={r} />)}
                        <a className="text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" href={href("conflicts", c.key)}>why</a>
                      </>
                    ) : (
                      <Badge tone="clean">No conflict</Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="rounded-lg border border-foreground/80 p-4">
          <div className="text-sm font-medium">Fair Reviewer assigns</div>
          <p className="text-[13px] text-muted-foreground">
            Best matches with no conflict · bars: expertise match, {unitScale ? "0 to 1" : "lowest to highest in this committee"}
          </p>
          <ul className="mt-3 space-y-3">
            {fair.reviewers.map((r) => {
              const overlap = base.topicOverlap.get(pairKey(r.id, id));
              return (
                <li key={r.id} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-medium"><Check size={14} className="text-clean" /> {name(r.id)}</span>
                    <span className="tabular-nums text-muted-foreground">{r.affinity.toFixed(3)}</span>
                  </div>
                  <div className="mt-1.5" title={unitScale ? `${r.affinity.toFixed(3)} on a 0 to 1 scale` : undefined}><Meter value={unitScale ? r.affinity : relativeAffinity(base, r.affinity)} /></div>
                  <div className="mt-1 text-[12.5px] text-muted-foreground">
                    {[r.bid && `bid: ${r.bid}`, overlap?.topics[0], r.overload && "one paper over the usual load"].filter(Boolean).join(" · ")}
                  </div>
                </li>
              );
            })}
            {fair.missing > 0 && (
              <li className="flex items-start gap-2 text-[13px] text-tie">
                <TriangleAlert size={14} className="mt-0.5 shrink-0" /> {fair.missing} slot{fair.missing > 1 ? "s" : ""} open: every remaining expert has a conflict. Add a reviewer.
              </li>
            )}
          </ul>
        </div>
      </div>

      {excluded.length > 0 && (
        <div>
          <div className="mb-2 text-sm font-medium">Strong matches kept off this paper</div>
          <ul className="divide-y rounded-lg border">
            {excluded.map((x) => (
              <li key={x.id}>
                <a className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-subtle" href={href("conflicts", pairKey(x.id, id))}>
                  <span className="min-w-0">
                    <span className="block truncate">{name(x.id)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="flex gap-1">{x.c!.rules.map((r) => <RuleBadge key={r} rule={r} />)}</span>
                    <span className="w-12 text-right tabular-nums text-muted-foreground">{x.affinity.toFixed(3)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {roundOne.length > 0 && (
        <Disclosure summary={`${base.mode === "own" ? "Your current assignment" : "Reviews from the usual assignment"} (${roundOne.length})`}>
          <ul className="divide-y">
            {roundOne.map((r) => {
              const c = analysis.conflicts.get(pairKey(r.reviewer, id));
              return (
                <li key={r.reviewer} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate">{name(r.reviewer)}</span>
                    <span className="mt-0.5 flex flex-wrap gap-1">{c ? c.rules.map((x) => <RuleBadge key={x} rule={x} />) : <Badge tone="clean">No conflict</Badge>}</span>
                  </span>
                  {r.score !== null && (
                    <span className="shrink-0 text-right">
                      <span className="text-lg font-semibold tabular-nums">{r.score}</span>
                      <span className="text-xs text-muted-foreground"> /10</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </Disclosure>
      )}

      <div className="flex items-center gap-3">
        <Button
          variant="primary"
          onClick={async () => {
            await recordDecision("approve-assignment", `Approved ${fair.reviewers.map((r) => name(r.id)).join(", ")} for ${id}`, [id, ...fair.reviewers.map((r) => r.id)]);
            setSaved(true);
          }}
        >
          Approve this assignment
        </Button>
        {saved && (
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1 text-clean"><Check size={14} /> Saved to the audit log</span>
            <a href={href("audit")} className="inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline">
              View it <ArrowRight size={14} />
            </a>
          </span>
        )}
      </div>
    </div>
  );
}

export default function Assign({ arg }: { arg: string | null }) {
  const { base, analysis, info, policy } = useReady();
  const [text, setText] = useState("");
  const [live, setLive] = useState(false);
  const selected = arg || base.submissions[0]?.id;
  const b = analysis.baselineStats;
  const f = analysis.fairStats;

  const list = useMemo(() => {
    const needle = text.toLowerCase();
    return base.submissions.filter((s) => !needle || `${s.id} ${s.title}`.toLowerCase().includes(needle));
  }, [base, text]);

  const exportCsv = () => {
    const rows: (string | number)[][] = [["paper_id", "submission_id", "title", "reviewer_openalex_id", "reviewer_orcid", "reviewer_name", "topic_match", "bid"]];
    for (const a of analysis.fair) {
      const s = base.submissionById.get(a.submission)!;
      for (const r of a.reviewers) {
        const p = base.people.get(r.id);
        rows.push([s.ref || a.submission, a.submission, s.title, r.id, p?.orcid || "", p?.name || r.id, r.affinity.toFixed(4), r.bid || ""]);
      }
    }
    download("fair-assignment.csv", toCsv(rows), "text/csv");
  };
  const hasBaseline = b.total > 0;
  const kept = expertiseRetained(analysis);
  const slots = base.submissions.length * info.meta.reviewersPerPaper;
  const open = analysis.fair.reduce((n, a) => n + a.missing, 0);
  const filled = slots - open;

  return (
    <div>
      <PageHeader
        title="Assignment"
        description={`${info.meta.reviewersPerPaper} reviewers per paper, at most ${info.meta.reviewerLoad} papers each. Best expertise match first, with every conflict and the ring kept off.`}
        actions={
          <>
            <PolicyButton />
            <Button onClick={() => setLive(true)}><UserPlus size={15} /> Add a researcher</Button>
            <Button onClick={exportCsv}><Download size={15} /> Export</Button>
          </>
        }
      />

      <div className="mb-3 grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
        {(hasBaseline
          ? [
              {
                label: "Conflicted slots", from: b.hardConflicts, to: f.hardConflicts, tone: f.hardConflicts ? "text-conflict" : "text-clean",
                note: f.hardConflicts ? `${f.hardConflicts} still conflicted` : b.hardConflicts ? "every conflicted slot resolved" : "none to resolve",
              },
              analysis.rings.length
                ? { label: "Ring members on each other's papers", from: b.ringInternal, to: f.ringInternal, tone: f.ringInternal ? "text-loop" : "text-clean", note: f.ringInternal ? "the loop still reviews itself" : "the loop is broken" }
                : { label: "Slots with a hidden link", from: b.softConflicts, to: f.softConflicts, tone: f.softConflicts ? "text-tie" : "text-clean", note: policy.excludeHidden ? "kept off by the policy" : "allowed by the policy" },
              { label: "Expertise retained", from: null, to: kept || "–", tone: "text-foreground", note: `average match ${b.avgAffinity.toFixed(3)}, now ${f.avgAffinity.toFixed(3)} (0 to 1)` },
            ]
          : [
              { label: "Slots with a conflict", from: null, to: f.hardConflicts, tone: f.hardConflicts ? "text-conflict" : "text-clean", note: "in the proposed assignment" },
              { label: "Papers short of reviewers", from: null, to: f.papersShort, tone: f.papersShort ? "text-tie" : "text-clean", note: f.papersShort ? "add reviewers to fill them" : "every paper has its reviewers" },
              { label: "Average expertise match", from: null, to: f.avgAffinity.toFixed(3), tone: "text-foreground", note: "0 to 1, where 1 is a perfect match" },
            ]
        ).map((c) => (
          <div key={c.label} className="bg-background px-5 py-4">
            <div className="text-[13px] text-muted-foreground">{c.label}</div>
            <div className="mt-1.5 flex items-center gap-2.5 tabular-nums">
              {c.from !== null && (
                <>
                  <span className="text-2xl font-medium text-muted-foreground" title={base.mode === "own" ? "Your current assignment" : "The usual way"}>{c.from}</span>
                  <ArrowRight size={18} className="text-muted-foreground" aria-label="now" />
                </>
              )}
              <span className={cx("text-4xl font-semibold tracking-tight", c.tone)} title="Fair Reviewer's proposal">{c.to}</span>
            </div>
            <div className="mt-1 text-[13px] text-muted-foreground">{c.note}</div>
          </div>
        ))}
      </div>
      {open > 0 && (
        <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-tie/50 bg-tie-soft px-4 py-3 text-sm" role="status">
          <TriangleAlert size={16} className="mt-0.5 shrink-0 text-tie" />
          <span>
            <span className="font-medium">
              {open} of {slots} reviewer slots are open on {f.papersShort} paper{f.papersShort === 1 ? "" : "s"}.
            </span>{" "}
            <span className="text-muted-foreground">
              Every remaining expert for them has a conflict under the current policy. Add a researcher, or change the policy. Papers marked "short" in the list need one.
            </span>
          </span>
        </div>
      )}
      <p className="mb-6 text-[13px] leading-relaxed text-muted-foreground">
        <span className="font-medium text-foreground">Proposed assignment:</span> {filled} of {slots} reviewer slots filled ({base.submissions.length} papers × {info.meta.reviewersPerPaper}).
        {open > 0 ? "" : " No slot needed a conflicted reviewer."} A slot is left open rather than given to a reviewer with a conflict. Nothing is sent anywhere: approve paper by
        paper (saved to the audit log) or export the CSV.
      </p>

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b p-3">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input className="h-9 w-full rounded-md border bg-background pl-8 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring" placeholder="Find a paper" value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          </div>
          <ul className="max-h-[640px] overflow-y-auto p-1.5">
            {list.map((s) => {
              const fixed = base.baseline.filter((r) => r.submission === s.id && analysis.conflicts.get(pairKey(r.reviewer, s.id))?.severity === "hard").length;
              const short = analysis.fair.find((x) => x.submission === s.id)!.missing > 0;
              return (
                <li key={s.id}>
                  <button
                    onClick={() => go("assign", s.id)}
                    className={cx("w-full rounded-md px-3 py-2.5 text-left transition-colors", selected === s.id ? "bg-accent" : "hover:bg-accent/60")}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-mono text-muted-foreground">{paperLabel(s)}</span>
                      <span className="flex gap-1">
                        {s.synthetic && <SyntheticBadge />}
                        {fixed > 0 && <Badge tone="conflict">{fixed} fixed</Badge>}
                        {short && <Badge tone="tie">short</Badge>}
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[13.5px]">{s.title}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="p-5 md:p-6">{selected && <PaperDetail id={selected} />}</Card>
      </div>
      {live && <LiveReviewer onClose={() => setLive(false)} />}
    </div>
  );
}
