/**
 * "Ask the graph" with the visitor's own API key: the browser calls the provider directly.
 *
 * The key goes only to the provider's API, never to Fair Reviewer's server. Each call sends the
 * same fixed system prompt and tool definitions as the Worker does for Workers AI
 * (shared/agent-spec.ts), so the model has the same instructions and the same eight tools, and
 * the tools still run here against the graph in this tab. Three request formats are covered:
 * OpenAI chat completions (OpenAI and OpenRouter), Anthropic Messages, and the Gemini
 * Interactions API (with store: false, so Google keeps no copy of the conversation).
 */
import { SYSTEM_PROMPTS, TOOLS, type PromptMode } from "../../../shared/agent-spec";
import type { ChatMessage, ToolCall } from "./run";
import { PROVIDERS, type OwnProvider } from "./settings";

export class AgentError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export interface ProviderReply {
  content: string;
  tool_calls: ToolCall[];
  /** The provider's own form of the turn (Gemini steps, Anthropic blocks), replayed unchanged next time. */
  raw?: unknown;
  model: string;
}

const TIMEOUT_MS = 120_000;
type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === "object" && x !== null && !Array.isArray(x);
const newCallId = () => `call_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const t = AbortSignal.timeout(TIMEOUT_MS);
  return signal && "any" in AbortSignal ? AbortSignal.any([signal, t]) : t;
}

/** The provider's error message, from any of the shapes they use. */
function errorText(body: unknown): string {
  const first = Array.isArray(body) ? body[0] : body;
  const e = isObj(first) ? first.error : undefined;
  const msg = isObj(e) ? e.message : typeof e === "string" ? e : isObj(first) ? first.message : "";
  return typeof msg === "string" ? msg.replace(/\s+/g, " ").trim().slice(0, 240) : "";
}

async function call(provider: OwnProvider, url: string, init: RequestInit, signal?: AbortSignal, model?: string): Promise<Json> {
  const label = PROVIDERS[provider].label;
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: withTimeout(signal), credentials: "omit", referrerPolicy: "no-referrer" });
  } catch (err) {
    if (signal?.aborted) throw err;
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    throw new AgentError("provider-network", timedOut ? `${label} did not answer within ${TIMEOUT_MS / 1000} seconds.` : `Could not reach ${label}. Check the connection.`);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = errorText(body);
    const tail = msg ? ` ${label} said: "${msg}"` : "";
    // Google answers a wrong key with 400 "API key not valid".
    if (res.status === 401 || res.status === 403 || (res.status === 400 && /api key/i.test(msg))) {
      throw new AgentError("provider-key", `${label} did not accept the API key.${tail}`);
    }
    if (res.status === 404) throw new AgentError("provider-model", `${label} could not find${model ? ` the model "${model}"` : " that"}.${tail}`);
    if (res.status === 429) throw new AgentError("provider-quota", `${label} says the key has reached its rate limit or quota.${tail}`);
    throw new AgentError("provider-error", `${label} returned an error (${res.status}).${tail}`);
  }
  if (!isObj(body)) throw new AgentError("provider-error", `${label} sent an answer this app cannot read.`);
  return body;
}

const parseArgs = (s: string): Json => {
  try {
    const v = JSON.parse(s || "{}");
    return isObj(v) ? v : {};
  } catch {
    return {};
  }
};
const argsText = (a: unknown) => (typeof a === "string" ? a : JSON.stringify(a ?? {})).slice(0, 2_000);

// OpenAI chat completions: OpenAI and OpenRouter.

const OPENAI_BASE: Partial<Record<OwnProvider, string>> = {
  openai: "https://api.openai.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
};

function toOpenAi(m: ChatMessage): Json {
  if (m.role === "user") return { role: "user", content: m.content };
  if (m.role === "tool") return { role: "tool", tool_call_id: m.tool_call_id, content: m.content };
  // An empty string rather than null: some OpenAI-compatible servers accept only strings.
  return m.tool_calls?.length ? { role: "assistant", content: m.content || "", tool_calls: m.tool_calls } : { role: "assistant", content: m.content };
}

async function openAiTurn(provider: OwnProvider, key: string, model: string, system: string, messages: ChatMessage[], signal?: AbortSignal): Promise<ProviderReply> {
  const body = { model, messages: [{ role: "system", content: system }, ...messages.map(toOpenAi)], tools: TOOLS };
  const res = await call(provider, `${OPENAI_BASE[provider]}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, signal, model);
  const choice = Array.isArray(res.choices) ? res.choices[0] : undefined;
  const msg = isObj(choice) && isObj(choice.message) ? choice.message : null;
  if (!msg) throw new AgentError("provider-error", `${PROVIDERS[provider].label} returned no answer.${errorText(res) ? ` ${errorText(res)}` : ""}`);
  const content = typeof msg.content === "string"
    ? msg.content
    : Array.isArray(msg.content) ? msg.content.map((p) => (isObj(p) && typeof p.text === "string" ? p.text : "")).join("") : "";
  const tool_calls: ToolCall[] = (Array.isArray(msg.tool_calls) ? msg.tool_calls : []).flatMap((c) => {
    const fn = isObj(c) && isObj(c.function) ? c.function : null;
    if (!fn || typeof fn.name !== "string") return [];
    return [{ id: isObj(c) && typeof c.id === "string" && c.id ? c.id : newCallId(), type: "function" as const, function: { name: fn.name, arguments: argsText(fn.arguments) } }];
  });
  return { content, tool_calls, model: typeof res.model === "string" ? res.model : model };
}

