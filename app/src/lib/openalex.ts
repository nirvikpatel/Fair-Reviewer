/**
 * OpenAlex lookups for the "add a real researcher" feature.
 *
 * If the site has an OPENALEX_API_KEY secret, requests go through the Worker
 * (/api/openalex/*), which adds the key and caches results. Without a key, the
 * browser asks api.openalex.org directly, so each visitor uses their own free
 * no-key allowance instead of one allowance shared by everyone on Cloudflare's IP.
 * Both paths return the same trimmed shapes.
 */

export interface Candidate { id: string; name: string; worksCount: number; citedBy: number; institution: string; orcid: string }
export interface LiveWork {
  id: string; title: string; year: number; nAuthors: number;
  topic: { id: string; name: string } | null;
  authors: { id: string; name: string; institutions: { id: string; name: string; country: string }[] }[];
}

const NAME_RE = /^[\p{L}\p{M} .'-]{2,80}$/u;
const AUTHOR_RE = /^A\d{4,12}$/;
const short = (id: unknown) => (typeof id === "string" ? id.split("/").pop() || "" : "");
const text = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/<[^>]+>/g, "").slice(0, max) : "");

let serverHasKey: boolean | null = null;
async function useServer(): Promise<boolean> {
  if (serverHasKey !== null) return serverHasKey;
  try {
    const r = await fetch("/api/status");
    serverHasKey = r.ok ? Boolean((await r.json())?.openalex?.apiKey) : false;
  } catch {
    serverHasKey = false;
  }
  return serverHasKey;
}

async function getJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } })?.error?.message;
    if (res.status === 429) throw new Error("OpenAlex's free daily allowance for your network is used up. Try again tomorrow; everything else in the app works.");
    throw new Error(msg || `OpenAlex request failed (${res.status}).`);
  }
  return body as Record<string, unknown>;
}

export async function searchAuthors(q: string): Promise<Candidate[]> {
  const name = q.trim();
  if (!NAME_RE.test(name)) throw new Error("Enter a name of 2 to 80 letters.");
  if (await useServer()) {
    return (await getJson(`/api/openalex/authors?q=${encodeURIComponent(name)}`)).results as Candidate[];
  }
  const url = new URL("https://api.openalex.org/authors");
  url.searchParams.set("search", name);
  url.searchParams.set("per_page", "6");
  url.searchParams.set("select", "id,display_name,works_count,cited_by_count,last_known_institutions,orcid");
  const body = await getJson(url.toString());
  const results = Array.isArray(body.results) ? (body.results as Record<string, unknown>[]) : [];
  return results.slice(0, 6).map((a) => {
    const inst = Array.isArray(a.last_known_institutions) ? (a.last_known_institutions[0] as Record<string, unknown>) : null;
    return {
      id: short(a.id),
      name: text(a.display_name, 120),
      worksCount: Number(a.works_count) || 0,
      citedBy: Number(a.cited_by_count) || 0,
      institution: inst ? text(inst.display_name, 160) : "",
      orcid: text(a.orcid, 60).replace("https://orcid.org/", ""),
    };
  });
}

export async function authorWorks(author: string): Promise<LiveWork[]> {
  if (!AUTHOR_RE.test(author)) throw new Error("Expected an OpenAlex author id like A5012345678.");
  if (await useServer()) {
    return (await getJson(`/api/openalex/works?author=${encodeURIComponent(author)}`)).works as LiveWork[];
  }
  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("filter", `authorships.author.id:${author},publication_year:2019-2026`);
  url.searchParams.set("sort", "publication_date:desc");
  url.searchParams.set("per_page", "100");
  url.searchParams.set("select", "id,display_name,publication_year,authorships,primary_topic");
  const body = await getJson(url.toString());
  const results = Array.isArray(body.results) ? (body.results as Record<string, unknown>[]) : [];
  return results.slice(0, 100).map((w) => {
    const auths = Array.isArray(w.authorships) ? (w.authorships as Record<string, unknown>[]) : [];
    const topic = (w.primary_topic || {}) as Record<string, unknown>;
    return {
      id: short(w.id),
      title: text(w.display_name, 300),
      year: Number(w.publication_year) || 0,
      nAuthors: auths.length,
      topic: topic.id ? { id: short(topic.id), name: text(topic.display_name, 160) } : null,
      authors: auths.length > 25 ? [] : auths.map((a) => {
        const au = (a.author || {}) as Record<string, unknown>;
        const insts = Array.isArray(a.institutions) ? (a.institutions as Record<string, unknown>[]) : [];
        return {
          id: short(au.id),
          name: text(au.display_name, 120),
          institutions: insts.slice(0, 3).map((i) => ({ id: short(i.id), name: text(i.display_name, 160), country: text(i.country_code, 4) })),
        };
      }),
    };
  });
}
