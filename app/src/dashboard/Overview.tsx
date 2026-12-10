import { useMemo, type ReactNode } from "react";
import { ArrowRight, ListChecks, Orbit, ShieldAlert } from "lucide-react";
import { useReady } from "../state/data";
import { href } from "../lib/router";
import { Card, CardBody, CardHeader, PageHeader, Stat, cx } from "../components/ui";
import { Reveal } from "../components/motion";

function ActionRow({ to, icon, tone, title, text }: { to: string; icon: ReactNode; tone: string; title: string; text: string }) {
  return (
    <a href={to} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-subtle">
      <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", tone)}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{title}</span>
        <span className="block text-sm text-muted-foreground">{text}</span>
      </span>
      <ArrowRight size={16} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </a>
  );
}

export default function Overview() {
  const { base, analysis, policy, info } = useReady();
  const b = analysis.baselineStats;
  const f = analysis.fairStats;
  const ring = analysis.rings[0];

  const n = useMemo(() => {
    const all = [...analysis.conflicts.values()];
    return {
      conflicts: all.filter((c) => c.severity === "hard").length,
      hidden: all.filter((c) => c.severity === "soft").length,
      undeclared: all.filter((c) => c.rules.includes("COAUTHOR") && !c.declared).length,
    };
  }, [analysis]);

  const gap = ring?.scoreGap.filter((g) => g.othersAvg !== null) || [];
  const ringAvg = gap.length ? gap.reduce((s, g) => s + g.ringAvg, 0) / gap.length : 0;
  const othersAvg = gap.length ? gap.reduce((s, g) => s + (g.othersAvg || 0), 0) / gap.length : 0;

  return (
    <div>
      <PageHeader
        title="Overview"
        description={`${base.submissions.length} submissions and ${base.reviewers.length} reviewers, checked against ${base.counts.works.toLocaleString()} real publications. Start with the items below.`}
      />

      <Reveal>
        <Card>
          <CardHeader title="Needs your attention" />
          <div className="mt-3 divide-y border-t">
            {ring && (
              <ActionRow
                to={href("ring")}
                tone="bg-loop-soft text-loop"
                icon={<Orbit size={17} />}
                title={`A suspected collusion ring of ${ring.members.length} reviewers`}
                text={`They scored each other's papers ${ringAvg.toFixed(1)} on average; independent reviewers gave ${othersAvg.toFixed(1)}.`}
              />
            )}
            <ActionRow
              to={href("assign")}
              tone="bg-conflict-soft text-conflict"
              icon={<ListChecks size={17} />}
              title={`${b.hardConflicts} of ${b.total} round-one assignments have a conflict`}
              text={`Fair Reviewer reassigns all ${base.submissions.length} papers with ${f.hardConflicts} conflicts and almost the same expertise.`}
            />
            <ActionRow
              to={href("conflicts", null, { filter: "undeclared" })}
              tone="bg-tie-soft text-tie"
              icon={<ShieldAlert size={17} />}
              title={`${n.undeclared} co-author conflicts were never declared`}
              text="Reviewers who wrote with an author recently but did not list them."
            />
          </div>
        </Card>
      </Reveal>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pairs checked" value={(base.reviewers.length * base.submissions.length).toLocaleString()} hint="every reviewer × every paper" />
        <Stat label="Conflicts" value={n.conflicts.toLocaleString()} tone="conflict" hint="block an assignment" />
        <Stat label="Hidden ties" value={n.hidden.toLocaleString()} tone="tie" hint={`${policy.minShared}+ shared co-authors`} />
        <Stat label="Suspected rings" value={analysis.rings.length} tone="loop" hint={ring ? `${ring.cycles.length} cycles, ${ring.members.length} people` : "none found"} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Round one vs. Fair Reviewer" description="Round one used topic matching plus declared conflicts, the usual way." />
          <CardBody className="pt-3">
            <table className="w-full text-sm">
              <thead className="table-head border-b">
                <tr>
                  <th className="!px-0" />
                  <th className="text-right">Round one</th>
                  <th className="text-right">Fair Reviewer</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {[
                  ["Slots with a conflict", b.hardConflicts, f.hardConflicts],
                  ["Slots with a hidden tie", b.softConflicts, f.softConflicts],
                  ["Ring members reviewing each other", b.ringInternal, f.ringInternal],
                  ["Average topic match", b.avgAffinity.toFixed(3), f.avgAffinity.toFixed(3)],
                ].map(([label, x, y]) => (
                  <tr key={String(label)} className="table-row">
                    <td className="!px-0 text-muted-foreground">{label}</td>
                    <td className="text-right tabular-nums">{x}</td>
                    <td className="text-right font-medium tabular-nums">{y}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="About this data" />
          <CardBody className="space-y-3 pt-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">Real:</span> people, publications, co-authorship and institutions from OpenAlex, in the
              field “{info.meta.topic.name}”.
            </p>
            <p>
              <span className="font-medium text-foreground">Simulated:</span> the conference, bids, round-one scores and declared-conflict lists, which real
              conferences never publish. The ring is made of fictional people.
            </p>
            <a href="/judges#data" className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline">
              How the data was built <ArrowRight size={14} />
            </a>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
