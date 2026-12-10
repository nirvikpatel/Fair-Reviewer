import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, Bot, Database, EyeOff, GitFork, Globe2, Orbit, ShieldAlert, ShieldCheck, Sparkles, Users,
} from "lucide-react";
import { useReady } from "../state/data";
import { href } from "../lib/router";
import { Badge, Callout, Card, CardTitle, cx, Stat, SyntheticBadge } from "../components/ui";
import { PathGraph } from "../components/PathGraph";
import { ringGraph, type EvidenceGraph } from "../graph/evidence";
import { RULES, type AssignmentStats, type Rule } from "../graph/model";

function Compare({ label, before, after, good = "lower", format = (x: number) => String(x) }: {
  label: string; before: number; after: number; good?: "lower" | "higher"; format?: (x: number) => string;
}) {
  const better = good === "lower" ? after < before : after > before || Math.abs(after - before) < 0.02;
  return (
    <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-white/[0.06] py-3 last:border-0">
      <div className="text-[14px] text-slate-300">{label}</div>
      <div className="w-24 text-right text-xl font-semibold tabular-nums text-hard-300">{format(before)}</div>
      <div className={cx("w-24 text-right text-xl font-semibold tabular-nums", better || after === before ? "text-fair-300" : "text-soft-300")}>{format(after)}</div>
    </div>
  );
}

function RuleBreakdown({ stats }: { stats: AssignmentStats }) {
  const order: Rule[] = ["COAUTHOR", "INSTITUTION", "SHARED_COAUTHORS", "RING", "DECLARED", "AUTHOR"];
  const items = order.filter((r) => stats.byRule[r]);
  if (!items.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {items.map((r) => (
        <Badge key={r} tone={RULES[r].color}>
          {stats.byRule[r]} × {RULES[r].short}
        </Badge>
      ))}
    </div>
  );
}

