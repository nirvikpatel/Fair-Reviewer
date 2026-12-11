/**
 * The AI assistant's server half.
 *
 * The graph lives in the user's browser, so the agent loop runs there: the
 * browser sends the conversation, this Worker adds the fixed system prompt and
 * tool definitions (the client cannot change either), calls Workers AI under
 * the daily budget, and returns the model's reply. When the reply asks for a
 * tool, the browser runs it against its local Relate graph and sends the result
 * back in the next request.
 */

import type { BudgetGuard } from "./budget";
import { USD_PER_NEURON } from "./budget";
import { HttpError } from "./http";
// The system prompts and tool definitions, shared with the browser's own-key path.
import { SYSTEM_PROMPTS, TOOL_NAMES, TOOLS, type PromptMode, type ToolName } from "../../shared/agent-spec";

export { SYSTEM_PROMPTS, TOOL_NAMES, TOOLS, type PromptMode };

export function promptMode(body: unknown): PromptMode {
  return isObj(body) && body.mode === "own" ? "own" : "demo";
}

// Neurons per million tokens, from https://developers.cloudflare.com/workers-ai/platform/pricing/
const PRICES: Record<string, { input: number; output: number }> = {
  "@cf/openai/gpt-oss-120b": { input: 31818, output: 68182 },
  "@cf/openai/gpt-oss-20b": { input: 18182, output: 27273 },
  "@cf/zai-org/glm-4.7-flash": { input: 5500, output: 36400 },
  "@cf/meta/llama-4-scout-17b-16e-instruct": { input: 24545, output: 77273 },
};
const FALLBACK_PRICE = { input: 130000, output: 410000 }; // above every listed model: safe upper bound

export const LIMITS = {
  maxBodyBytes: 40_000,
  maxMessages: 40,
  maxUserMessages: 5,
  maxUserChars: 1_000,
  maxAssistantChars: 3_000,
  maxToolChars: 7_000,
  maxToolCallsPerMessage: 6,
  maxToolRoundsPerQuestion: 8,
  maxTotalChars: 36_000,
  maxOutputTokens: 1_600,
};

interface ToolCall {
  id: string;
  type: "function";
  function: { name: ToolName; arguments: string };
}
type Message =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

/**
 * Assistant turns are signed by this Worker when the model produces them, and
 * the signature is checked when the browser sends them back. The browser can
 * therefore replay the model's real turns but cannot write its own, so the
 * endpoint cannot be turned into a general-purpose chatbot with a fake history.
 */
async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
function canonical(content: string, calls: ToolCall[] | undefined): string {
  return JSON.stringify({ c: content, t: (calls || []).map((c) => [c.id, c.function.name, c.function.arguments]) });
}
export async function signTurn(secret: string, content: string, calls: ToolCall[] | undefined): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(canonical(content, calls)));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}
async function verifyTurn(secret: string, content: string, calls: ToolCall[] | undefined, sig: string): Promise<boolean> {
  try {
    const bytes = Uint8Array.from(atob(sig), (ch) => ch.charCodeAt(0));
    return await crypto.subtle.verify("HMAC", await hmacKey(secret), bytes, new TextEncoder().encode(canonical(content, calls)));
  } catch {
    return false;
  }
}

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function bad(message: string): never {
  throw new HttpError(400, "invalid-request", message);
}
const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

