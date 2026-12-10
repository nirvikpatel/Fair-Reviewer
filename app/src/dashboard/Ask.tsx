import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUp, CircleCheck, CircleX, RotateCcw } from "lucide-react";
import { useReady, type Analysis } from "../state/data";
import type { BaseData } from "../graph/analysis";
import { Badge, Button, PageHeader, Spinner, cx } from "../components/ui";
import { ask, AgentError, BARE_RE, CITATION_RE, expandCitation, type AgentAnswer, type ChatMessage, type Step } from "../agent/run";
import { EvidenceRegistry, TOOL_LABELS } from "../agent/tools";

interface Turn {
  question: string;
  steps: Step[];
  answer?: AgentAnswer;
  error?: { code: string; message: string };
}

const DEMO_SUGGESTIONS = [
  "Is there a collusion ring on the committee? Explain the evidence.",
  "Who should review S-05, and which strong matches were kept off it?",
  "Why can't Teodor Lind review S-33?",
  "Which round-one reviewers of S-12 had a conflict?",
];

/** Questions about the chair's own committee, picked from what the graph actually contains. */
function ownSuggestions(base: BaseData, analysis: Analysis): string[] {
  const all = [...analysis.conflicts.values()].filter((c) => !c.rules.includes("AUTHOR"));
  const name = (id: string) => base.people.get(id)?.name || id;
  const hard = all.find((c) => c.severity === "hard");
  const tie = all.find((c) => c.severity === "soft");
  const busiest = [...base.submissions].sort((a, b) => all.filter((c) => c.submission === b.id).length - all.filter((c) => c.submission === a.id).length)[0];
  const out: string[] = [];
  if (analysis.rings.length) out.push("Is there a collusion ring on the committee? Explain the evidence.");
  if (busiest) out.push(`Who should review ${busiest.id}, and which strong matches were kept off it?`);
  if (hard) out.push(`Why can't ${name(hard.reviewer)} review ${hard.submission}?`);
  if (tie) out.push(`How is ${name(tie.reviewer)} connected to the authors of ${tie.submission}?`);
  if (base.baseline.length && busiest) out.push(`Which current reviewers of ${busiest.id} have a conflict?`);
  return out.slice(0, 4);
}

