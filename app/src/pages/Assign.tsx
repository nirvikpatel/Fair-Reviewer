import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, Download, ExternalLink, Search, UserCheck, UserPlus, XCircle } from "lucide-react";
import { useReady } from "../state/data";
import { go, href } from "../lib/router";
import { download, toCsv } from "../lib/download";
import { Badge, Callout, Card, CardTitle, cx, Meter, PageHeader, RuleBadge, SyntheticBadge } from "../components/ui";
import { PolicyPanel } from "../components/PolicyPanel";
import { LiveReviewer } from "../components/LiveReviewer";
import { isBlocked, pairKey, topicOnly } from "../graph/analysis";
import { RULES } from "../graph/model";
import { recordDecision } from "../ledger/ledger";

function Summary() {
  const { analysis } = useReady();
  const b = analysis.baselineStats;
  const f = analysis.fairStats;
  const items = [
    { label: "Conflicted slots", before: b.hardConflicts, after: f.hardConflicts },
    { label: "Hidden-tie slots", before: b.softConflicts, after: f.softConflicts },
    { label: "Ring members on ring papers", before: b.ringInternal, after: f.ringInternal },
    { label: "Avg. topic match", before: b.avgAffinity.toFixed(3), after: f.avgAffinity.toFixed(3) },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="card px-4 py-3">
          <div className="label">{i.label}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-semibold tabular-nums text-hard-300 line-through decoration-1 opacity-80">{i.before}</span>
            <ArrowRight size={14} className="text-slate-500" />
            <span className="text-2xl font-semibold tabular-nums text-fair-300">{i.after}</span>
          </div>
          <div className="text-[11.5px] text-slate-500">round one → Fair Reviewer</div>
        </div>
      ))}
    </div>
  );
}

