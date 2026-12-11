import { useEffect, useMemo, useState } from "react";
import { Check, Flag, X } from "lucide-react";
import { useReady } from "../state/data";
import { Badge, Button, Card, CardBody, CardHeader, Disclosure, PageHeader, Segmented } from "../components/ui";
import { PathGraph } from "../components/PathGraph";
import { CypherBlock } from "../components/CypherBlock";
import { ringGraph, type EvidenceGraph } from "../graph/evidence";
import { recordDecision } from "../ledger/ledger";
import { pairKey } from "../graph/analysis";
import { href } from "../lib/router";

type View = "loop" | "coauthors" | "all";

/** One kind of link at a time, so the loop reads first and the shared co-authors second. */
function only(g: EvidenceGraph, view: View): EvidenceGraph {
  if (view === "all") return g;
  if (view === "loop") return { ...g, nodes: g.nodes.filter((n) => n.kind === "ring"), edges: g.edges.filter((e) => e.kind === "ring") };
  return { ...g, edges: g.edges.filter((e) => e.kind !== "ring") };
}

export default function RingPage() {
  const { base, analysis } = useReady();
  const ring = analysis.rings[0];
  const [g, setG] = useState<EvidenceGraph | null>(null);
  const [flagged, setFlagged] = useState(false);
  const [view, setView] = useState<View>("loop");
  const shown = useMemo(() => (g ? only(g, view) : null), [g, view]);

  useEffect(() => {
    if (ring) ringGraph(ring.members, base.people, ring.cycles[0]?.members).then(setG);
  }, [ring, base.people]);

  if (!ring) {
    const needs = base.bids.size === 0 || base.baseline.every((r) => r.score === null);
    return (
      <div>
        <PageHeader title="Ring alert" description="No group of reviewers favoured each other in a cycle." />
        <Card>
          <CardBody className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <p>
              A ring is a loop of FAVORED links: reviewer A bid eagerly on B's paper and scored it 8 or more, B did the same for C, and so on back to A. The check runs as one
              Cypher pattern, <code className="font-mono text-foreground">{"(a:Reviewer)-[:FAVORED]->{2,6}(a)"}</code>.
            </p>
            {needs && (
              <p>
                It needs bids (which papers reviewers asked for) and review scores. Add a <span className="font-medium text-foreground">pairs.csv</span> with the columns bid and score on the{" "}
                <a className="font-medium text-foreground underline underline-offset-4" href={href("setup")}>Your files</a> page, or switch to the demo to see a planted ring.
              </p>
            )}
          </CardBody>
        </Card>
      </div>
    );
  }

  const name = (id: string) => base.people.get(id)?.name || id;
  const gap = ring.scoreGap.filter((x) => x.othersAvg !== null);
  const ringAvg = gap.reduce((s, x) => s + x.ringAvg, 0) / Math.max(1, gap.length);
  const othersAvg = gap.reduce((s, x) => s + (x.othersAvg || 0), 0) / Math.max(1, gap.length);
  const declared = ring.members.filter((m) => ring.papers.some((p) => !base.submissionById.get(p)?.authors.includes(m) && analysis.conflicts.get(pairKey(m, p))?.declared)).length;
  const direct = ring.hiddenTies.filter((t) => t.directCoauthors).length;
  const insts = new Set(ring.members.map((m) => base.people.get(m)?.institution)).size;
  const hubs = [...new Set(ring.hiddenTies.flatMap((t) => t.sharedCoauthors))];
  const longest = ring.cycles[0];

  const checks = [
    { label: "The reported-conflicts check", ok: declared === 0, text: declared === 0 ? "None of them reported each other." : `${declared} reported.` },
    { label: "The co-author check", ok: direct === 0, text: direct === 0 ? "No two of them ever wrote a paper together." : `${direct} pairs did.` },
    { label: "The same-university check", ok: insts === ring.members.length, text: `${insts} different universities.` },
    // Only the planted demo ring is known to have copied keywords.
    ...(ring.synthetic ? [{ label: "The expertise check", ok: true, text: "Their profiles copy each other's keywords, so text matching ranked them first." }] : []),
  ];

  return (
    <div>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">Ring alert {ring.synthetic && <Badge tone="outline">Fictional people, planted for the demo</Badge>}</span>}
        description={`${ring.members.length} reviewers asked to review each other's papers and gave them high scores, in a loop. This is a suspicious pattern for a human to look at, not proof of misconduct: scoring habits, a small sample or a shared specialty can explain it.`}
        actions={
          <Button
            variant={flagged ? "outline" : "primary"}
            disabled={flagged}
            onClick={async () => {
              await recordDecision("flag-ring", `Ring ${ring.id} sent to the ethics committee for human review`, ring.members);
              setFlagged(true);
            }}
          >
            {flagged ? <Check size={15} /> : <Flag size={15} />} {flagged ? "Flagged in the audit log" : "Flag for human review"}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-5 [&>*]:min-w-0">
        <Card className="lg:col-span-3">
          <CardHeader title="The loop" description={`${longest.members.map(name).join(" › ")} › ${name(longest.members[0])}`} />
          <CardBody>
            <div className="mb-3 flex items-center gap-3 overflow-x-auto">
              <span className="shrink-0 text-[13px] text-muted-foreground">Show</span>
              <Segmented
                nowrap
                value={view}
                onChange={setView}
                options={[
                  { value: "loop", label: "Review loop" },
                  ...(hubs.length ? [{ value: "coauthors" as View, label: "Shared co-authors" }] : []),
                  { value: "all", label: "All links" },
                ]}
              />
            </div>
            {shown && <PathGraph key={view} data={shown} layout="circle" height={400} />}
            <p className="mt-3 text-[13px] text-muted-foreground">
              {view !== "coauthors" && "Each arrow means: this reviewer asked to review the other's paper and gave it 8 or more out of 10. "}
              {view !== "coauthors" && ring.cycles.length > 1 && `Thick arrows are the main loop; faint ones are the other high scores among the same people (${ring.cycles.length} cycles in all). `}
              {view !== "loop" && hubs.length > 0 && `Dashed lines are co-authorship: amber nodes are the ${hubs.length === 1 ? "person" : `${hubs.length} people`} the members share as co-authors, though no two members wrote together.`}
            </p>
          </CardBody>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="The score gap" />
            <CardBody className="pt-3">
              <div className="flex items-end gap-6">
                <div>
                  <div className="text-4xl font-semibold tracking-tight text-loop tabular-nums">{ringAvg.toFixed(1)}</div>
                  <div className="text-[13px] text-muted-foreground">from ring members</div>
                </div>
                <div>
                  <div className="text-4xl font-semibold tracking-tight tabular-nums">{othersAvg.toFixed(1)}</div>
                  <div className="text-[13px] text-muted-foreground">from everyone else</div>
                </div>
              </div>
              <p className="mt-3 text-[13px] text-muted-foreground">Average score on the {ring.scoreGap.length} papers written by ring members.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Why the usual checks miss it" />
            <CardBody className="pt-3">
              <ul className="space-y-3">
                {checks.map((c) => (
                  <li key={c.label} className="flex gap-3 text-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      {c.ok ? <Check size={12} /> : <X size={12} />}
                    </span>
                    <span>
                      <span className="font-medium">{c.label} passes.</span> <span className="text-muted-foreground">{c.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t pt-3 text-sm">
                Only a query that follows review requests and scores around a loop sees it: <span className="font-medium">{ring.cycles.length} cycles among {ring.members.length} people</span>.
              </p>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader title="Per paper" description="Average scores from ring members and from independent reviewers" />
          <CardBody className="pt-2">
            <table className="w-full text-sm">
              <thead className="table-head border-b">
                <tr><th className="!pl-0">Paper</th><th className="text-right">Ring</th><th className="!pr-0 text-right">Others</th></tr>
              </thead>
              <tbody className="divide-y">
                {ring.scoreGap.map((s) => (
                  <tr key={s.submission} className="table-row">
                    <td className="!pl-0"><div className="font-mono text-xs text-muted-foreground">{s.submission}</div><div className="line-clamp-1">{s.title}</div></td>
                    <td className="text-right font-medium tabular-nums text-loop">{s.ringAvg.toFixed(1)}</td>
                    <td className="!pr-0 text-right tabular-nums">{s.othersAvg === null ? "–" : s.othersAvg.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Members" description="Bids are the papers a reviewer asked to review. Where theirs went:" />
          <CardBody className="pt-2">
            <table className="w-full text-sm">
              <thead className="table-head border-b">
                <tr><th className="!pl-0">Reviewer</th><th className="text-right">Bids</th><th className="!pr-0 text-right">On ring papers</th></tr>
              </thead>
              <tbody className="divide-y">
                {ring.bidFocus.map((b) => (
                  <tr key={b.member} className="table-row">
                    <td className="!pl-0"><div className="font-medium">{b.name}</div><div className="text-[13px] text-muted-foreground">{base.people.get(b.member)?.institution}</div></td>
                    <td className="text-right tabular-nums">{b.bids}</td>
                    <td className="!pr-0 text-right font-medium tabular-nums text-loop">{b.bidsOnRing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {hubs.length > 0 && (
              <p className="mt-3 text-[13px] text-muted-foreground">
                Members share {hubs.length === 1 ? "a co-author" : `${hubs.length} co-authors`} ({hubs.map(name).join(", ")}){direct === 0 ? " but never wrote together" : ""}.
              </p>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="mt-6 space-y-3">
        <Disclosure summary={`All ${ring.cycles.length} cycles`}>
          <ul className="space-y-1.5 text-sm">
            {ring.cycles.map((c, i) => (
              <li key={i} className="text-muted-foreground">
                {c.members.map((m, j) => (
                  <span key={m}><span className="text-foreground">{name(m)}</span> <span className="font-mono text-xs">› {c.papers[j]} ›</span> </span>
                ))}
                <span className="text-foreground">{name(c.members[0])}</span>
              </li>
            ))}
          </ul>
        </Disclosure>
        <Disclosure summary="The Cypher behind this page">
          <div className="space-y-5">
            <CypherBlock name="ring-cycles" />
            <CypherBlock name="ring-score-gap" params={{ members: ring.members }} />
            <CypherBlock name="ring-hidden-ties" params={{ members: ring.members }} />
          </div>
        </Disclosure>
      </div>
    </div>
  );
}
