import { Fragment, useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { useReady } from "../state/data";
import { href } from "../lib/router";
import { Card, CardBody, CardHeader, PageHeader, Stat, cx } from "../components/ui";
import { Reveal } from "../components/motion";
import { pairKey } from "../graph/analysis";
import { attentionItems, expertiseRetained, type AttentionItem } from "./attention";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** "27 → 0" with a drawn arrow (the UI font has no arrow glyph). */
function Figure({ value }: { value: string }) {
  const parts = value.split(" → ");
  return (
    <span className="inline-flex items-center gap-2">
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <ArrowRight size={22} className="text-muted-foreground" aria-label="to" />}
          <span className={cx(i === 0 && parts.length > 1 && "text-muted-foreground")}>{p}</span>
        </Fragment>
      ))}
    </span>
  );
}

function FindingCard({ it }: { it: AttentionItem }) {
  return (
    <a href={it.to} className="group flex flex-col rounded-xl border bg-card p-5 transition-colors hover:bg-subtle">
      <span className={cx("flex h-8 w-8 items-center justify-center rounded-lg", it.tone)}>{it.icon}</span>
      <span className={cx("mt-4 text-3xl font-semibold tracking-tight tabular-nums", it.ink)}>
        <Figure value={it.figure} />
      </span>
      <span className="mt-1 text-[15px] font-medium leading-snug">{it.label}</span>
      <span className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-muted-foreground">{it.text}</span>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium">
        {it.cta} <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </a>
  );
}