// Anthropic Messages.

const ANTHROPIC_HEADERS = (key: string) => ({
  "x-api-key": key,
  "anthropic-version": "2023-06-01",
  // Anthropic's opt-in for calls from a browser: the key is the visitor's own, in their own browser.
  "anthropic-dangerous-direct-browser-access": "true",
});

function toAnthropic(messages: ChatMessage[]): Json[] {
  const out: Json[] = [];
  for (const m of messages) {
    if (m.role === "user") out.push({ role: "user", content: m.content });
    else if (m.role === "assistant") {
      let blocks = Array.isArray(m.raw) ? (m.raw as unknown[]) : [
        ...(m.content ? [{ type: "text", text: m.content }] : []),
        ...(m.tool_calls || []).map((c) => ({ type: "tool_use", id: c.id, name: c.function.name, input: parseArgs(c.function.arguments) })),
      ];
      if (!blocks.length) blocks = [{ type: "text", text: m.content || "(no answer)" }];
      out.push({ role: "assistant", content: blocks });
    } else {
      // Results of one turn's tool calls go back together, in one user message.
      const block = { type: "tool_result", tool_use_id: m.tool_call_id, content: m.content };
      const last = out[out.length - 1];
      if (last?.role === "user" && Array.isArray(last.content)) (last.content as unknown[]).push(block);
      else out.push({ role: "user", content: [block] });
    }
  }
  return out;
}

async function anthropicTurn(key: string, model: string, system: string, messages: ChatMessage[], signal?: AbortSignal): Promise<ProviderReply> {
  const body = {
    model,
    max_tokens: 4096,
    system,
    tools: TOOLS.map((t) => ({ name: t.function.name, description: t.function.description, input_schema: t.function.parameters })),
    messages: toAnthropic(messages),
  };
  const res = await call("anthropic", "https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { ...ANTHROPIC_HEADERS(key), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, signal, model);
  const blocks = Array.isArray(res.content) ? res.content.filter(isObj) : [];
  const content = blocks.filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text as string).join("\n");
  const tool_calls: ToolCall[] = blocks
    .filter((b) => b.type === "tool_use" && typeof b.name === "string")
    .map((b) => ({ id: typeof b.id === "string" ? b.id : newCallId(), type: "function" as const, function: { name: b.name as string, arguments: argsText(b.input) } }));
  return { content, tool_calls, raw: blocks, model: typeof res.model === "string" ? res.model : model };
}

// Gemini Interactions API, stateless (store: false): the full history goes with every call, and
// the model's own steps (thoughts carry signatures) go back exactly as they arrived.

function geminiTools() {
  return TOOLS.map((t) => {
    const p = t.function.parameters as { properties?: Json };
    const hasArgs = p.properties && Object.keys(p.properties).length > 0;
    return { type: "function", name: t.function.name, description: t.function.description, ...(hasArgs ? { parameters: t.function.parameters } : {}) };
  });
}

function toGemini(messages: ChatMessage[]): Json[] {
  const names = new Map<string, string>();
  const out: Json[] = [];
  for (const m of messages) {
    if (m.role === "user") out.push({ type: "user_input", content: [{ type: "text", text: m.content }] });
    else if (m.role === "assistant") {
      for (const c of m.tool_calls || []) names.set(c.id, c.function.name);
      if (Array.isArray(m.raw)) out.push(...(m.raw as Json[]));
      else {
        if (m.content) out.push({ type: "model_output", content: [{ type: "text", text: m.content }] });
        for (const c of m.tool_calls || []) out.push({ type: "function_call", id: c.id, name: c.function.name, arguments: parseArgs(c.function.arguments) });
      }
    } else {
      out.push({ type: "function_result", name: names.get(m.tool_call_id) || "", call_id: m.tool_call_id, result: [{ type: "text", text: m.content }] });
    }
  }
  return out;
}