/** Validate and normalize the conversation the browser sent. Anything unexpected is rejected. */
export async function parseConversation(body: unknown, secret: string): Promise<Message[]> {
  if (!isObj(body) || !Array.isArray(body.messages)) bad("Expected {messages: [...]}.");
  const raw = body.messages as unknown[];
  if (raw.length === 0 || raw.length > LIMITS.maxMessages) bad("Too many or too few messages.");
  const out: Message[] = [];
  let total = 0;
  let users = 0;
  let roundsSinceUser = 0;
  const pendingToolIds = new Set<string>();
  for (const m of raw) {
    if (!isObj(m) || typeof m.role !== "string") bad("Each message needs a role.");
    if (m.role === "user") {
      if (typeof m.content !== "string" || !m.content.trim()) bad("A user message needs text.");
      if (m.content.length > LIMITS.maxUserChars) bad(`Questions are limited to ${LIMITS.maxUserChars} characters.`);
      if (pendingToolIds.size) bad("Tool results are missing.");
      users += 1;
      roundsSinceUser = 0;
      total += m.content.length;
      out.push({ role: "user", content: m.content });
    } else if (m.role === "assistant") {
      const content = typeof m.content === "string" ? m.content : "";
      if (content.length > LIMITS.maxAssistantChars) bad("Assistant message too long.");
      let calls: ToolCall[] | undefined;
      if (m.tool_calls !== undefined) {
        if (!Array.isArray(m.tool_calls) || m.tool_calls.length > LIMITS.maxToolCallsPerMessage) bad("Bad tool_calls.");
        calls = m.tool_calls.map((c) => {
          if (!isObj(c) || !isObj(c.function) || typeof c.id !== "string" || !ID_RE.test(c.id)) bad("Bad tool call.");
          const name = c.function.name;
          const args = c.function.arguments;
          if (typeof name !== "string" || !(TOOL_NAMES as readonly string[]).includes(name)) bad("Unknown tool.");
          if (typeof args !== "string" || args.length > 2_000) bad("Bad tool arguments.");
          try {
            JSON.parse(args || "{}");
          } catch {
            bad("Tool arguments must be JSON.");
          }
          pendingToolIds.add(c.id);
          return { id: c.id, type: "function", function: { name: name as ToolName, arguments: args } };
        });
        if (calls.length) roundsSinceUser += 1;
        if (roundsSinceUser > LIMITS.maxToolRoundsPerQuestion) bad("Too many tool rounds for one question.");
      }
      if (typeof m.sig !== "string" || m.sig.length > 100 || !(await verifyTurn(secret, content, calls, m.sig))) {
        bad("Assistant turns must be replayed exactly as the server sent them.");
      }
      total += content.length;
      out.push(calls && calls.length ? { role: "assistant", content, tool_calls: calls } : { role: "assistant", content });
    } else if (m.role === "tool") {
      if (typeof m.tool_call_id !== "string" || !pendingToolIds.has(m.tool_call_id)) bad("Unexpected tool result.");
      if (typeof m.content !== "string" || m.content.length > LIMITS.maxToolChars) bad("Tool result too long.");
      let parsed: unknown;
      try {
        parsed = JSON.parse(m.content);
      } catch {
        bad("Tool results must be JSON.");
      }
      if (!isObj(parsed)) bad("Tool results must be JSON objects.");
      pendingToolIds.delete(m.tool_call_id);
      total += m.content.length;
      out.push({ role: "tool", tool_call_id: m.tool_call_id, content: m.content });
    } else {
      bad("Only user, assistant and tool messages are allowed.");
    }
  }
  if (users === 0 || users > LIMITS.maxUserMessages) bad("Too many questions in one conversation; start a new one.");
  if (pendingToolIds.size) bad("Tool results are missing.");
  if (total > LIMITS.maxTotalChars) bad("Conversation is too long; start a new one.");
  const last = out[out.length - 1];
  if (last.role === "assistant") bad("The last message must be a question or a tool result.");
  return out;
}

export interface AgentEnv {
  AI: Ai;
  BUDGET: DurableObjectNamespace<BudgetGuard>;
  AI_MODEL: string;
  AI_FALLBACK_MODEL: string;
  AI_REASONING_EFFORT: string;
  DAILY_BUDGET_USD: string;
  PER_IP_DAILY_AI_CALLS: string;
  PER_IP_DAILY_USD: string;
  AI_ENABLED: string;
  AGENT_SECRET?: string;
}

export function agentSecret(env: AgentEnv): string {
  if (!env.AGENT_SECRET || env.AGENT_SECRET.length < 16) {
    throw new HttpError(503, "not-configured", "The AI assistant is not configured on this server (AGENT_SECRET).");
  }
  return env.AGENT_SECRET;
}

export function visitorLimits(env: AgentEnv) {
  const usd = Number(env.PER_IP_DAILY_USD);
  return {
    calls: Math.max(1, Number(env.PER_IP_DAILY_AI_CALLS) || 150),
    usd: Number.isFinite(usd) && usd > 0 ? Math.min(usd, 1) : 0.3,
  };
}

export function budgetStub(env: AgentEnv) {
  return env.BUDGET.get(env.BUDGET.idFromName("global"));
}

export function capUsd(env: AgentEnv): number {
  const v = Number(env.DAILY_BUDGET_USD);
  // Never allow the cap to be configured above $5/day.
  return Number.isFinite(v) && v > 0 ? Math.min(v, 5) : 5;
}

function estimateNeurons(model: string, payloadBytes: number, maxTokens: number): number {
  const p = PRICES[model] || FALLBACK_PRICE;
  // Upper bound: no tokenizer emits more tokens than bytes, plus room for the chat template.
  const inputTokens = payloadBytes + 1_024;
  return (inputTokens * p.input + maxTokens * p.output) / 1_000_000;
}

