/**
 * Fair Reviewer API (Cloudflare Worker).
 *
 * Static files (the app, the Relate WASM engine, the demo graph) are served by
 * Workers Static Assets with the security headers in app/public/_headers.
 * This Worker only handles /api/*:
 *
 *   GET  /api/status                  AI on/off, model, today's budget
 *   POST /api/agent                   one assistant turn (budgeted, rate limited)
 *   POST /api/embed                   embeddings for a live-added reviewer (budgeted)
 *   GET  /api/openalex/authors?q=     OpenAlex author search (cached, rate limited)
 *   GET  /api/openalex/works?author=  an author's 2019-2026 works (cached, rate limited)
 */

import { capUsd, budgetStub, parseConversation, runAgentTurn, LIMITS, type AgentEnv } from "./agent";
import { USD_PER_NEURON } from "./budget";
import { HttpError, assertSameOrigin, errorResponse, ipKey, json, readJson } from "./http";
import { authorWorks, searchAuthors, type OpenAlexEnv } from "./openalex";

export { BudgetGuard } from "./budget";

interface Env extends AgentEnv, OpenAlexEnv {
  ASSETS: Fetcher;
  AGENT_LIMITER: RateLimit;
  LOOKUP_LIMITER: RateLimit;
  IP_SALT?: string;
}

const EMBED_MODEL = "@cf/baai/bge-small-en-v1.5";
const EMBED_NEURONS_PER_M = 1841;

async function limit(limiter: RateLimit, key: string): Promise<void> {
  const { success } = await limiter.limit({ key });
  if (!success) throw new HttpError(429, "rate-limited", "Too many requests. Wait a minute and try again.");
}

async function handleEmbed(request: Request, env: Env, ip: string): Promise<Response> {
  const body = await readJson(request, 12_000);
  const texts = (body as { texts?: unknown }).texts;
  if (!Array.isArray(texts) || texts.length === 0 || texts.length > 4 ||
      !texts.every((t) => typeof t === "string" && t.length > 0 && t.length <= 2_000)) {
    throw new HttpError(400, "invalid-request", "Send {texts: [1 to 4 strings of up to 2000 characters]}.");
  }
  const bytes = texts.reduce((n: number, t: string) => n + new TextEncoder().encode(t).byteLength, 0);
  const estimate = ((bytes + 256 * texts.length) * EMBED_NEURONS_PER_M) / 1_000_000 + 0.01;
  const budget = budgetStub(env);
  const r = await budget.reserve(estimate, capUsd(env), ip, Math.max(1, Number(env.PER_IP_DAILY_AI_CALLS) || 150));
  if (!r.ok || !r.reservationId) throw new HttpError(429, "budget", "Today's AI budget is used up.");
  try {
    const result = (await env.AI.run(EMBED_MODEL, { text: texts as string[] })) as { data?: number[][] };
    const vectors = (result.data || []).map((v) => {
      const n = Math.hypot(...v) || 1;
      return v.map((x) => Math.round((x / n) * 10_000) / 10_000);
    });
    return json({ model: EMBED_MODEL, vectors });
  } finally {
    await budget.settle(r.reservationId, null);
  }
}

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/status" && method === "GET") {
    const status = await budgetStub(env).status(capUsd(env));
    return json({
      ai: {
        enabled: env.AI_ENABLED === "true",
        model: env.AI_MODEL,
        fallbackModel: env.AI_FALLBACK_MODEL,
        budget: status,
        usdPerNeuron: USD_PER_NEURON,
        limits: { questionChars: LIMITS.maxUserChars, toolRounds: LIMITS.maxToolRoundsPerQuestion },
      },
      openalex: { apiKey: Boolean(env.OPENALEX_API_KEY) },
    });
  }

  if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
  assertSameOrigin(request);
  const ip = await ipKey(request, env.IP_SALT || "fair-reviewer");

  if (path === "/api/agent") {
    if (method !== "POST") throw new HttpError(405, "method", "Use POST.");
    await limit(env.AGENT_LIMITER, `agent:${ip}`);
    const messages = parseConversation(await readJson(request, LIMITS.maxBodyBytes));
    return json(await runAgentTurn(env, messages, ip));
  }
  if (path === "/api/embed") {
    if (method !== "POST") throw new HttpError(405, "method", "Use POST.");
    await limit(env.LOOKUP_LIMITER, `embed:${ip}`);
    return handleEmbed(request, env, ip);
  }
  if (path === "/api/openalex/authors" && method === "GET") {
    await limit(env.LOOKUP_LIMITER, `oa:${ip}`);
    return searchAuthors(env, url, ctx);
  }
  if (path === "/api/openalex/works" && method === "GET") {
    await limit(env.LOOKUP_LIMITER, `oa:${ip}`);
    return authorWorks(env, url, ctx);
  }
  throw new HttpError(404, "not-found", "No such endpoint.");
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    try {
      return await route(request, env, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  },
} satisfies ExportedHandler<Env>;