async function geminiTurn(key: string, model: string, system: string, messages: ChatMessage[], signal?: AbortSignal): Promise<ProviderReply> {
  const body = { model, store: false, system_instruction: system, input: toGemini(messages), tools: geminiTools() };
  const res = await call("gemini", "https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, signal, model);
  const steps = Array.isArray(res.steps) ? res.steps.filter(isObj) : [];
  let content = steps
    .filter((s) => s.type === "model_output")
    .flatMap((s) => (Array.isArray(s.content) ? s.content : []))
    .map((c) => (isObj(c) && c.type === "text" && typeof c.text === "string" ? c.text : ""))
    .join("");
  if (!content && typeof res.output_text === "string") content = res.output_text;
  const tool_calls: ToolCall[] = steps
    .filter((s) => s.type === "function_call" && typeof s.name === "string")
    .map((s) => ({ id: typeof s.id === "string" && s.id ? s.id : newCallId(), type: "function" as const, function: { name: s.name as string, arguments: argsText(s.arguments) } }));
  // Replayed steps must name the same call ids the results use.
  const raw = steps.map((s, i) => (s.type === "function_call" && !s.id ? { ...s, id: tool_calls[steps.slice(0, i).filter((x) => x.type === "function_call").length]?.id } : s));
  return { content, tool_calls, raw, model: typeof res.model === "string" ? res.model : model };
}

/** One model turn at the visitor's own provider, with Fair Reviewer's fixed prompt and tools. */
export function ownModelTurn(provider: OwnProvider, key: string, model: string, mode: PromptMode, messages: ChatMessage[], signal?: AbortSignal): Promise<ProviderReply> {
  const system = SYSTEM_PROMPTS[mode];
  if (provider === "anthropic") return anthropicTurn(key, model, system, messages, signal);
  if (provider === "gemini") return geminiTurn(key, model, system, messages, signal);
  return openAiTurn(provider, key, model, system, messages, signal);
}

const SKIP_OPENAI = /(audio|realtime|transcribe|tts|whisper|image|dall-e|sora|search|instruct|embedding|moderation|computer-use|codex|davinci|babbage)/i;

/**
 * Check the key by listing the models it can use, newest first (chat models that can call tools,
 * where the provider says so). Throws AgentError("provider-key", …) when the key is refused.
 */
export async function listModels(provider: OwnProvider, key: string, signal?: AbortSignal): Promise<string[]> {
  const byNewest = (rows: { id: string; t: number }[]) => rows.sort((a, b) => b.t - a.t).map((r) => r.id);
  if (provider === "openai") {
    const res = await call(provider, "https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${key}` } }, signal);
    const rows = (Array.isArray(res.data) ? res.data.filter(isObj) : [])
      .map((m) => ({ id: String(m.id || ""), t: Number(m.created) || 0 }))
      .filter((m) => /^(gpt-|o\d|chatgpt-)/.test(m.id) && !SKIP_OPENAI.test(m.id));
    return byNewest(rows);
  }
  if (provider === "anthropic") {
    const res = await call(provider, "https://api.anthropic.com/v1/models?limit=100", { headers: ANTHROPIC_HEADERS(key) }, signal);
    const rows = (Array.isArray(res.data) ? res.data.filter(isObj) : []).map((m) => ({ id: String(m.id || ""), t: Date.parse(String(m.created_at || "")) || 0 }));
    return byNewest(rows.filter((m) => m.id));
  }
  if (provider === "gemini") {
    const res = await call(provider, "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", { headers: { "x-goog-api-key": key } }, signal);
    return (Array.isArray(res.models) ? res.models.filter(isObj) : [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => String(m.name || "").replace(/^models\//, ""))
      .filter((id) => /gemini/.test(id) && !/(embedding|image|tts|audio|live)/i.test(id));
  }
  // OpenRouter lists models without a key, so check the key on its own first.
  await call(provider, "https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${key}` } }, signal);
  const res = await call(provider, "https://openrouter.ai/api/v1/models?supported_parameters=tools", {}, signal);
  const rows = (Array.isArray(res.data) ? res.data.filter(isObj) : []).map((m) => ({ id: String(m.id || ""), t: Number(m.created) || 0 }));
  return byNewest(rows.filter((m) => m.id));
}
