import { useEffect, useState } from "react";
import { Check, ExternalLink } from "lucide-react";
import type { BaseData } from "../graph/analysis";
import { isBlocked, paperLabel } from "../graph/analysis";
import { conflictEvidence, type ConflictEvidence } from "../graph/evidence";
import type { Conflict, Policy } from "../graph/model";
import { RULES } from "../graph/model";
import { recordDecision } from "../ledger/ledger";
import { Badge, Button, Disclosure, RuleBadge, Spinner, SyntheticBadge } from "./ui";
import { PathGraph } from "./PathGraph";
import { CypherBlock } from "./CypherBlock";

export function ConflictTitle({ c, base }: { c: Conflict; base: BaseData }) {
  const r = base.people.get(c.reviewer);
  const s = base.submissionById.get(c.submission);
  return (
    <div>
      <div className="text-xs text-muted-foreground">Reviewer and paper</div>
      <div className="mt-0.5 text-lg font-semibold tracking-tight">
        {r?.name || c.reviewer} <span className="font-normal text-muted-foreground">and</span> {paperLabel(s, c.submission)}
      </div>
      <div className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{s?.title}</div>
    </div>
  );
}

export function EvidencePanel({ c, base, policy }: { c: Conflict; base: BaseData; policy: Policy }) {
  const [ev, setEv] = useState<ConflictEvidence | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    setEv(null);
    setErr(null);
    setSaved(null);
    conflictEvidence(c, base, policy).then(setEv).catch((e) => setErr(String(e?.message || e)));
  }, [c, base, policy]);

  const reviewer = base.people.get(c.reviewer);
  const blocked = isBlocked(c, policy);
  const decide = async (kind: string, note: string) => {
    await recordDecision(kind, note, [c.reviewer, c.submission]);
    setSaved(kind);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5">
        {blocked ? <Badge tone="conflict">Blocks this assignment</Badge> : <Badge tone="tie">Worth a look; not blocking under the current policy</Badge>}
        {c.rules.map((r) => <RuleBadge key={r} rule={r} />)}
        {!c.declared && c.rules.some((r) => r === "COAUTHOR" || r === "SHARED_COAUTHORS") && <Badge tone="outline">Not declared</Badge>}
        {reviewer?.synthetic && <SyntheticBadge />}
      </div>

      {err && <p className="text-sm text-conflict">{err}</p>}
      {!ev && !err && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner size={14} /> Following the paths in the graph
        </div>
      )}
      {ev && (
        <>
          <section>
            <h3 className="mb-2 text-sm font-semibold">Why</h3>
            <ul className="space-y-2.5">
              {ev.lines.map((l, i) => (
                <li key={i} className="flex gap-3 text-[14.5px] leading-relaxed">
                  <span className="mt-0.5 shrink-0"><RuleBadge rule={l.rule} /></span>
                  <span>{l.text}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">The path in the graph</h3>
            <PathGraph data={ev.graph} height={Math.max(260, Math.min(440, 90 + ev.graph.nodes.length * 34))} edgeLabels={ev.graph.edges.length <= 8} />
          </section>

          {ev.works.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Publications behind these links</h3>
              <ul className="divide-y rounded-lg border">
                {ev.works.map((w) => (
                  <li key={w.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-[13.5px]">
                    <span>
                      <span className="mr-2 tabular-nums text-muted-foreground">{w.year}</span>
                      {w.title}
                      {w.synthetic && <span className="ml-2"><SyntheticBadge /></span>}
                    </span>
                    {!w.synthetic && (
                      <a className="inline-flex shrink-0 items-center gap-1 text-muted-foreground hover:text-foreground" href={`https://openalex.org/${w.id}`} target="_blank" rel="noreferrer">
                        OpenAlex <ExternalLink size={11} />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Disclosure summary="The Cypher that found this">
            <div className="space-y-5">
              {ev.cypher.map((q) => <CypherBlock key={q.name} name={q.name} params={q.params} />)}
            </div>
          </Disclosure>

          <section className="rounded-lg border bg-subtle p-4">
            <h3 className="text-sm font-semibold">Decision</h3>
            <p className="mt-0.5 text-[13px] text-muted-foreground">Saved to the audit log, inside the graph.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => decide("exclude-reviewer", `Excluded from ${c.submission}: ${c.rules.map((r) => RULES[r].label).join(", ")}`)}>
                Exclude from this paper
              </Button>
              <Button size="sm" onClick={() => decide("accept-risk", `Chair judged the ${c.rules.map((r) => RULES[r].short.toLowerCase()).join("/")} link not disqualifying`)}>
                Not disqualifying
              </Button>
              {saved && <span className="inline-flex items-center gap-1 text-[13px] text-clean"><Check size={14} /> Saved</span>}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