/** A short path through the demo for someone seeing it for the first time. Each step is a link. */
function StartHere({ steps }: { steps: { to: string; title: string; text: string }[] }) {
  return (
    <Card>
      <CardHeader title="New here? Try these in order" description="About two minutes. Click a step to open it; every page shows the graph query behind it." />
      <ol className="mt-4 grid gap-2.5 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.to}>
            <a
              href={s.to}
              className="group flex h-full items-start gap-3 rounded-lg border bg-background p-3.5 transition-colors hover:border-foreground/40 hover:bg-subtle focus-visible:border-foreground/40"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs text-muted-foreground group-hover:border-foreground/40 group-hover:text-foreground">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2 text-sm font-medium">
                  {s.title}
                  <ArrowRight size={15} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{s.text}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export default function Overview() {
  const { base, analysis, policy, info } = useReady();
  const own = base.mode === "own";
  const b = analysis.baselineStats;
  const f = analysis.fairStats;
  const ring = analysis.rings[0];
  const hasBaseline = b.total > 0;
  const kept = expertiseRetained(analysis);

  const n = useMemo(() => {
    const all = [...analysis.conflicts.values()];
    return {
      total: all.length,
      conflicts: all.filter((c) => c.severity === "hard").length,
      hidden: all.filter((c) => c.severity === "soft").length,
    };
  }, [analysis]);

  const items = attentionItems(base, analysis, policy, info).slice(0, 3);

  // The demo's best-documented hidden link: Jian Tang and S-05, through two shared co-authors.
  const hiddenExample = useMemo(() => {
    if (own) return null;
    const jt = [...base.people.values()].find((p) => p.name === "Jian Tang");
    const key = jt ? pairKey(jt.id, "S-05") : "";
    return key && analysis.conflicts.has(key) ? key : null;
  }, [own, base.people, analysis.conflicts]);

  const steps = [
    { to: href("ring"), title: "The ring alert", text: "Four fictional reviewers who score each other up, found as a loop." },
    { to: hiddenExample ? href("conflicts", hiddenExample) : href("conflicts", null, { rule: "SHARED_COAUTHORS" }), title: "A hidden link", text: "Two real researchers linked only through shared co-authors, with the papers." },
    { to: href("assign", "S-05"), title: "The fair assignment", text: "Expertise matching alone vs. Fair Reviewer, and who was kept off. Approve it." },
    { to: href("ask"), title: "Ask the graph", text: "A question in plain English; each cited fact is re-checked." },
    { to: href("query"), title: "The Cypher", text: "Find every review loop yourself, as a table or a graph." },
    { to: href("audit"), title: "The audit log", text: "Your approval and AI answers, linked to the people and papers in the graph." },
  ];

  const description = own
    ? `${info.meta.conference.name}: ${plural(base.submissions.length, "paper")} and ${plural(base.reviewers.length, "reviewer")}, checked against ${base.counts.works.toLocaleString()} publications from OpenAlex.`
    : `GraphLearn 2027, the demo committee: ${base.submissions.length} papers and ${base.reviewers.length} reviewers, checked against ${base.counts.works.toLocaleString()} real publications.`;

  const ownInfo = info.meta.own;

  return (
    <div>
      <PageHeader title="Overview" description={description} />

      <Reveal>
        <div className="mb-2 text-sm font-medium">Needs your attention</div>
        <div className="grid gap-4 md:grid-cols-3">
          {items.map((it) => <FindingCard key={it.key} it={it} />)}
        </div>
      </Reveal>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pairs checked" value={(base.reviewers.length * base.submissions.length).toLocaleString()} hint="every reviewer × every paper" />
        <Stat label="Direct conflicts" value={n.conflicts.toLocaleString()} tone="conflict" hint="co-author, same institution, reported or ring: block an assignment" />
        <Stat
          label="Hidden links"
          value={n.hidden.toLocaleString()}
          tone="tie"
          hint={`only ${policy.minShared}+ shared co-authors; ${policy.excludeHidden ? "kept off assignments by the policy" : "a warning to check, not blocked"}`}
        />
        <Stat
          label="Suspected rings"
          value={analysis.rings.length}
          tone={analysis.rings.length ? "loop" : undefined}
          hint={ring ? `${ring.cycles.length} cycles, ${ring.members.length} people: for human review` : own && !(ownInfo?.hasBids && ownInfo?.hasScores) ? "needs bids and scores" : "none found"}
        />
      </div>
      <p className="mt-2 text-[13px] text-muted-foreground">
        Each pair counts once: {n.conflicts.toLocaleString()} with a direct conflict plus {n.hidden.toLocaleString()} linked only through shared co-authors make{" "}
        {n.total.toLocaleString()} pairs to look at. A pair can match several rules.
      </p>

      {!own && (
        <div className="mt-6">
          <StartHere steps={steps} />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          {hasBaseline ? (
            <>
              <CardHeader
                title={own ? "Your current assignment vs. Fair Reviewer's proposal" : "The usual way vs. Fair Reviewer's proposal"}
                description={own ? "From the assigned column of your pairs.csv. The proposal is not sent anywhere until you approve or export it." : "The usual way: match reviewers to papers by topic, and skip only the conflicts reviewers declared."}
              />
              <CardBody className="pt-3">
                <table className="w-full text-sm">
                  <thead className="table-head border-b">
                    <tr>
                      <th className="!px-0" />
                      <th className="text-right">{own ? "Current" : "Usual way"}</th>
                      <th className="text-right">Proposed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {[
                      ["Slots with a conflict", b.hardConflicts, f.hardConflicts],
                      ["Slots with a hidden link", b.softConflicts, f.softConflicts],
                      ...(ring ? [["Ring members reviewing each other", b.ringInternal, f.ringInternal]] : []),
                      ["Average expertise match", b.avgAffinity.toFixed(3), f.avgAffinity.toFixed(3)],
                      ...(kept ? [["Expertise retained", "", kept]] : []),
                    ].map(([label, x, y]) => (
                      <tr key={String(label)} className="table-row">
                        <td className="!px-0 text-muted-foreground">{label}</td>
                        <td className="text-right tabular-nums">{x}</td>
                        <td className="text-right font-medium tabular-nums">{y}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <a href={href("assign")} className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline">
                  Review the proposal paper by paper <ArrowRight size={14} />
                </a>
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
                publish. The ring is made of fictional people. A conflict of interest is a relationship, not misconduct.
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