function PaperDetail({ id }: { id: string }) {
  const { base, analysis, policy } = useReady();
  const s = base.submissionById.get(id);
  const fair = analysis.fair.find((a) => a.submission === id);
  const [saved, setSaved] = useState(false);
  if (!s || !fair) return <Callout tone="soft">Unknown submission {id}.</Callout>;

  const naive = topicOnly(base, id, 3);
  const excluded = base.reviewers
    .map((r) => ({ id: r, affinity: base.affinity.get(pairKey(r, id)) ?? 0, c: analysis.conflicts.get(pairKey(r, id)) }))
    .filter((x) => x.c && isBlocked(x.c, policy))
    .sort((a, b) => b.affinity - a.affinity)
    .slice(0, 8);
  const roundOne = base.baseline.filter((r) => r.submission === id);
  const name = (p: string) => base.people.get(p)?.name || p;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[13px] text-brand-300">{s.id}</span>
          {s.synthetic ? <SyntheticBadge label="Fictional paper" /> : <Badge tone="fair">Real 2025 paper as stand-in</Badge>}
          {s.sourceWork && (
            <a className="link inline-flex items-center gap-1 text-[12.5px]" href={`https://openalex.org/${s.sourceWork}`} target="_blank" rel="noreferrer">
              OpenAlex <ExternalLink size={11} />
            </a>
          )}
        </div>
        <h2 className="mt-1 text-[18px] font-semibold leading-snug text-white">{s.title}</h2>
        <p className="mt-1 text-[13px] text-slate-400">by {s.authors.map(name).join(", ")}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {s.topics.map((t) => (
            <Badge key={t} tone="slate">{t}</Badge>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-hard-400/20 bg-hard-500/[0.04] p-4">
          <div className="label mb-3 text-hard-300">Topic matching alone would pick</div>
          <ul className="space-y-3">
            {naive.map((n) => {
              const c = analysis.conflicts.get(pairKey(n.id, id));
              return (
                <li key={n.id}>
                  <div className="flex items-center justify-between gap-2 text-[13.5px]">
                    <span className="font-medium text-white">{name(n.id)}</span>
                    <span className="tabular-nums text-slate-400">{n.affinity.toFixed(3)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {c ? (
                      <>
                        {c.rules.map((r) => <RuleBadge key={r} rule={r} />)}
                        <a className="link text-[12px]" href={href("conflicts", c.key)}>evidence</a>
                      </>
                    ) : (
                      <Badge tone="fair">No conflict</Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="rounded-xl border border-fair-400/25 bg-fair-500/[0.05] p-4">
          <div className="label mb-3 text-fair-300">Fair Reviewer assigns</div>
          <ul className="space-y-3">
            {fair.reviewers.map((r) => {
              const overlap = base.topicOverlap.get(pairKey(r.id, id));
              return (
                <li key={r.id}>
                  <div className="flex items-center justify-between gap-2 text-[13.5px]">
                    <span className="flex items-center gap-1.5 font-medium text-white">
                      <CheckCircle2 size={14} className="text-fair-400" /> {name(r.id)}
                    </span>
                    <span className="tabular-nums text-slate-400">{r.affinity.toFixed(3)}</span>
                  </div>
                  <Meter value={(r.affinity - 0.5) / 0.45} tone="fair" />
                  <div className="mt-1 flex flex-wrap gap-1 text-[11.5px] text-slate-400">
                    {r.bid && <Badge tone="brand">bid: {r.bid}</Badge>}
                    {r.overload && <Badge tone="soft">over usual load</Badge>}
                    {overlap?.topics.slice(0, 2).map((t) => <Badge key={t} tone="slate">{t}</Badge>)}
                  </div>
                </li>
              );
            })}
            {fair.missing > 0 && (
              <li className="flex items-center gap-2 text-[13px] text-soft-300">
                <AlertTriangle size={14} /> {fair.missing} slot{fair.missing > 1 ? "s" : ""} unfilled: every remaining expert has a conflict. Add a reviewer.
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="label mb-2">High-matching reviewers kept off this paper</div>
          {excluded.length ? (
            <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07]">
              {excluded.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]">
                  <a className="min-w-0 hover:text-white" href={href("conflicts", pairKey(x.id, id))}>
                    <div className="truncate text-slate-200">{name(x.id)}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1">{x.c!.rules.map((r) => <RuleBadge key={r} rule={r} />)}</div>
                  </a>
                  <span className="shrink-0 tabular-nums text-slate-500">{x.affinity.toFixed(3)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-slate-400">Nobody: no strong match had a conflict.</p>
          )}
        </div>
        <div>
          <div className="label mb-2">Round one reviews (topic matching)</div>
          <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07]">
            {roundOne.map((r) => {
              const c = analysis.conflicts.get(pairKey(r.reviewer, id));
              return (
                <li key={r.reviewer} className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]">
                  <div className="min-w-0">
                    <div className="truncate text-slate-200">{name(r.reviewer)}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {c ? c.rules.map((x) => <RuleBadge key={x} rule={x} />) : <Badge tone="fair">clean</Badge>}
                    </div>
                  </div>
                  <span className={cx("shrink-0 text-lg font-semibold tabular-nums", r.score >= 8 ? "text-ring-300" : "text-slate-300")}>{r.score}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn-fair"
          onClick={async () => {
            await recordDecision("approve-assignment", `Approved ${fair.reviewers.map((r) => name(r.id)).join(", ")} for ${id}`, [id, ...fair.reviewers.map((r) => r.id)]);
            setSaved(true);
          }}
        >
          <UserCheck size={15} /> Approve this assignment
        </button>
        {saved && <span className="text-[13px] text-fair-300">Saved to the audit log.</span>}
      </div>
    </div>
  );
}

export default function Assign({ arg }: { arg: string | null }) {
  const { base, analysis } = useReady();
  const [text, setText] = useState("");
  const [live, setLive] = useState(false);
  const selected = arg || base.submissions[0]?.id;

  const list = useMemo(() => {
    const needle = text.toLowerCase();
    return base.submissions.filter((s) => !needle || `${s.id} ${s.title}`.toLowerCase().includes(needle));
  }, [base, text]);

  const exportCsv = () => {
    const rows: (string | number)[][] = [["submission_id", "title", "reviewer_openalex_id", "reviewer_name", "affinity", "bid"]];
    for (const a of analysis.fair) {
      const s = base.submissionById.get(a.submission)!;
      for (const r of a.reviewers) rows.push([a.submission, s.title, r.id, base.people.get(r.id)?.name || r.id, r.affinity.toFixed(4), r.bid || ""]);
    }
    download("fair-assignment.csv", toCsv(rows), "text/csv");
  };
  const exportConflicts = () => {
    const rows: (string | number)[][] = [["submission_id", "reviewer_openalex_id", "reviewer_name", "rules", "severity", "declared"]];
    for (const c of analysis.conflicts.values()) {
      rows.push([c.submission, c.reviewer, base.people.get(c.reviewer)?.name || c.reviewer, c.rules.map((r) => RULES[r].short).join("; "), c.severity, c.declared ? "yes" : "no"]);
    }
    download("conflicts.csv", toCsv(rows), "text/csv");
  };

  return (
    <div className="fade-up space-y-6">
      <PageHeader
        eyebrow="Assignment"
        title="Fair reviewer assignment"
        actions={
          <>
            <button className="btn-ghost" onClick={() => setLive(true)}>
              <UserPlus size={15} /> Add a real researcher
            </button>
            <button className="btn-ghost" onClick={exportCsv}>
              <Download size={15} /> Assignment CSV
            </button>
            <button className="btn-ghost" onClick={exportConflicts}>
              <Download size={15} /> Conflicts CSV
            </button>
          </>
        }
      >
        The best-matching reviewers by meaning (vector search over each reviewer's publications), with every conflict and the ring kept off the
        paper. Three reviewers per paper, at most four papers per reviewer.
      </PageHeader>
      <Summary />
      <div className="grid gap-6 xl:grid-cols-[300px_1fr_300px]">
        <Card className="max-h-[760px] overflow-hidden p-0">
          <div className="border-b border-white/[0.06] p-3">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input className="input pl-8" placeholder="Filter papers" value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          </div>
          <ul className="max-h-[700px] overflow-y-auto p-2">
            {list.map((s) => {
              const a = analysis.fair.find((x) => x.submission === s.id)!;
              const r1Bad = base.baseline.filter((r) => r.submission === s.id && analysis.conflicts.has(pairKey(r.reviewer, s.id))).length;
              return (
                <li key={s.id}>
                  <button
                    onClick={() => go("assign", s.id)}
                    className={cx("w-full rounded-xl px-3 py-2.5 text-left transition-colors", selected === s.id ? "bg-brand-500/15 ring-1 ring-inset ring-brand-400/25" : "hover:bg-white/[0.04]")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12px] text-brand-300">{s.id}</span>
                      <span className="flex gap-1">
                        {s.synthetic && <SyntheticBadge label="Fictional" />}
                        {r1Bad > 0 && <Badge tone="hard">{r1Bad} fixed</Badge>}
                        {a.missing > 0 && <Badge tone="soft"><XCircle size={10} /> short</Badge>}
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[13px] text-slate-200">{s.title}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="min-w-0">{selected && <PaperDetail id={selected} />}</Card>
        <div className="space-y-6">
          <PolicyPanel />
          <Card>
            <CardTitle>Why fairness costs little</CardTitle>
            <p className="text-[13px] leading-relaxed text-slate-400">
              The average topic match only moves from {analysis.baselineStats.avgAffinity.toFixed(3)} to {analysis.fairStats.avgAffinity.toFixed(3)}: for almost
              every paper there is another expert without a conflict. The graph finds them because it knows who is connected to whom, not just who
              writes about what.
            </p>
          </Card>
        </div>
      </div>
      {live && <LiveReviewer onClose={() => setLive(false)} />}
    </div>
  );
}
