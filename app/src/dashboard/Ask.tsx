import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUp, ChevronRight, CircleCheck, CircleX, GitFork, ListChecks, MessageSquare, Orbit, RotateCcw, Settings, ShieldCheck, Users } from "lucide-react";
import { useReady, type Analysis } from "../state/data";
import { fetchPeople, type BaseData } from "../graph/analysis";
import { USUAL_CHECK } from "../components/WhyGraph";
import { Badge, Button, PageHeader, Spinner, cx } from "../components/ui";
import { ask, AgentError, BARE_RE, CITATION_RE, expandCitation, type AgentAnswer, type ChatMessage, type Step } from "../agent/run";
import { EvidenceRegistry, TOOL_LABELS } from "../agent/tools";
import { activeAi, PROVIDERS, setAiSettingsOpen, useAiSettings } from "../agent/settings";
import { href } from "../lib/router";

interface Turn {
  question: string;
  steps: Step[];
  answer?: AgentAnswer;
  error?: { code: string; message: string };
}

/** "gpt-oss-120b · Workers AI" for the hosted model; own-key answers already read "OpenAI · gpt-x". */
function modelLabel(model: string): string {
  return model.startsWith("@cf/") ? `${model.split("/").pop()} · Workers AI` : model;
}

/** Errors the visitor can fix by choosing another model or key. */
const SETTINGS_ERRORS = /^(budget|ip-quota|ai-disabled|model-error|rate-limited|not-configured|provider-.*|http-(429|5\d\d))$/;

