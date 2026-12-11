/**
 * The agent loop. The model runs on Cloudflare Workers AI behind /api/agent, or at the
 * visitor's own provider when they set an API key (providers.ts); either way the tools run
 * here, against the graph in this tab.
 */
import { EvidenceRegistry, TOOL_IMPLS, type ToolContext } from "./tools";
import { newId, record } from "../ledger/ledger";
import { AgentError, ownModelTurn } from "./providers";
import { activeAi, PROVIDERS } from "./settings";

export { AgentError };

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}
/**
 * Assistant turns from Workers AI carry the Worker's signature and must be sent back unchanged.
 * Turns from the visitor's own provider carry no signature, and may carry the provider's own
 * form of the turn (raw) to replay.
 */
export type ChatMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: ToolCall[]; sig?: string; raw?: unknown }
  | { role: "tool"; tool_call_id: string; content: string };

export interface Step {
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  ms: number;
  error?: string;
  touched: string[];
}

export interface Citation {
  ref: string;
  verified: boolean;
  text: string;
  about: string[];
}

export interface AgentAnswer {
  text: string;
  /** The assistant turn exactly as signed, for follow-up questions. */
  turn: ChatMessage | null;
  citations: Citation[];
  model: string;
  costUsd: number;
  remainingUsd: number;
}

const MAX_ROUNDS = 8;
const MAX_TOOL_CHARS = 6_500;

interface ModelReply {
  message: { content: string; tool_calls: ToolCall[]; sig?: string; raw?: unknown };
  model: string;
  costUsd: number;
  remainingUsd: number;
}

/** mode picks one of the two fixed system prompts: the demo conference, or the chair's own committee. */
async function callModel(messages: ChatMessage[], mode: "demo" | "own", signal?: AbortSignal): Promise<ModelReply> {
  const ai = activeAi();
  if (ai.provider !== "cloudflare") {
    const r = await ownModelTurn(ai.provider, ai.key, ai.model, mode, messages, signal);
    // Billed to the visitor's account; the app does not know their price.
    return { message: { content: r.content, tool_calls: r.tool_calls, raw: r.raw }, model: `${PROVIDERS[ai.provider].label} · ${r.model}`, costUsd: 0, remainingUsd: 0 };
  }
  const res = await fetch("/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, mode }),
    signal,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) {
    throw new AgentError(body?.error?.code || `http-${res.status}`, body?.error?.message || "The AI service is not reachable.");
  }
  return body as ModelReply;
}

function compact(value: unknown): string {
  let s = JSON.stringify(value);
  if (s.length <= MAX_TOOL_CHARS) return s;
  // Trim long arrays until the result fits, keeping evidence ids intact.
  const trimmed = JSON.parse(s, (_k, v) => (Array.isArray(v) && v.length > 4 ? v.slice(0, 4) : v));
  s = JSON.stringify(trimmed);
  return s.length <= MAX_TOOL_CHARS ? s : s.slice(0, MAX_TOOL_CHARS - 20) + '..."truncated"}';
}

/** Citation groups like [E3], [E3, E7], [E3; E7], [E3 and E7] or [E2-E5] (any dash). */
export const CITATION_RE = /\[(E\d+(?:\s*(?:,|;|and|&|[-\u2010-\u2015])\s*E?\d+)*)\]/g;

export function expandCitation(group: string): string[] {
  const out: string[] = [];
  for (const part of group.split(/\s*(?:,|;|\band\b|&)\s*/)) {
    const m = part.trim().match(/^E?(\d+)\s*(?:[-\u2010-\u2015]\s*E?(\d+))?$/);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    // Expand short ranges only; a huge range is kept as its two ends, not as dozens of ids.
    if (Math.abs(b - a) <= 10) for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.push(`E${i}`);
    else out.push(`E${a}`, `E${b}`);
  }
  return [...new Set(out)];
}

/** A bare evidence id outside brackets, e.g. "(evidence E6)". */
export const BARE_RE = /(?<![\w[,\-\u2010-\u2015])E\d{1,3}\b(?![\]\w])/g;

