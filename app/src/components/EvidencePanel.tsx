import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, ExternalLink, ShieldOff } from "lucide-react";
import type { BaseData } from "../graph/analysis";
import { isBlocked } from "../graph/analysis";
import { conflictEvidence, type ConflictEvidence } from "../graph/evidence";
import type { Conflict, Policy } from "../graph/model";
import { RULES } from "../graph/model";
import { recordDecision } from "../ledger/ledger";
import { Badge, Callout, RuleBadge, Spinner, SyntheticBadge } from "./ui";
import { PathGraph } from "./PathGraph";
import { CypherBlock } from "./CypherBlock";

export function ConflictTitle({ c, base }: { c: Conflict; base: BaseData }) {
  const r = base.people.get(c.reviewer);
  const s = base.submissionById.get(c.submission);
  return (
    <div>
      <div className="label mb-1">{c.severity === "hard" ? "Conflict of interest" : "Hidden tie"}</div>
      <div className="text-[17px] font-semibold text-white">
        {r?.name || c.reviewer} <span className="text-slate-500">×</span> {c.submission}
      </div>
      <div className="mt-0.5 line-clamp-1 text-[13px] text-slate-400">{s?.title}</div>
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
  const decide = async (kind: string, note: string) => {
    await recordDecision(kind, note, [c.reviewer, c.submission]);
    setSaved(kind);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5">
        {isBlocked(c, policy) ? (
          <Badge tone={c.severity === "hard" ? "hard" : "soft"}>Blocks assignment under the current policy</Badge>
        ) : (
          <Badge tone="soft">Not blocking under the current policy: review recommended</Badge>
        )}
        {c.rules.map((r) => (
          <RuleBadge key={r} rule={r} />
        ))}
        {!c.declared && c.rules.some((r) => r === "COAUTHOR" || r === "SHARED_COAUTHORS") && <Badge tone="slate">Not in the declared list</Badge>}
        {reviewer?.synthetic && <SyntheticBadge />}
      </div>

      {err && <Callout tone="hard">{err}</Callout>}
      {!ev && !err && (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Spinner /> Following the paths in the graph…
        </div>
      )}
      {ev && (
        <>
          <ul className="space-y-2">
            {ev.lines.map((l, i) => (
              <li key={i} className="flex gap-2.5 text-[14.5px] leading-relaxed text-slate-200">
                <span className="mt-0.5">
                  <RuleBadge rule={l.rule} />
                </span>
                <span>{l.text}</span>
              </li>
            ))}
          </ul>
          <PathGraph
            data={ev.graph}
            height={Math.max(260, Math.min(460, 90 + ev.graph.nodes.length * 36))}
            edgeLabels={ev.graph.edges.length <= 8}
          />
          {ev.works.length > 0 && (
            <div>
              <div className="label mb-2 flex items-center gap-1.5">
                <BookOpen size={12} /> Publications behind these links
              </div>
              <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.07]">
                {ev.works.map((w) => (
                  <li key={w.id} className="flex items-start justify-between gap-3 px-3 py-2 text-[13px]">
                    <span className="text-slate-300">
                      <span className="mr-2 tabular-nums text-slate-500">{w.year}</span>
                      {w.title}
                      {w.synthetic && <span className="ml-2"><SyntheticBadge /></span>}
                    </span>
                    {!w.synthetic && (
                      <a className="link inline-flex shrink-0 items-center gap-1" href={`https://openalex.org/${w.id}`} target="_blank" rel="noreferrer">
                        OpenAlex <ExternalLink size={11} />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="space-y-2">
            <div className="label">The Cypher that found this</div>
            {ev.cypher.map((q) => (
              <CypherBlock key={q.name} name={q.name} params={q.params} />
            ))}
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-ink-850/60 p-4">
            <div className="mb-2 text-[13px] font-medium text-white">Record a decision (saved to the audit log in the graph)</div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={() => decide("exclude-reviewer", `Excluded from ${c.submission}: ${c.rules.map((r) => RULES[r].label).join(", ")}`)}>
                <ShieldOff size={15} /> Exclude from this paper
              </button>
              <button className="btn-ghost" onClick={() => decide("accept-risk", `Chair accepted the ${c.rules.map((r) => RULES[r].short).join("/")} link as not disqualifying`)}>
                <CheckCircle2 size={15} /> Not disqualifying
              </button>
            </div>
            {saved && <p className="mt-2 text-[12.5px] text-fair-300">Saved. See the Audit log.</p>}
          </div>
        </>
      )}
    </div>
  );
}