/** A short label for a suggested question, so the cards read as tasks. The prompt itself is unchanged. */
function suggestionKind(q: string): { label: string; icon: ReactNode } {
  if (/collusion ring/i.test(q)) return { label: "Investigate a review ring", icon: <Orbit size={15} /> };
  if (/^Who should review/i.test(q)) return { label: "Find eligible reviewers", icon: <Users size={15} /> };
  if (/^Why can't/i.test(q)) return { label: "Explain a conflict", icon: <GitFork size={15} /> };
  if (/^How is .* connected/i.test(q)) return { label: "Explain a hidden link", icon: <GitFork size={15} /> };
  if (/^Which papers can/i.test(q)) return { label: "Check a reviewer's eligibility", icon: <ShieldCheck size={15} /> };
  return { label: "Check current reviewers", icon: <ListChecks size={15} /> };
}

const DEMO_SUGGESTIONS = [
  "Is there a collusion ring on the committee? Explain the evidence.",
  "Who should review S-05, and which strong matches were kept off it?",
  "Why can't Teodor Lind review S-33?",
  "Which papers can Chuan De Zhou review?",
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
            {t.answer.model && <span className="ml-auto font-mono text-xs">{modelLabel(t.answer.model)}</span>}
          </div>
          {showSteps && <div className="mt-3 rounded-lg bg-subtle p-3"><StepsList steps={t.steps} /></div>}
        </>
      )}
      {t.error && (
        <div className="text-sm">
          <div className="font-medium">The assistant could not answer this time.</div>
          <div className="mt-1 text-muted-foreground">
            {t.error.message} Everything else works without the AI: the{" "}
            <a href={href("conflicts")} className="font-medium text-foreground underline-offset-4 hover:underline">Conflicts</a>,{" "}
            <a href={href("ring")} className="font-medium text-foreground underline-offset-4 hover:underline">Ring alert</a> and{" "}
            <a href={href("query")} className="font-medium text-foreground underline-offset-4 hover:underline">Cypher console</a> run on the graph alone.
          </div>
          {SETTINGS_ERRORS.test(t.error.code) && (
            <Button size="sm" className="mt-3" onClick={() => setAiSettingsOpen(true)}>
              <Settings size={14} /> {t.error.code.startsWith("provider-") ? "Check your key in Settings" : "Use your own API key"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

interface Example {
  usual: ReactNode;
  usualQuestion: string;
  aiQuestion: string;
}

/** Concrete examples from this graph, for the "why not the usual check / why not AI" panel. */
function useExamples(base: BaseData, analysis: Analysis, suggestions: string[]): Example | null {
  const [ex, setEx] = useState<Example | null>(null);
  useEffect(() => {
    let live = true;
    const name = (id: string) => base.people.get(id)?.name || id;
    const aiQuestion = base.mode === "demo" ? DEMO_SUGGESTIONS[1] : suggestions.find((s) => s.startsWith("Who should review")) || suggestions[0] || "";
    const ring = analysis.rings[0];
    const tie = ring?.hiddenTies.find((t) => !t.directCoauthors && t.sharedCoauthors.length >= 2);
    if (tie) {
      const [a, b] = [name(tie.memberA), name(tie.memberB)];
      setEx({
        usual: (
          <>
            <b className="font-medium text-foreground">{a}</b> and <b className="font-medium text-foreground">{b}</b> never wrote a paper together and reported nothing: the check passes
            them. Yet both wrote with {tie.sharedCoauthors.slice(0, 2).join(" and ")}, and they scored each other's papers 9 or 10.
          </>
        ),
        usualQuestion: `How is ${a} connected to ${b}?`,
        aiQuestion,
      });
      return;
    }
    const c = [...analysis.conflicts.values()].find((x) => x.rules.length === 1 && x.rules[0] === "SHARED_COAUTHORS");
    const hit = c?.hits.find((h) => h.rule === "SHARED_COAUTHORS");
    if (!c || !hit) {
      setEx(aiQuestion ? { usual: USUAL_CHECK, usualQuestion: suggestions[0] || aiQuestion, aiQuestion } : null);
      return;
    }
    fetchPeople(hit.via.slice(0, 2)).then((via) => {
      if (!live) return;
      const r = name(c.reviewer);
      setEx({
        usual: (
          <>
            <b className="font-medium text-foreground">{r}</b> has no recent paper with {name(hit.author)} ({c.submission}): the check passes them. Yet both wrote with{" "}
            {via.map((p) => p.name).join(" and ") || "the same people"}.
          </>
        ),
        usualQuestion: `How is ${r} connected to the authors of ${c.submission}?`,
        aiQuestion,
      });
    });
    return () => {
      live = false;
    };
  }, [base, analysis, suggestions]);
  return ex;
}

/** A side card; once a conversation starts it folds to its title and one line, so the answers get the room. */
function WhyCard({ title, short, compact, children }: { title: string; short: string; compact: boolean; children: ReactNode }) {
  if (!compact) {
    return (
      <div className="rounded-xl border bg-background p-5">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        {children}
      </div>
    );
  }
  return (
    <details className="group rounded-xl border bg-background">
      <summary className="flex cursor-pointer list-none items-start gap-2 p-4 select-none [&::-webkit-details-marker]:hidden">
        <ChevronRight size={15} className="mt-0.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
        <span>
          <span className="block text-[14.5px] font-semibold tracking-tight">{title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{short}</span>
        </span>
      </summary>
      <div className="border-t px-5 pb-5 pt-1">{children}</div>
    </details>
  );
}

function WhyPanel({ base, analysis, suggestions, onAsk, disabled, compact }: {
  base: BaseData; analysis: Analysis; suggestions: string[]; onAsk: (q: string) => void; disabled: boolean; compact: boolean;
}) {
  const ex = useExamples(base, analysis, suggestions);
  const pairs = (base.reviewers.length * base.submissions.length).toLocaleString();
  return (
    <div className="space-y-4 lg:sticky lg:top-20">
      <WhyCard title="Why not the usual conflict check?" short="It sees only direct links that reviewers report." compact={compact}>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">It only checks the conflicts reviewers report, plus shared email domains: direct links only.</p>
        {ex && (
          <>
            <p className="mt-3 rounded-lg bg-subtle px-3.5 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
              <span className="mr-1 font-mono text-[11px] uppercase tracking-wider">Example</span> {ex.usual}
            </p>
            <button className="mt-2.5 inline-flex items-start gap-1.5 text-left text-[13px] font-medium underline-offset-4 hover:underline disabled:opacity-50" onClick={() => onAsk(ex.usualQuestion)} disabled={disabled}>
              <MessageSquare size={14} className="mt-0.5 shrink-0" /> {ex.usualQuestion}
            </button>
          </>
        )}
      </WhyCard>
      <WhyCard title="Why not just ask an AI chatbot?" short="Here the graph checks the facts and the AI only explains them." compact={compact}>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          We tested it: given the records for {pairs} reviewer–paper pairs, smaller AI models got one reviewer's papers wrong, and the best one was right only after minutes
          and dollars for a single question.
        </p>
        <p className="mt-3 rounded-lg bg-subtle px-3.5 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
          <span className="mr-1 font-mono text-[11px] uppercase tracking-wider">Here</span> the graph does the checking and the AI only explains. Every fact it cites is
          re-checked against the graph: <span className="rounded bg-clean-soft px-1 font-mono text-[11px] font-medium text-clean">E1</span> is green when the graph confirms it.
        </p>
        {ex?.aiQuestion && (
          <button className="mt-2.5 inline-flex items-start gap-1.5 text-left text-[13px] font-medium underline-offset-4 hover:underline disabled:opacity-50" onClick={() => onAsk(ex.aiQuestion)} disabled={disabled}>
            <MessageSquare size={14} className="mt-0.5 shrink-0" /> {ex.aiQuestion}
          </button>
        )}
      </WhyCard>
      <a href="/judges#why" className="flex items-center gap-1 px-1 text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        The usual check, an AI with the data, and Fair Reviewer, side by side <ArrowRight size={13} />
      </a>
    </div>
  );
}

/** The dashboard's home: ask in plain English, with the reasons a graph is needed beside it. */
export default function Ask({ query }: { query: URLSearchParams }) {
  const { base, analysis, policy, info } = useReady();
  const suggestions = useMemo(() => (base.mode === "own" ? ownSuggestions(base, analysis) : DEMO_SUGGESTIONS), [base, analysis]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const ai = useAiSettings();
  const current = activeAi(ai);
  /** Which model wrote the history: a follow-up only reuses it with the same model. */
  const historyBy = useRef("");
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const registry = useRef(new EvidenceRegistry());
  const endRef = useRef<HTMLDivElement>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (turns.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  const submit = async (q: string) => {
    const question = q.trim().slice(0, 1000);
    if (!question || running) return;
    setInput("");
    setRunning(true);
    const idx = turns.length;
    setTurns((t) => [...t, { question, steps: [] }]);
    const by = `${current.provider}:${current.model}`;
    const past = historyBy.current === by ? history : [];
    try {
      const { answer } = await ask(question, past, { base, analysis, policy }, registry.current, (steps) =>
        setTurns((t) => t.map((x, i) => (i === idx ? { ...x, steps } : x))),
      );
      setTurns((t) => t.map((x, i) => (i === idx ? { ...x, answer } : x)));
      historyBy.current = by;
      setHistory((): ChatMessage[] => (answer.turn ? [...past, { role: "user" as const, content: question }, answer.turn].slice(-6) : past));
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

  const committee = base.mode === "own" ? info.meta.conference.name : "GraphLearn 2027, the demo conference";
  const form = (sticky: boolean) => (
    <form className={sticky ? "sticky bottom-4 mt-6" : "mt-1"} onSubmit={(e) => { e.preventDefault(); submit(input); }}>
      <div className="flex items-center gap-2 rounded-xl border bg-background p-2 shadow-sm focus-within:border-ring">
        <input
          className="h-11 flex-1 bg-transparent px-2 text-[15px] outline-none placeholder:text-muted-foreground"
          placeholder="Ask about a reviewer or a paper"
          value={input}
          maxLength={1000}
          onChange={(e) => setInput(e.target.value)}
          disabled={running}
          aria-label="Your question"
          autoFocus={!sticky}
        />
        <Button variant="primary" className="h-10 w-10 !px-0" disabled={running || !input.trim()} aria-label="Ask">
          {running ? <Spinner size={14} className="border-t-primary-foreground" /> : <ArrowUp size={16} />}
        </Button>
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        {current.provider === "cloudflare"
          ? base.mode === "own"
            ? "Runs on Cloudflare Workers AI. Your question and the facts it looks up (names, paper titles) are sent and not stored; the graph stays in your browser."
            : "Runs on Cloudflare Workers AI. Questions and small tool results are sent; the graph stays in your browser."
          : base.mode === "own"
            ? `Runs on your ${PROVIDERS[current.provider].label} key (${current.model}), straight from this browser. Your question and the facts it looks up (names, paper titles) go to ${PROVIDERS[current.provider].label}; the graph stays in your browser.`
            : `Runs on your ${PROVIDERS[current.provider].label} key (${current.model}), straight from this browser. Questions and small tool results go to ${PROVIDERS[current.provider].label}; the graph stays in your browser.`}{" "}
        <button type="button" className="font-medium text-foreground underline-offset-4 hover:underline" onClick={() => setAiSettingsOpen(true)}>
          {current.provider === "cloudflare" ? "Use your own API key" : "Change"}
        </button>
      </p>
    </form>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <PageHeader
          title="Ask the graph"
          description={`Ask in plain English about ${committee}. Answers come from the graph, and every cited fact is re-checked against it.`}
          actions={turns.length > 0 ? <Button onClick={() => { setTurns([]); setHistory([]); registry.current = new EvidenceRegistry(); }}><RotateCcw size={14} /> New conversation</Button> : undefined}
        />

        {turns.length === 0 && (
          <div className="space-y-6">
            {form(false)}
            <div>
              <div className="mb-2 text-sm font-medium">Try one</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {suggestions.map((s) => {
                  const k = suggestionKind(s);
                  return (
                    <button key={s} className="rounded-lg border bg-background px-4 py-3 text-left transition-colors hover:bg-accent" onClick={() => submit(s)} disabled={running}>
                      <span className="flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">{k.icon} {k.label}</span>
                      <span className="mt-1 block text-sm">{s}</span>
                    </button>
                  );
                })}
              </div>
            </div>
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
        {turns.length > 0 && form(true)}
      </div>

      <aside className="min-w-0" aria-label="Why a graph">
        <WhyPanel base={base} analysis={analysis} suggestions={suggestions} onAsk={submit} disabled={running} compact={turns.length > 0} />
      </aside>
    </div>
  );
}
