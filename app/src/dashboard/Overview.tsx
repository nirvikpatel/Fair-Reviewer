import { useMemo, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { useReady } from "../state/data";
import { href } from "../lib/router";
import { Card, CardBody, CardHeader, PageHeader, Stat, cx } from "../components/ui";
import { Reveal } from "../components/motion";
import { attentionItems } from "./attention";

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

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export default function Overview() {
  const { base, analysis, policy, info } = useReady();
  const own = base.mode === "own";
  const b = analysis.baselineStats;
  const f = analysis.fairStats;
  const ring = analysis.rings[0];
  const hasBaseline = b.total > 0;

  const n = useMemo(() => {
    const all = [...analysis.conflicts.values()];
    return {
      conflicts: all.filter((c) => c.severity === "hard").length,
      hidden: all.filter((c) => c.severity === "soft").length,
    };
  }, [analysis]);

  const rows: ReactNode[] = attentionItems(base, analysis, policy, info).map((it) => (
    <ActionRow key={it.key} to={it.to} tone={it.tone} icon={it.icon} title={it.title} text={it.text} />
  ));

  const description = own
    ? `${info.meta.conference.name}: ${plural(base.submissions.length, "paper")} and ${plural(base.reviewers.length, "reviewer")}, checked against ${base.counts.works.toLocaleString()} publications from OpenAlex.`
    : `Demo committee: ${base.submissions.length} submissions and ${base.reviewers.length} reviewers, checked against ${base.counts.works.toLocaleString()} real publications. Start with the items below.`;

  const ownInfo = info.meta.own;

  return (
    <div>
      <PageHeader title="Overview" description={description} />

      <Reveal>
        <Card>
          <CardHeader title="Needs your attention" />
          <div className="mt-3 divide-y border-t">{rows}</div>
        </Card>
      </Reveal>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pairs checked" value={(base.reviewers.length * base.submissions.length).toLocaleString()} hint="every reviewer × every paper" />
        <Stat label="Conflicts" value={n.conflicts.toLocaleString()} tone="conflict" hint="block an assignment" />
        <Stat label="Hidden links" value={n.hidden.toLocaleString()} tone="tie" hint={`${policy.minShared}+ shared co-authors`} />
        <Stat
          label="Suspected rings"
          value={analysis.rings.length}
          tone="loop"
          hint={ring ? `${ring.cycles.length} cycles, ${ring.members.length} people` : own && !(ownInfo?.hasBids && ownInfo?.hasScores) ? "needs bids and scores" : "none found"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          {hasBaseline ? (
            <>
              <CardHeader
                title={own ? "Your current assignment vs. Fair Reviewer" : "The usual way vs. Fair Reviewer"}
                description={own ? "From the assigned column of your pairs.csv." : "The usual way: match reviewers to papers by topic, and skip only the conflicts reviewers declared."}
              />
              <CardBody className="pt-3">
                <table className="w-full text-sm">
                  <thead className="table-head border-b">
                    <tr>
                      <th className="!px-0" />
                      <th className="text-right">{own ? "Current" : "Usual way"}</th>
                      <th className="text-right">Fair Reviewer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {[
                      ["Slots with a conflict", b.hardConflicts, f.hardConflicts],
                      ["Slots with a hidden link", b.softConflicts, f.softConflicts],
                      ...(ring ? [["Ring members reviewing each other", b.ringInternal, f.ringInternal]] : []),
                      ["Average expertise match", b.avgAffinity.toFixed(3), f.avgAffinity.toFixed(3)],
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
            </>
          ) : (
            <>
              <CardHeader title="Proposed assignment" description="Add an assigned column to pairs.csv to compare it with your current assignment." />
              <CardBody className="pt-3">
                <table className="w-full text-sm">
                  <tbody className="divide-y">
                    {[
                      ["Reviewer slots filled", f.total],
                      ["Slots with a conflict", f.hardConflicts],
                      ["Slots with a hidden link", f.softConflicts],
                      ["Papers still short of reviewers", f.papersShort],
                      ["Average expertise match", f.avgAffinity.toFixed(3)],
                    ].map(([label, y]) => (
                      <tr key={String(label)} className="table-row">
                        <td className="!px-0 text-muted-foreground">{label}</td>
                        <td className="text-right font-medium tabular-nums">{y}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="About this data" />
          {own && ownInfo ? (
            <CardBody className="space-y-3 pt-3 text-sm leading-relaxed text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">Your files:</span> {plural(ownInfo.papers, "paper")} and {plural(ownInfo.reviewers, "reviewer")}
                {ownInfo.hasPairs ? ", plus your pairs file" : ""}. Read in this browser only.
              </p>
              <p>
                <span className="font-medium text-foreground">Public records:</span> {base.counts.works.toLocaleString()} publications ({info.meta.worksWindow[0]}–{info.meta.worksWindow[1]}) linking
                these people, from OpenAlex (CC0).
              </p>
              {ownInfo.unresolved.length > 0 && (
                <p className="text-tie">{plural(ownInfo.unresolved.length, "id")} from your files {ownInfo.unresolved.length === 1 ? "was" : "were"} not found on OpenAlex.</p>
              )}
              {ownInfo.note && <p>{ownInfo.note}</p>}
              <a href={href("setup")} className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline">
                Your files <ArrowRight size={14} />
              </a>
            </CardBody>
          ) : (
            <CardBody className="space-y-3 pt-3 text-sm leading-relaxed text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">Real:</span> people, publications, co-authorship and institutions from OpenAlex, in the field “{info.meta.topic.name}”.
              </p>
              <p>
                <span className="font-medium text-foreground">Simulated:</span> the conference, bids, the first review scores and lists of reported conflicts, which real conferences never
                publish. The ring is made of fictional people.
              </p>
              <a href="/judges#data" className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline">
                How the data was built <ArrowRight size={14} />
              </a>
            </CardBody>
          )}
        </Card>
      </div>
    </div>
  );
}