export default function Overview() {
  const { base, analysis, info, policy } = useReady();
  const [ring, setRing] = useState<EvidenceGraph | null>(null);
  const topRing = analysis.rings[0];

  useEffect(() => {
    if (topRing) ringGraph(topRing.members, base.people).then(setRing);
  }, [topRing, base.people]);

  const numbers = useMemo(() => {
    const all = [...analysis.conflicts.values()];
    const hard = all.filter((c) => c.severity === "hard").length;
    const soft = all.filter((c) => c.severity === "soft").length;
    const undeclaredCo = all.filter((c) => c.rules.includes("COAUTHOR") && !c.declared).length;
    const declaredCo = all.filter((c) => c.rules.includes("COAUTHOR") && c.declared).length;
    return { hard, soft, undeclaredCo, declaredCo };
  }, [analysis]);

  const b = analysis.baselineStats;
  const f = analysis.fairStats;
  const gap = topRing?.scoreGap.filter((g) => g.othersAvg !== null) || [];
  const ringAvg = gap.length ? gap.reduce((s, g) => s + g.ringAvg, 0) / gap.length : 0;
  const othersAvg = gap.length ? gap.reduce((s, g) => s + (g.othersAvg || 0), 0) / gap.length : 0;

  return (
    <div className="space-y-6 fade-up">
      <section className="card hero-grid overflow-hidden p-6 md:p-8">
        <div className="max-w-3xl">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone="brand">Relate by Neo4j · runs in your browser</Badge>
            <Badge tone="slate">{info.meta.conference.name} (fictional)</Badge>
          </div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-white md:text-[36px]">
            Catch hidden conflicts and collusion rings <span className="bg-gradient-to-r from-brand-300 to-fair-300 bg-clip-text text-transparent">before the reviews go out.</span>
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-slate-300">
            Fair Reviewer loads {info.nodes.toLocaleString()} nodes and {info.relationships.toLocaleString()} relationships, built from real
            OpenAlex publication records, into a Relate graph inside this tab. It checks every reviewer against every paper by following
            co-authorship, institutions and bids, and it shows the path behind every flag.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <a href={href("ring")} className="btn bg-ring-500 text-white hover:bg-ring-400">
              <Orbit size={16} /> See the ring alert
            </a>
            <a href={href("conflicts")} className="btn-ghost">
              <ShieldAlert size={16} /> Browse conflicts
            </a>
            <a href={href("ask")} className="btn-ghost">
              <Bot size={16} /> Ask the graph
            </a>
          </div>
        </div>
      </section>

      <section aria-label="Two-minute tour" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { n: 1, title: "See the ring", text: "Four reviewers favouring each other in a loop", to: href("ring"), icon: <Orbit size={15} /> },
          { n: 2, title: "Open a conflict", text: "The path and the papers behind a hidden tie", to: href("conflicts"), icon: <ShieldAlert size={15} /> },
          { n: 3, title: "Assign fairly", text: "Topic matching alone vs. the graph-aware pick", to: href("assign"), icon: <ShieldCheck size={15} /> },
          { n: 4, title: "Ask the graph", text: "AI answers where every citation is re-checked", to: href("ask"), icon: <Bot size={15} /> },
          { n: 5, title: "Run the Cypher", text: "Every query behind the app, editable", to: href("explore"), icon: <GitFork size={15} /> },
        ].map((s) => (
          <a key={s.n} href={s.to} className="card group flex gap-3 px-4 py-3 transition-colors hover:border-brand-400/30">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 text-[13px] font-semibold text-brand-300">{s.n}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-[14px] font-medium text-white">
                {s.title} <span className="text-slate-500 transition-transform group-hover:translate-x-0.5">{s.icon}</span>
              </span>
              <span className="block text-[12.5px] leading-snug text-slate-400">{s.text}</span>
            </span>
          </a>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" glow="brand">
          <CardTitle icon={<ShieldCheck size={17} />}>What changes when the assignment can see the graph</CardTitle>
          <p className="-mt-2 mb-3 text-[13.5px] text-slate-400">
            Round one was assigned the usual way: topic matching on paper text, plus each reviewer's declared conflicts. Fair Reviewer
            reassigns the same {base.submissions.length} papers with every conflict rule and the ring check.
          </p>
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 border-b border-white/[0.06] pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span />
            <span className="w-24 text-right">Round one</span>
            <span className="w-24 text-right">Fair Reviewer</span>
          </div>
          <Compare label="Reviewer slots with a conflict" before={b.hardConflicts} after={f.hardConflicts} />
          <Compare label="Slots with a hidden tie (shared co-authors)" before={b.softConflicts} after={f.softConflicts} />
          <Compare label="Ring members reviewing each other" before={b.ringInternal} after={f.ringInternal} />
          <Compare label="Average topic match of assigned reviewers" before={b.avgAffinity} after={f.avgAffinity} good="higher" format={(x) => x.toFixed(3)} />
          <div className="mt-4 text-[13px] text-slate-400">
            Conflicts round one missed, by rule:
            <RuleBreakdown stats={b} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a className="btn-fair" href={href("assign")}>
              Open the fair assignment <ArrowRight size={15} />
            </a>
          </div>
        </Card>

        <Card className="lg:col-span-2" glow="ring">
          <CardTitle icon={<Orbit size={17} />} right={topRing?.synthetic ? <SyntheticBadge label="Planted, fictional" /> : null}>
            Ring alert
          </CardTitle>
          {topRing ? (
            <>
              <p className="-mt-2 mb-3 text-[13.5px] text-slate-300">
                {topRing.members.length} reviewers bid eagerly on each other's papers and scored them{" "}
                <b className="text-ring-300">{ringAvg.toFixed(1)}</b> on average; independent reviewers gave the same papers{" "}
                <b className="text-slate-100">{othersAvg.toFixed(1)}</b>. They never wrote together, so a direct check finds nothing.
              </p>
              {ring && <PathGraph data={ring} layout="circle" height={260} edgeLabels={false} />}
              <a className="btn-ghost mt-3" href={href("ring")}>
                Investigate <ArrowRight size={15} />
              </a>
            </>
          ) : (
            <p className="text-sm text-slate-400">No cycles of favourable reviews found.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Reviewer-paper conflicts" value={numbers.hard.toLocaleString()} tone="hard" icon={<ShieldAlert size={16} />}
          hint={`out of ${(base.reviewers.length * base.submissions.length).toLocaleString()} possible pairs`} />
        <Stat label="Hidden ties" value={numbers.soft.toLocaleString()} tone="soft" icon={<EyeOff size={16} />}
          hint={`no recent paper together, but ${policy.minShared}+ shared co-authors`} />
        <Stat label="Co-author conflicts not declared" value={numbers.undeclaredCo} tone="hard" icon={<Users size={16} />}
          hint={`${numbers.declaredCo} were declared (simulated lists)`} />
        <Stat label="Real publications in the graph" value={base.counts.works.toLocaleString()} tone="fair" icon={<Globe2 size={16} />}
          hint={`${base.counts.people.toLocaleString()} researchers · ${base.counts.coauthorLinks.toLocaleString()} co-author links`} />
      </div>

      <Card>
        <CardTitle icon={<Sparkles size={17} />}>How it works</CardTitle>
        <div className="grid gap-4 md:grid-cols-4">
          {[
            { icon: <Globe2 size={18} />, title: "1. Real publication graph", text: "Recent papers, authors and institutions from OpenAlex (CC0) in the topic \"Advanced Graph Neural Networks\"." },
            { icon: <Database size={18} />, title: "2. Relate in your browser", text: "The Relate engine runs as WebAssembly in a Web Worker. Nothing is uploaded; confidential reviewing data stays local." },
            { icon: <GitFork size={18} />, title: "3. Rules are graph paths", text: "Each conflict rule and the ring check is a Cypher pattern: co-authors, shared institutions, two-hop ties, cycles of favours." },
            { icon: <Bot size={18} />, title: "4. AI that must cite", text: "The assistant walks real edges with tools and cites evidence ids; the app re-checks every cited link against the graph." },
          ].map((s) => (
            <div key={s.title} className="rounded-xl border border-white/[0.06] bg-ink-900/60 p-4">
              <div className="mb-2 text-brand-300">{s.icon}</div>
              <div className="text-[14px] font-semibold text-white">{s.title}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{s.text}</p>
            </div>
          ))}
        </div>
      </Card>

      <Callout title="What is real and what is synthetic" icon={<Database size={16} />}>
        People, publications, co-authorship, institutions and topics are real OpenAlex records. The conference, reviewer bids, round-one
        assignment, scores and declared-conflict lists are simulated, because real conferences never publish them. The ring is made of
        fictional people at fictional institutions, so no real researcher is ever shown as part of a ring. A conflict of interest is a
        relationship, not misconduct.
      </Callout>
    </div>
  );
}