export function citedRefs(text: string): string[] {
  const refs = new Set<string>();
  for (const m of text.matchAll(CITATION_RE)) for (const r of expandCitation(m[1])) refs.add(r);
  for (const m of text.replace(CITATION_RE, " ").matchAll(BARE_RE)) refs.add(m[0]);
  return [...refs];
}

export async function ask(
  question: string,
  history: ChatMessage[],
  ctx: Omit<ToolContext, "evidence">,
  evidence: EvidenceRegistry,
  onStep: (steps: Step[]) => void,
  signal?: AbortSignal,
): Promise<{ answer: AgentAnswer; messages: ChatMessage[]; steps: Step[] }> {
  const messages: ChatMessage[] = [...history, { role: "user", content: question }];
  const steps: Step[] = [];
  const toolCtx: ToolContext = { ...ctx, evidence };
  let cost = 0;

  for (let round = 0; round <= MAX_ROUNDS; round++) {
    const reply = await callModel(messages, ctx.base.mode, signal);
    cost += reply.costUsd || 0;
    const calls = reply.message.tool_calls || [];
    if (!calls.length || round === MAX_ROUNDS) {
      const raw = reply.message.content || "";
      // Display text only (the signed turn keeps the raw content). Some models cite with
      // full-width brackets (【E1】) or put zero-width spaces inside them; show both as [E1].
      // The UI font has no math signs, so show ≈ ≥ ≤ as plain ASCII.
      const text = raw
        .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
        .replace(/[\u3010\uFF3B\u3014]/g, "[")
        .replace(/[\u3011\uFF3D\u3015]/g, "]")
        .replace(/\u2248/g, "~")
        .replace(/\u2265/g, ">=")
        .replace(/\u2264/g, "<=")
        .trim() || "I could not find an answer in the graph.";
      // A turn that still asked for tools cannot be replayed without its results.
      const turn: ChatMessage | null = calls.length ? null : { role: "assistant", content: raw, sig: reply.message.sig, raw: reply.message.raw };
      if (turn) messages.push(turn);
      const citations: Citation[] = [];
      for (const ref of citedRefs(text)) {
        const ev = evidence.items.get(ref);
        let verified = false;
        if (ev) {
          try {
            verified = await ev.check();
          } catch {
            verified = false;
          }
        }
        citations.push({ ref, verified, text: ev?.text || "This evidence id was never returned by a tool.", about: ev?.about || [] });
      }
      const answer: AgentAnswer = { text, turn, citations, model: reply.model, costUsd: cost, remainingUsd: reply.remainingUsd };
      await record({
        type: "agent",
        id: newId("RUN"),
        question,
        answer: text,
        model: reply.model,
        at: new Date().toISOString(),
        costUsd: Math.round(cost * 1e6) / 1e6,
        steps: steps.map((s) => ({ tool: s.tool, args: JSON.stringify(s.args), touched: s.touched })),
        citations: citations.map((c) => ({ ref: c.ref, text: c.text, verified: c.verified, about: c.about })),
      }).catch(() => undefined);
      return { answer, messages, steps };
    }

    messages.push({ role: "assistant", content: reply.message.content || "", tool_calls: calls, sig: reply.message.sig, raw: reply.message.raw });
    for (const call of calls) {
      const t0 = performance.now();
      let args: Record<string, unknown> = {};
      let content: string;
      const step: Step = { tool: call.function.name, args, summary: "", ms: 0, touched: [] };
      try {
        args = JSON.parse(call.function.arguments || "{}");
        step.args = args;
        const impl = TOOL_IMPLS[call.function.name];
        if (!impl) throw new Error(`Unknown tool ${call.function.name}`);
        const out = await impl(toolCtx, args);
        step.summary = out.summary;
        step.touched = out.touched;
        content = compact(out.result);
      } catch (err) {
        step.error = err instanceof Error ? err.message : String(err);
        step.summary = "error";
        content = JSON.stringify({ error: step.error });
      }
      step.ms = Math.round(performance.now() - t0);
      steps.push(step);
      onStep([...steps]);
      messages.push({ role: "tool", tool_call_id: call.id, content });
    }
  }
  throw new AgentError("rounds", "The assistant took too many steps.");
}
