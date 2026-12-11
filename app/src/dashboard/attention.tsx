import type { ReactNode } from "react";
import { CircleCheck, GitFork, ListChecks, Orbit, ShieldAlert } from "lucide-react";
import type { BaseData } from "../graph/analysis";
import type { LoadInfo } from "../graph/protocol";
import type { Policy } from "../graph/model";
import type { Analysis } from "../state/data";
import { href } from "../lib/router";
import { retainedShare } from "../lib/numbers";

export interface AttentionItem {
  key: string;
  to: string;
  tone: string;
  /** Text colour for the big figure. */
  ink: string;
  icon: ReactNode;
  /** The number that matters, shown large on the Overview. */
  figure: string;
  /** What the figure counts, in a few words. */
  label: string;
  title: string;
  text: string;
  cta: string;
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

/** Share of the usual assignment's expertise match that the conflict-free assignment retains, e.g. "99.5%". */
export function expertiseRetained(analysis: Analysis): string | null {
  if (!analysis.baselineStats.total) return null;
  return retainedShare(analysis.baselineStats.avgAffinity, analysis.fairStats.avgAffinity);
}

/** What a chair should look at first, in order. */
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
  const kept = expertiseRetained(analysis);

  const out: AttentionItem[] = [];
  if (ring) {
    out.push({
      key: "ring",
      to: href("ring"),
      tone: "bg-loop-soft text-loop",
      ink: "text-loop",
      icon: <Orbit size={17} />,
      figure: gap.length ? `${ringAvg.toFixed(1)} vs ${othersAvg.toFixed(1)}` : String(ring.members.length),
      label: gap.length ? "score gap in a suspected review ring" : "reviewers in a suspected review ring",
      title: `A suspected collusion ring: ${ring.members.length} reviewers scoring each other up`,
      text: gap.length
        ? `${ring.members.length} ${ring.synthetic ? "fictional " : ""}reviewers scored each other's papers ${ringAvg.toFixed(1)} on average; independent reviewers gave ${othersAvg.toFixed(1)}.`
        : "They bid eagerly on each other's papers and scored them 8 or more, in a loop.",
      cta: "Investigate",
    });
  }
  if (b.total > 0) {
    out.push({
      key: "baseline",
      to: href("assign"),
      tone: b.hardConflicts ? "bg-conflict-soft text-conflict" : "bg-clean-soft text-clean",
      // The figure reads "before → after": the colour is for the result, so a resolved 0 is green.
      ink: f.hardConflicts ? "text-conflict" : "text-clean",
      icon: <ListChecks size={17} />,
      figure: `${b.hardConflicts} → ${f.hardConflicts}`,
      label: own ? "conflicted slots, your assignment vs. proposed" : "conflicted reviewer slots, usual way vs. proposed",
      title: `${b.hardConflicts} of ${b.total} ${own ? "current reviewer assignments" : "reviewer assignments made the usual way"} have a conflict`,
      text: f.hardConflicts
        ? `Fair Reviewer's proposal still has ${plural(f.hardConflicts, "conflicted slot")}. Add reviewers or change the policy.`
        : `Fair Reviewer proposes conflict-free reviewer assignments for ${f.papersShort ? `${base.submissions.length - f.papersShort} of ${base.submissions.length}` : `all ${base.submissions.length}`} papers${kept === "100%" ? ", with no loss of expertise match" : kept ? `, retaining ${kept} of the expertise match` : ""}.`,
      cta: "Resolve",
    });
  } else {
    out.push({
      key: "proposed",
      to: href("assign"),
      tone: "bg-clean-soft text-clean",
      ink: f.papersShort ? "text-tie" : "text-clean",
      icon: <CircleCheck size={17} />,
      figure: f.papersShort ? String(f.papersShort) : String(f.hardConflicts),
      label: f.papersShort ? "papers still need a reviewer without a conflict" : "conflicts in the proposed assignment",
      title: f.papersShort ? `${plural(f.papersShort, "paper")} still need a reviewer without a conflict` : `A conflict-free assignment is ready for all ${base.submissions.length} papers`,
      text: `${info.meta.reviewersPerPaper} reviewers per paper, best expertise match first, every conflict kept off.`,
      cta: "Review",
    });
  }
  out.push({
    key: "coauthor",
    to: hasDeclared ? href("conflicts", null, { filter: "undeclared" }) : href("conflicts"),
    // Red: a recent co-author is a direct conflict that blocks an assignment (amber is for hidden links).
    tone: "bg-conflict-soft text-conflict",
    ink: "text-conflict",
    icon: <ShieldAlert size={17} />,
    figure: (hasDeclared ? undeclared : coauthor).toLocaleString(),
    label: hasDeclared ? "co-author conflicts nobody reported" : "recent co-author conflicts",
    title: hasDeclared ? `${plural(undeclared, "co-author conflict")} nobody reported` : plural(coauthor, "recent co-author conflict"),
    text: hasDeclared
      ? `Reviewers who wrote a paper with an author recently but did not report it.${own ? "" : " The reported lists are simulated."}`
      : `Reviewers who wrote a paper with an author in the last ${policy.coauthorYears} years.`,
    cta: "Inspect",
  });
  if (out.length < 3 || own) {
    out.push({
      key: "hidden",
      to: href("conflicts", null, { rule: "SHARED_COAUTHORS" }),
      tone: "bg-tie-soft text-tie",
      ink: "text-tie",
      icon: <GitFork size={17} />,
      figure: hidden.toLocaleString(),
      label: "hidden links through shared co-authors",
      title: `${plural(hidden, "hidden link")} through shared co-authors`,
      text: `Reviewer and author did not write together recently, but both wrote papers with ${policy.minShared} or more of the same people.`,
      cta: "Inspect",
    });
  }
  return out;
}