function AnswerText({ text, citations, focus, onCite }: { text: string; citations: AgentAnswer["citations"]; focus: string | null; onCite: (ref: string) => void }) {
  const byRef = new Map(citations.map((c) => [c.ref, c]));
  const inline = (s: string, key: string): ReactNode[] => {
    const parts: ReactNode[] = [];
    const re = new RegExp(`(\\*\\*[^*]+\\*\\*|${CITATION_RE.source}|${BARE_RE.source})`, "g");
    let last = 0;
    let i = 0;
    for (const m of s.matchAll(re)) {
      if (m.index! > last) parts.push(s.slice(last, m.index));
      const tok = m[0];
      if (tok.startsWith("**")) parts.push(<strong key={`${key}-b${i++}`}>{inline(tok.slice(2, -2), `${key}-b${i}`)}</strong>);
      else {
        for (const ref of tok.startsWith("[") ? expandCitation(tok.slice(1, -1)) : [tok]) {
          const c = byRef.get(ref);
          parts.push(
            <button
              key={`${key}-c${i++}`}
              onClick={() => onCite(ref)}
              title={c?.text}
              className={cx(
                "mx-0.5 inline-flex -translate-y-px items-center gap-0.5 rounded px-1 align-middle font-mono text-[11px] font-medium transition-colors",
                c?.verified ? "bg-clean-soft text-clean" : "bg-conflict-soft text-conflict",
                focus === ref && "ring-1 ring-current",
              )}
            >
              {ref}
            </button>,
          );
        }
      }
      last = m.index! + tok.length;
    }
    if (last < s.length) parts.push(s.slice(last));
    return parts;
  };
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  text.split("\n").forEach((line, n) => {
    const t = line.trim();
    if (/^[-*•]\s+/.test(t)) {
      list.push(<li key={`l${n}`}>{inline(t.replace(/^[-*•]\s+/, ""), `l${n}`)}</li>);
      return;
    }
    if (list.length) {
      blocks.push(<ul key={`u${n}`}>{list}</ul>);
      list = [];
    }
    if (t) blocks.push(<p key={`p${n}`}>{inline(t.replace(/^#+\s*/, ""), `p${n}`)}</p>);
  });
  if (list.length) blocks.push(<ul key="u-end">{list}</ul>);
  return <div className="prose-answer text-[15px] leading-relaxed">{blocks}</div>;
}

function StepsList({ steps }: { steps: Step[] }) {
  return (
    <ol className="space-y-1.5">
      {steps.map((s, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
          <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
          <span className="font-medium">{TOOL_LABELS[s.tool] || s.tool}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {Object.entries(s.args).filter(([k, v]) => k && v !== "" && typeof v !== "object").map(([k, v]) => `${k}: ${v}`).join(", ")}
          </span>
          <span className={s.error ? "text-conflict" : "text-muted-foreground"}>· {s.error || s.summary}</span>
        </li>
      ))}
    </ol>
  );
}

function AssistantTurn({ t, running }: { t: Turn; running: boolean }) {
  const [focus, setFocus] = useState<string | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const focused = focus ? t.answer?.citations.find((c) => c.ref === focus) : undefined;
  const confirmed = t.answer?.citations.filter((c) => c.verified).length ?? 0;
  const total = t.answer?.citations.length ?? 0;

  return (
    <div className="rounded-xl border bg-background p-5">
      {!t.answer && !t.error && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner size={14} />
          {t.steps.length ? `Walking the graph · ${TOOL_LABELS[t.steps[t.steps.length - 1].tool] || "step"} (${t.steps.length})` : running ? "Thinking" : ""}
        </div>
      )}
      {t.answer && (
        <>
          <AnswerText text={t.answer.text} citations={t.answer.citations} focus={focus} onCite={(r) => setFocus(focus === r ? null : r)} />
          {focused && (
            <div className={cx("mt-3 rounded-lg border px-3 py-2.5 text-[13.5px]", focused.verified ? "bg-clean-soft/50" : "bg-conflict-soft/50")}>
              <div className="flex items-center gap-1.5 font-medium">
                {focused.verified ? <CircleCheck size={14} className="text-clean" /> : <CircleX size={14} className="text-conflict" />}
                {focused.ref} · {focused.verified ? "confirmed by the graph" : "not confirmed by the graph"}
              </div>
              <div className="mt-1 text-muted-foreground">{focused.text}</div>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3 text-[13px] text-muted-foreground">
            {total === 0 ? (
              <Badge tone="tie">No citations</Badge>
            ) : confirmed === total ? (
              <span className="inline-flex items-center gap-1.5 text-clean"><CircleCheck size={14} /> {total} of {total} citations confirmed by the graph</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-conflict"><CircleX size={14} /> {total - confirmed} of {total} citations not confirmed</span>
            )}
            {t.steps.length > 0 && (
              <button className="underline-offset-4 hover:text-foreground hover:underline" onClick={() => setShowSteps(!showSteps)}>
                {showSteps ? "Hide" : "Show"} how it found this ({t.steps.length} graph step{t.steps.length > 1 ? "s" : ""})
              </button>
            )}
          </div>
          {showSteps && <div className="mt-3 rounded-lg bg-subtle p-3"><StepsList steps={t.steps} /></div>}
        </>
      )}
      {t.error && (
        <div className="text-sm">
          <div className="font-medium">The assistant could not answer this time.</div>
          <div className="mt-1 text-muted-foreground">{t.error.message} Everything else in the dashboard works without it.</div>
        </div>
      )}
    </div>
  );
}

export default function Ask({ query }: { query: URLSearchParams }) {
  const { base, analysis, policy } = useReady();
  const suggestions = useMemo(() => (base.mode === "own" ? ownSuggestions(base, analysis) : DEMO_SUGGESTIONS), [base, analysis]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const registry = useRef(new EvidenceRegistry());
  const endRef = useRef<HTMLDivElement>(null);
  const asked = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  const submit = async (q: string) => {
    const question = q.trim().slice(0, 1000);
    if (!question || running) return;
    setInput("");
    setRunning(true);
    const idx = turns.length;
    setTurns((t) => [...t, { question, steps: [] }]);
    try {
      const { answer } = await ask(question, history, { base, analysis, policy }, registry.current, (steps) =>
        setTurns((t) => t.map((x, i) => (i === idx ? { ...x, steps } : x))),
      );
      setTurns((t) => t.map((x, i) => (i === idx ? { ...x, answer } : x)));
      setHistory((h): ChatMessage[] => (answer.turn ? [...h, { role: "user" as const, content: question }, answer.turn].slice(-6) : h));
    } catch (e) {
      const err = e instanceof AgentError ? { code: e.code, message: e.message } : { code: "error", message: (e as Error).message };
      setTurns((t) => t.map((x, i) => (i === idx ? { ...x, error: err } : x)));
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    const q = query.get("q");
    if (q && !asked.current) {
      asked.current = true;
      submit(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Ask the graph"
        description="Ask about a reviewer, a paper, a conflict or the ring. The assistant can only learn facts by walking this graph, and every fact it cites is re-checked against the graph."
        actions={turns.length > 0 ? <Button onClick={() => { setTurns([]); setHistory([]); registry.current = new EvidenceRegistry(); }}><RotateCcw size={14} /> New conversation</Button> : undefined}
      />

      {turns.length === 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {suggestions.map((s) => (
            <button key={s} className="rounded-lg border bg-background px-4 py-3 text-left text-sm transition-colors hover:bg-accent" onClick={() => submit(s)} disabled={running}>
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {turns.map((t, i) => (
          <Fragment key={i}>
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-xl bg-primary px-4 py-2.5 text-[15px] text-primary-foreground">{t.question}</div>
            </div>
            <AssistantTurn t={t} running={running && i === turns.length - 1} />
          </Fragment>
        ))}
      </div>
      <div ref={endRef} />

      <form className="sticky bottom-4 mt-6" onSubmit={(e) => { e.preventDefault(); submit(input); }}>
        <div className="flex items-center gap-2 rounded-xl border bg-background p-2 shadow-sm">
          <input
            className="h-10 flex-1 bg-transparent px-2 text-[15px] outline-none placeholder:text-muted-foreground"
            placeholder="Ask a question"
            value={input}
            maxLength={1000}
            onChange={(e) => setInput(e.target.value)}
            disabled={running}
            aria-label="Your question"
          />
          <Button variant="primary" className="h-10 w-10 !px-0" disabled={running || !input.trim()} aria-label="Ask">
            {running ? <Spinner size={14} className="border-t-primary-foreground" /> : <ArrowUp size={16} />}
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {base.mode === "own"
            ? "Runs on Cloudflare Workers AI. Your question and the facts it looks up (names, paper titles) are sent and not stored; the graph stays in your browser."
            : "Runs on Cloudflare Workers AI. Questions and small tool results are sent; the graph stays in your browser."}
        </p>
      </form>
    </div>
  );
}
