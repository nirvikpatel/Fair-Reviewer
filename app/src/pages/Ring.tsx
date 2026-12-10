import { useEffect, useState } from "react";
import { Ban, CheckCircle2, Flag, GitCommitHorizontal, Orbit, Scale, Target, Users } from "lucide-react";
import { useReady } from "../state/data";
import { Badge, Callout, Card, CardTitle, PageHeader, SyntheticBadge } from "../components/ui";
import { PathGraph } from "../components/PathGraph";
import { CypherBlock } from "../components/CypherBlock";
import { ringGraph, type EvidenceGraph } from "../graph/evidence";
import { recordDecision } from "../ledger/ledger";
import { pairKey } from "../graph/analysis";

export default function RingPage() {
  const { base, analysis } = useReady();
  const ring = analysis.rings[0];
  const [g, setG] = useState<EvidenceGraph | null>(null);
  const [flagged, setFlagged] = useState(false);

  useEffect(() => {
    if (ring) ringGraph(ring.members, base.people).then(setG);
  }, [ring, base.people]);

  if (!ring) {
    return (
      <div className="fade-up">
        <PageHeader eyebrow="Ring alert" title="No collusion rings found">
          No group of reviewers bid eagerly on each other's papers and scored them highly in a cycle.
        </PageHeader>
      </div>
    );
  }

  const name = (id: string) => base.people.get(id)?.name || id;
  const longest = ring.cycles[0];
  const declaredAmong = ring.members.filter((m) =>
    ring.papers.some((p) => !base.submissionById.get(p)?.authors.includes(m) && analysis.conflicts.get(pairKey(m, p))?.declared),
  ).length;
  const directPairs = ring.hiddenTies.filter((t) => t.directCoauthors).length;
  const insts = new Set(ring.members.map((m) => base.people.get(m)?.institution));

  return (
    <div className="fade-up space-y-6">
      <PageHeader
        eyebrow="Ring alert"
        title={<span className="flex flex-wrap items-center gap-3">A cycle of favours among {ring.members.length} reviewers {ring.synthetic && <SyntheticBadge label="Planted, fictional people" />}</span>}
        actions={
          <button
            className="btn bg-ring-500 text-white hover:bg-ring-400"
            disabled={flagged}
            onClick={async () => {
              await recordDecision("flag-ring", `Ring ${ring.id} sent to the ethics committee for human review`, ring.members);
              setFlagged(true);
            }}
          >
            {flagged ? <CheckCircle2 size={15} /> : <Flag size={15} />} {flagged ? "Flagged in the audit log" : "Flag for human review"}
          </button>
        }
      >
        In a collusion ring, reviewers agree to get assigned to each other's papers and score them highly. Each member here bid eagerly on another
        member's paper and gave it 8 or more, and the favours close into a loop. A ring alert is a signal for a human to review, not proof.
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" glow="ring">
          <CardTitle icon={<Orbit size={16} />}>The ring in the graph</CardTitle>
          {g && <PathGraph data={g} layout="circle" height={420} />}
          <p className="mt-3 text-[13px] text-slate-400">
            Pink arrows are FAVORED edges (eager bid plus a score of 8+), derived by Cypher when the graph loads. Amber nodes are the two people every member
            co-wrote with. The longest cycle: {longest.members.map(name).join(" → ")} → {name(longest.members[0])}.
          </p>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardTitle icon={<Ban size={16} />}>Why the usual checks miss it</CardTitle>
            <ul className="space-y-2.5 text-[13.5px]">
              <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-slate-500" /><span><b className="text-white">Declared conflicts:</b> {declaredAmong === 0 ? "none of the members listed each other." : `${declaredAmong} declared.`}</span></li>
              <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-slate-500" /><span><b className="text-white">Direct co-authorship:</b> {directPairs === 0 ? "no two members ever wrote a paper together." : `${directPairs} pairs did.`}</span></li>
              <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-slate-500" /><span><b className="text-white">Institutions:</b> {insts.size} different ones, so the domain rule is silent.</span></li>
              <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-slate-500" /><span><b className="text-white">Topic matching:</b> their profiles copy each other's keywords, so text matching ranked them first for each other's papers.</span></li>
            </ul>
            <div className="mt-4 rounded-xl border border-ring-400/20 bg-ring-500/[0.06] p-3 text-[13px] text-ring-200">
              Only a graph query that follows bids, reviews and authorship around a loop sees the pattern: {ring.cycles.length} cycles among {ring.members.length} people.
            </div>
          </Card>
          <Callout tone="ring" title="Grounded in real incidents">
            Michael Littman described collusion rings in computer science reviewing in <i>Communications of the ACM</i> (2021). Jecmen et al. (CMU, 2024) showed
            colluders can game text-matching assignment by copying keywords. This ring is planted with fictional people to show the pattern.
          </Callout>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<Scale size={16} />}>Signal 1: the score gap</CardTitle>
          <table className="w-full text-[13.5px]">
            <thead className="table-head border-b border-white/[0.06]">
              <tr><th>Paper</th><th className="text-right">Ring members</th><th className="text-right">Everyone else</th></tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {ring.scoreGap.map((s) => (
                <tr key={s.submission} className="table-row">
                  <td><div className="font-mono text-[12px] text-brand-300">{s.submission}</div><div className="line-clamp-1 text-slate-300">{s.title}</div></td>
                  <td className="text-right text-lg font-semibold tabular-nums text-ring-300">{s.ringAvg.toFixed(1)} <span className="text-[11px] font-normal text-slate-500">({s.ringReviews})</span></td>
                  <td className="text-right text-lg font-semibold tabular-nums text-slate-200">{s.othersAvg === null ? "–" : s.othersAvg.toFixed(1)} <span className="text-[11px] font-normal text-slate-500">({s.otherReviews})</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3"><CypherBlock name="ring-score-gap" params={{ members: ring.members }} /></div>
        </Card>
        <Card>
          <CardTitle icon={<Target size={16} />}>Signal 2: where their bids went</CardTitle>
          <table className="w-full text-[13.5px]">
            <thead className="table-head border-b border-white/[0.06]">
              <tr><th>Member</th><th className="text-right">Bids</th><th className="text-right">On ring papers</th><th className="text-right">Eager</th></tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {ring.bidFocus.map((b) => (
                <tr key={b.member} className="table-row">
                  <td><div className="font-medium text-white">{b.name}</div><div className="text-[12px] text-slate-500">{base.people.get(b.member)?.institution}</div></td>
                  <td className="text-right tabular-nums">{b.bids}</td>
                  <td className="text-right tabular-nums text-ring-300">{b.bidsOnRing}</td>
                  <td className="text-right tabular-nums text-ring-300">{b.eagerOnRing}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3"><CypherBlock name="ring-bid-focus" params={{ members: ring.members }} /></div>
        </Card>
        <Card>
          <CardTitle icon={<Users size={16} />}>Signal 3: hidden ties between members</CardTitle>
          <ul className="space-y-2 text-[13.5px]">
            {ring.hiddenTies.map((t) => (
              <li key={`${t.memberA}-${t.memberB}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2">
                <span className="text-slate-200">{name(t.memberA)} & {name(t.memberB)}</span>
                <span className="flex flex-wrap gap-1">
                  {t.sharedCoauthors.map((s) => <Badge key={s} tone="soft">{s}</Badge>)}
                  {!t.directCoauthors && <Badge tone="slate">never co-authors</Badge>}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3"><CypherBlock name="ring-hidden-ties" params={{ members: ring.members }} /></div>
        </Card>
        <Card>
          <CardTitle icon={<GitCommitHorizontal size={16} />}>Signal 4: every cycle</CardTitle>
          <ul className="space-y-2 text-[13px]">
            {ring.cycles.map((c, i) => (
              <li key={i} className="rounded-lg bg-white/[0.03] px-3 py-2 text-slate-300">
                {c.members.map((m, j) => (
                  <span key={m}>
                    <b className="text-white">{name(m)}</b>
                    <span className="mx-1 text-ring-300">→{c.papers[j]}→</span>
                  </span>
                ))}
                <b className="text-white">{name(c.members[0])}</b>
              </li>
            ))}
          </ul>
          <div className="mt-3"><CypherBlock name="ring-cycles" /></div>
        </Card>
      </div>
    </div>
  );
}
