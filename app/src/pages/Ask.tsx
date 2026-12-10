import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle, Bot, CheckCircle2, CircleSlash, Footprints, Play, RotateCcw, Send, ShieldCheck, Sparkles, User, Wrench, XCircle,
} from "lucide-react";
import { useReady } from "../state/data";
import { Badge, Callout, Card, CardTitle, cx, PageHeader, Spinner } from "../components/ui";
import { ask, AgentError, BARE_RE, CITATION_RE, expandCitation, type AgentAnswer, type ChatMessage, type Step } from "../agent/run";
import { EvidenceRegistry, TOOL_IMPLS, TOOL_LABELS } from "../agent/tools";

interface Turn {
  question: string;
  steps: Step[];
  answer?: AgentAnswer;
  error?: { code: string; message: string };
}

interface Status {
  ai: { enabled: boolean; model: string; budget: { capUsd: number; spentUsd: number; remainingUsd: number; reservedUsd: number } };
  openalex: { apiKey: boolean };
}

const SUGGESTIONS = [
  "Is there a collusion ring on the program committee? Explain the evidence.",
  "Who should review S-05, and which strong matches were kept off it?",
  "Why can't Teodor Lind review S-33?",
  "Which reviewers from round one had a conflict on S-12?",
  "How is Rowan Vale connected to Sana Okoro?",
];

/** Renders the answer: paragraphs, bullets, **bold**, and citation chips. */
function AnswerText({ text, citations, onCite }: { text: string; citations: AgentAnswer["citations"]; onCite: (ref: string) => void }) {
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
                "mx-0.5 inline-flex translate-y-[-1px] items-center gap-0.5 rounded-md px-1.5 py-px align-middle text-[11px] font-semibold",
                c?.verified ? "bg-fair-500/15 text-fair-300 ring-1 ring-inset ring-fair-400/30" : "bg-hard-500/15 text-hard-300 ring-1 ring-inset ring-hard-400/30",
              )}
            >
              {c?.verified ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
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
  return <div className="prose-answer text-[14.5px] leading-relaxed text-slate-200">{blocks}</div>;
}

function Steps({ steps, running }: { steps: Step[]; running: boolean }) {
  if (!steps.length && !running) return null;
  return (
    <ol className="space-y-1.5 border-l border-white/10 pl-4">
      {steps.map((s, i) => (
        <li key={i} className="relative text-[12.5px]">
          <span className="absolute -left-[21px] top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-brand-400" />
          <span className="font-medium text-brand-300">{TOOL_LABELS[s.tool] || s.tool}</span>
          {Object.entries(s.args).some(([k, v]) => k && v !== "" && !(typeof v === "object" && v && !Object.keys(v).length)) && (
            <span className="ml-1.5 font-mono text-[11.5px] text-slate-500">
              {Object.entries(s.args).filter(([k]) => k).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join(", ")}
            </span>
          )}
          <span className={cx("ml-2", s.error ? "text-hard-300" : "text-slate-400")}>→ {s.error || s.summary}</span>
          <span className="ml-1.5 text-slate-600">{s.ms} ms</span>
        </li>
      ))}
      {running && (
        <li className="relative flex items-center gap-2 text-[12.5px] text-slate-400">
          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 animate-pulse-soft rounded-full bg-slate-500" />
          <Spinner size={12} /> thinking…
        </li>
      )}
    </ol>
  );
}

