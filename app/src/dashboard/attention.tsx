import type { ReactNode } from "react";
import { CircleCheck, GitFork, ListChecks, Orbit, ShieldAlert } from "lucide-react";
import type { BaseData } from "../graph/analysis";
import type { LoadInfo } from "../graph/protocol";
import type { Policy } from "../graph/model";
import type { Analysis } from "../state/data";
import { href } from "../lib/router";

export interface AttentionItem {
  key: string;
  to: string;
  tone: string;
  icon: ReactNode;
  title: string;
  text: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function ringAverages(analysis: Analysis) {
  const ring = analysis.rings[0];
  const gap = ring?.scoreGap.filter((g) => g.othersAvg !== null) || [];
  return {
    gap,
    ringAvg: gap.length ? gap.reduce((s, g) => s + g.ringAvg, 0) / gap.length : 0,
    othersAvg: gap.length ? gap.reduce((s, g) => s + (g.othersAvg || 0), 0) / gap.length : 0,
  };
}

/** What a chair should look at first, in order. Shared by the home page and the Overview. */
export function attentionItems(base: BaseData, analysis: Analysis, policy: Policy, info: LoadInfo): AttentionItem[] {
  const own = base.mode === "own";
  const b = analysis.baselineStats;
  const f = analysis.fairStats;
  const ring = analysis.rings[0];
  const all = [...analysis.conflicts.values()];
  const hidden = all.filter((c) => c.severity === "soft").length;
  const coauthor = all.filter((c) => c.rules.includes("COAUTHOR")).length;
  const undeclared = all.filter((c) => c.rules.includes("COAUTHOR") && !c.declared).length;
  const hasDeclared = base.counts.declared > 0;
  const { gap, ringAvg, othersAvg } = ringAverages(analysis);

  const out: AttentionItem[] = [];
  if (ring) {
    out.push({
      key: "ring",
      to: href("ring"),
      tone: "bg-loop-soft text-loop",
      icon: <Orbit size={17} />,
      title: `A suspected collusion ring: ${ring.members.length} reviewers scoring each other up`,
      text: gap.length
        ? `They scored each other's papers ${ringAvg.toFixed(1)} on average; independent reviewers gave ${othersAvg.toFixed(1)}.`
        : "They bid eagerly on each other's papers and scored them 8 or more, in a loop.",
    });
  }
  if (b.total > 0) {
    out.push({
      key: "baseline",
      to: href("assign"),
      tone: b.hardConflicts ? "bg-conflict-soft text-conflict" : "bg-clean-soft text-clean",
      icon: <ListChecks size={17} />,
      title: `${b.hardConflicts} of ${b.total} ${own ? "current reviewer assignments" : "reviewer assignments made the usual way"} have a conflict`,
      text: `Fair Reviewer reassigns all ${base.submissions.length} papers with ${f.hardConflicts} conflicts${own ? "" : " and almost the same expertise"}.`,
    });
  } else {
    out.push({
      key: "proposed",
      to: href("assign"),
      tone: "bg-clean-soft text-clean",
      icon: <CircleCheck size={17} />,
      title: f.papersShort ? `${plural(f.papersShort, "paper")} still need a reviewer without a conflict` : `A conflict-free assignment is ready for all ${base.submissions.length} papers`,
      text: `${info.meta.reviewersPerPaper} reviewers per paper, best expertise match first, every conflict kept off.`,
    });
  }
  out.push({
    key: "coauthor",
    to: hasDeclared ? href("conflicts", null, { filter: "undeclared" }) : href("conflicts"),
    tone: "bg-tie-soft text-tie",
    icon: <ShieldAlert size={17} />,
    title: hasDeclared ? `${plural(undeclared, "co-author conflict")} nobody reported` : plural(coauthor, "recent co-author conflict"),
    text: hasDeclared ? "Reviewers who wrote a paper with an author recently but did not report it." : `Reviewers who wrote a paper with an author in the last ${policy.coauthorYears} years.`,
  });
  if (out.length < 3 || own) {
    out.push({
      key: "hidden",
      to: href("conflicts"),
      tone: "bg-tie-soft text-tie",
      icon: <GitFork size={17} />,
      title: `${plural(hidden, "hidden link")} through shared co-authors`,
      text: `Reviewer and author did not write together recently, but both wrote papers with ${policy.minShared} or more of the same people.`,
    });
  }
  return out;
}
