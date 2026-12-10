/**
 * A narrow, cached proxy to OpenAlex for the "add a real reviewer" feature.
 *
 * Only two request shapes are allowed, inputs are validated, responses are
 * trimmed to the fields the app uses, and results are cached for a day. If the
 * OPENALEX_API_KEY secret is set it is sent upstream; it never reaches the browser.
 */

import { HttpError, json } from "./http";

const BASE = "https://api.openalex.org";
const NAME_RE = /^[\p{L}\p{M} .'\-]{2,80}$/u;
const AUTHOR_RE = /^A\d{4,12}$/;
const CACHE_TTL = 86_400;

export interface OpenAlexEnv {
  OPENALEX_API_KEY?: string;
}

const short = (id: unknown) => (typeof id === "string" ? id.split("/").pop() || "" : "");
const text = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/<[^>]+>/g, "").slice(0, max) : "");

async function upstream(env: OpenAlexEnv, path: string, params: Record<string, string>, ctx: ExecutionContext) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return (await hit.json()) as Record<string, unknown>;

  const headers: Record<string, string> = {
    "User-Agent": "FairReviewer/1.0 (+https://github.com/nirvikpatel/Fair-Reviewer)",
    Accept: "application/json",
  };
  if (env.OPENALEX_API_KEY) headers.Authorization = `Bearer ${env.OPENALEX_API_KEY}`;
  const res = await fetch(url.toString(), { headers, signal: AbortSignal.timeout(15_000) });
  if (res.status === 429 || res.status === 409) {
    const detail = (await res.text().catch(() => "")).toLowerCase();
    if (detail.includes("budget") || detail.includes("credit") || res.status === 409) {
      throw new HttpError(
        503,
        "openalex-budget",
        env.OPENALEX_API_KEY
          ? "OpenAlex's daily budget for this site is used up. Try again tomorrow; everything else in the app works."
          : "OpenAlex limits requests without an API key, and today's shared allowance is used up. The site owner can add a free OpenAlex key; everything else in the app works.",
      );
    }
    throw new HttpError(503, "openalex-busy", "OpenAlex is busy. Try again in a few seconds.");
  }
  if (!res.ok) throw new HttpError(502, "openalex-error", "OpenAlex did not answer. Try again in a moment.");
  const body = (await res.json()) as Record<string, unknown>;
  const toCache = new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_TTL}` },
  });
  ctx.waitUntil(cache.put(cacheKey, toCache));
  return body;
}

export async function searchAuthors(env: OpenAlexEnv, url: URL, ctx: ExecutionContext): Promise<Response> {
  const q = (url.searchParams.get("q") || "").trim();
  if (!NAME_RE.test(q)) throw new HttpError(400, "invalid-name", "Enter a name of 2 to 80 letters.");
  const body = await upstream(env, "/authors", {
    search: q,
    per_page: "6",
    select: "id,display_name,works_count,cited_by_count,last_known_institutions,orcid",
  }, ctx);
  const results = Array.isArray(body.results) ? body.results : [];
  return json({
    results: results.slice(0, 6).map((a: Record<string, unknown>) => {
      const inst = Array.isArray(a.last_known_institutions) ? (a.last_known_institutions[0] as Record<string, unknown>) : null;
      return {
        id: short(a.id),
        name: text(a.display_name, 120),
        worksCount: Number(a.works_count) || 0,
        citedBy: Number(a.cited_by_count) || 0,
        institution: inst ? text(inst.display_name, 160) : "",
        orcid: text(a.orcid, 60).replace("https://orcid.org/", ""),
      };
    }),
  }, 200, { "Cache-Control": "private, max-age=300" });
}

export async function authorWorks(env: OpenAlexEnv, url: URL, ctx: ExecutionContext): Promise<Response> {
  const author = url.searchParams.get("author") || "";
  if (!AUTHOR_RE.test(author)) throw new HttpError(400, "invalid-author", "Expected an OpenAlex author id like A5012345678.");
  const body = await upstream(env, "/works", {
    filter: `authorships.author.id:${author},publication_year:2019-2026`,
    sort: "publication_date:desc",
    per_page: "100",
    select: "id,display_name,publication_year,authorships,primary_topic",
  }, ctx);
  const results = Array.isArray(body.results) ? body.results : [];
  return json({
    author,
    works: results.slice(0, 100).map((w: Record<string, unknown>) => {
      const auths = Array.isArray(w.authorships) ? w.authorships : [];
      const topic = (w.primary_topic || {}) as Record<string, unknown>;
      return {
        id: short(w.id),
        title: text(w.display_name, 300),
        year: Number(w.publication_year) || 0,
        nAuthors: auths.length,
        topic: topic.id ? { id: short(topic.id), name: text(topic.display_name, 160) } : null,
        authors: auths.length > 25 ? [] : auths.map((a: Record<string, unknown>) => {
          const au = (a.author || {}) as Record<string, unknown>;
          const insts = Array.isArray(a.institutions) ? a.institutions : [];
          return {
            id: short(au.id),
            name: text(au.display_name, 120),
            institutions: insts.slice(0, 3).map((i: Record<string, unknown>) => ({
              id: short(i.id),
              name: text(i.display_name, 160),
              country: text(i.country_code, 4),
            })),
          };
        }),
      };
    }),
  }, 200, { "Cache-Control": "private, max-age=300" });
}