function actualNeurons(model: string, usage: unknown): number | null {
  if (!isObj(usage)) return null;
  if (typeof usage.neurons === "number") return usage.neurons;
  const p = PRICES[model];
  if (p && typeof usage.prompt_tokens === "number" && typeof usage.completion_tokens === "number") {
    return (usage.prompt_tokens * p.input + usage.completion_tokens * p.output) / 1_000_000;
  }
  return null;
}

export interface AgentReply {
  message: { content: string; tool_calls: ToolCall[]; sig: string };
  model: string;
  costUsd: number;
  remainingUsd: number;
}

function extractMessage(result: unknown): { content: string; tool_calls: ToolCall[]; usage: unknown } {
  if (!isObj(result)) throw new Error("empty model result");
  const choices = result.choices;
  let content = "";
  let rawCalls: unknown[] = [];
  if (Array.isArray(choices) && isObj(choices[0]) && isObj(choices[0].message)) {
    const msg = choices[0].message;
    content = typeof msg.content === "string" ? msg.content : "";
    rawCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
  } else {
    content = typeof result.response === "string" ? result.response : "";
    rawCalls = Array.isArray(result.tool_calls) ? result.tool_calls : [];
  }
  const tool_calls: ToolCall[] = [];
  for (const c of rawCalls.slice(0, LIMITS.maxToolCallsPerMessage)) {
    if (!isObj(c)) continue;
    const fn = isObj(c.function) ? c.function : c;
    const name = typeof fn.name === "string" ? fn.name : "";
    if (!(TOOL_NAMES as readonly string[]).includes(name)) continue;
    let args = fn.arguments;
    if (isObj(args)) args = JSON.stringify(args);
    if (typeof args !== "string") args = "{}";
    const id = typeof c.id === "string" && ID_RE.test(c.id) ? c.id : `call_${crypto.randomUUID().slice(0, 12)}`;
    tool_calls.push({ id, type: "function", function: { name: name as ToolName, arguments: (args as string).slice(0, 2_000) } });
  }
  return { content: content.slice(0, LIMITS.maxAssistantChars), tool_calls, usage: result.usage };
}

/** One model turn under the budget guard. Falls back to the second model once on a model error. */
export async function runAgentTurn(env: AgentEnv, messages: Message[], ipHash: string, secret: string, mode: PromptMode = "demo"): Promise<AgentReply> {
  if (env.AI_ENABLED !== "true") throw new HttpError(503, "ai-disabled", "The AI assistant is turned off.");
  const models = [env.AI_MODEL, env.AI_FALLBACK_MODEL].filter((m, i, a) => m && a.indexOf(m) === i);
  const budget = budgetStub(env);
  const cap = capUsd(env);
  const limits = visitorLimits(env);

  let lastError: unknown;
  for (const model of models) {
    // Only the gpt-oss models take a reasoning effort.
    const input: Record<string, unknown> = {
      messages: [{ role: "system", content: SYSTEM_PROMPTS[mode] }, ...messages],
      tools: TOOLS,
      max_tokens: LIMITS.maxOutputTokens,
      temperature: 0.2,
    };
    if (model.includes("gpt-oss")) input.reasoning_effort = env.AI_REASONING_EFFORT || "low";
    const payloadBytes = new TextEncoder().encode(JSON.stringify(input)).byteLength;
    const estimate = estimateNeurons(model, payloadBytes, LIMITS.maxOutputTokens);
    const r = await budget.reserve(estimate, cap, ipHash, limits.calls, limits.usd);
    if (!r.ok || !r.reservationId) {
      if (r.reason === "ip-quota") {
        throw new HttpError(429, "ip-quota", "You have reached today's question limit. The rest of the app still works.");
      }
      throw new HttpError(429, "budget", "Today's AI budget is used up. Everything else in the app still works.");
    }
    // A call that throws before producing output is charged a small floor, not the full estimate.
    let charged: number | null = estimate * 0.02;
    try {
      const result = await env.AI.run(model as keyof AiModels, input as never);
      const msg = extractMessage(result);
      charged = actualNeurons(model, msg.usage);
      return {
        message: { content: msg.content, tool_calls: msg.tool_calls, sig: await signTurn(secret, msg.content, msg.tool_calls) },
        model,
        costUsd: Math.round((charged ?? estimate) * USD_PER_NEURON * 1e6) / 1e6,
        remainingUsd: r.remainingUsd,
      };
    } catch (err) {
      lastError = err;
      console.error("model error", model, err instanceof Error ? err.message : String(err));
    } finally {
      await budget.settle(r.reservationId, charged);
    }
  }
  throw new HttpError(502, "model-error", `The AI model did not answer. ${lastError ? "Please try again." : ""}`.trim());
}