function ToolRunner() {
  const { base, analysis, policy } = useReady();
  const [tool, setTool] = useState("check_conflict");
  const [args, setArgs] = useState('{"reviewer_id": "SYN-P3", "submission_id": "S-33"}');
  const [out, setOut] = useState<string>("");
  const examples: Record<string, string> = {
    find_entity: '{"query": "Rowan Vale"}',
    next_hops: '{"node_id": "SYN-P1", "rel_type": "BID"}',
    check_conflict: '{"reviewer_id": "SYN-P3", "submission_id": "S-33"}',
    connection_path: '{"from_id": "SYN-P1", "to_id": "SYN-P4"}',
    suggest_reviewers: '{"submission_id": "S-05"}',
    ring_report: "{}",
    paper_overview: '{"submission_id": "S-33"}',
  };
  const run = async () => {
    try {
      const evidence = new EvidenceRegistry();
      const res = await TOOL_IMPLS[tool]({ base, analysis, policy, evidence }, JSON.parse(args || "{}"));
      setOut(JSON.stringify(res.result, null, 2));
    } catch (e) {
      setOut(`Error: ${(e as Error).message}`);
    }
  };
  return (
    <Card>
      <CardTitle icon={<Wrench size={16} />}>Run a tool yourself (no AI)</CardTitle>
      <p className="-mt-2 mb-3 text-[13px] text-slate-400">These are the exact tools the assistant calls. They run on the graph in this tab and return evidence ids.</p>
      <div className="flex flex-col gap-2">
        <select className="input" value={tool} onChange={(e) => { setTool(e.target.value); setArgs(examples[e.target.value]); }}>
          {Object.keys(TOOL_IMPLS).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <input className="input font-mono text-[12.5px]" value={args} onChange={(e) => setArgs(e.target.value)} />
        <button className="btn-primary self-start" onClick={run}><Play size={14} /> Run</button>
      </div>
      {out && <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-black/40 p-3 font-mono text-[11.5px] leading-relaxed text-slate-300">{out}</pre>}
    </Card>
  );
}

export default function Ask() {
  const { base, analysis, policy } = useReady();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const registry = useRef(new EvidenceRegistry());
  const endRef = useRef<HTMLDivElement>(null);

  const loadStatus = () => fetch("/api/status").then((r) => (r.ok ? r.json() : null)).then(setStatus).catch(() => setStatus(null));
  useEffect(() => { loadStatus(); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns]);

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
      // Keep only questions and the signed final answers; drop older pairs to stay small.
      setHistory((h): ChatMessage[] => (answer.turn ? [...h, { role: "user" as const, content: question }, answer.turn].slice(-6) : h));
    } catch (e) {
      const err = e instanceof AgentError ? { code: e.code, message: e.message } : { code: "error", message: (e as Error).message };
      setTurns((t) => t.map((x, i) => (i === idx ? { ...x, error: err } : x)));
    } finally {
      setRunning(false);
      loadStatus();
    }
  };

  const reset = () => {
    setTurns([]);
    setHistory([]);
    registry.current = new EvidenceRegistry();
  };

  const focused = useMemo(() => (focus ? registry.current.items.get(focus) : undefined), [focus, turns]);
  const aiOff = status && !status.ai.enabled;

  return (
    <div className="fade-up">
      <PageHeader
        eyebrow="AI assistant · Cloudflare Workers AI"
        title="Ask the graph"
        actions={turns.length > 0 && <button className="btn-ghost" onClick={reset}><RotateCcw size={14} /> New conversation</button>}
      >
        The assistant can only learn about people and papers by calling tools that walk this graph. Every fact it states must cite an evidence id,
        and the app re-runs a Cypher check for each one: <span className="text-fair-300">green</span> means the graph confirms it,{" "}
        <span className="text-hard-300">red</span> means it does not.
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          {turns.length === 0 && (
            <Card>
              <CardTitle icon={<Sparkles size={16} />}>Try one of these</CardTitle>
              <div className="grid gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="rounded-xl border border-white/[0.07] bg-ink-900/60 px-3.5 py-3 text-left text-[13.5px] text-slate-200 transition-colors hover:border-brand-400/40 hover:bg-brand-500/[0.06]" onClick={() => submit(s)} disabled={running || Boolean(aiOff)}>
                    {s}
                  </button>
                ))}
              </div>
            </Card>
          )}

          {turns.map((t, i) => (
            <Fragment key={i}>
              <div className="flex justify-end">
                <div className="flex max-w-[85%] items-start gap-2 rounded-2xl rounded-tr-md bg-brand-500/20 px-4 py-2.5 text-[14.5px] text-white ring-1 ring-inset ring-brand-400/25">
                  <User size={15} className="mt-0.5 shrink-0 text-brand-300" /> {t.question}
                </div>
              </div>
              <div className="card card-pad">
                <div className="mb-3 flex items-center gap-2 text-[13px] text-slate-400">
                  <Bot size={15} className="text-fair-300" /> Assistant
                  {t.answer && <span className="ml-auto text-[11.5px] text-slate-500">{t.answer.model.replace("@cf/", "")} · ${t.answer.costUsd.toFixed(4)}</span>}
                </div>
                {(t.steps.length > 0 || (running && i === turns.length - 1 && !t.answer && !t.error)) && (
                  <div className="mb-4">
                    <div className="label mb-2 flex items-center gap-1.5"><Footprints size={12} /> Graph walk</div>
                    <Steps steps={t.steps} running={running && i === turns.length - 1 && !t.answer && !t.error} />
                  </div>
                )}
                {t.answer && (
                  <>
                    <AnswerText text={t.answer.text} citations={t.answer.citations} onCite={setFocus} />
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3 text-[12.5px]">
                      {t.answer.citations.length === 0 ? (
                        <Badge tone="soft"><CircleSlash size={11} /> No citations in this answer</Badge>
                      ) : t.answer.citations.every((c) => c.verified) ? (
                        <Badge tone="fair"><ShieldCheck size={11} /> All {t.answer.citations.length} citations re-checked against the graph</Badge>
                      ) : (
                        <Badge tone="hard"><AlertTriangle size={11} /> {t.answer.citations.filter((c) => !c.verified).length} citation(s) not confirmed by the graph</Badge>
                      )}
                      <span className="text-slate-500">Saved to the audit log.</span>
                    </div>
                  </>
                )}
                {t.error && (
                  <Callout tone={t.error.code === "budget" || t.error.code === "ip-quota" ? "soft" : "hard"} title="The assistant could not answer">
                    {t.error.message} The rest of the app works without AI, and you can run the same tools yourself on the right.
                  </Callout>
                )}
              </div>
            </Fragment>
          ))}
          <div ref={endRef} />

          <form className="card sticky bottom-0 flex gap-2 p-3" onSubmit={(e) => { e.preventDefault(); submit(input); }}>
            <input className="input" placeholder={aiOff ? "The AI assistant is turned off" : "Ask about a reviewer, a paper, a conflict or the ring"} value={input} maxLength={1000} onChange={(e) => setInput(e.target.value)} disabled={running || Boolean(aiOff)} />
            <button className="btn-primary shrink-0" disabled={running || !input.trim() || Boolean(aiOff)}>
              {running ? <Spinner size={14} /> : <Send size={14} />} Ask
            </button>
          </form>
        </div>

        <div className="space-y-6">
          <Card>
            <CardTitle icon={<ShieldCheck size={16} />}>Evidence</CardTitle>
            {focused ? (
              <div className="space-y-2 text-[13.5px]">
                <div className="font-mono text-[12px] text-brand-300">{focused.id}</div>
                <p className="text-slate-200">{focused.text}</p>
                <p className="text-[12px] text-slate-500">About: {focused.about.map((a) => base.people.get(a)?.name || a).join(", ")}</p>
              </div>
            ) : (
              <p className="text-[13px] text-slate-400">Click a citation chip to see the fact behind it.</p>
            )}
          </Card>
          <Card>
            <CardTitle icon={<Bot size={16} />}>Model and budget</CardTitle>
            {status ? (
              <div className="space-y-2 text-[13px] text-slate-300">
                <div>Model: <span className="font-mono text-[12px] text-white">{status.ai.model}</span></div>
                <div>
                  Today: ${status.ai.budget.spentUsd.toFixed(3)} spent of a hard ${status.ai.budget.capUsd.toFixed(2)} daily cap
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full bg-fair-400" style={{ width: `${Math.min(100, ((status.ai.budget.spentUsd + status.ai.budget.reservedUsd) / status.ai.budget.capUsd) * 100)}%` }} />
                </div>
                <p className="text-[12px] text-slate-500">The Worker reserves the worst-case cost before every call and refuses calls that could pass the cap.</p>
              </div>
            ) : (
              <p className="text-[13px] text-slate-400">Status unavailable (running without the Cloudflare Worker).</p>
            )}
          </Card>
          <ToolRunner />
        </div>
      </div>
    </div>
  );
}
