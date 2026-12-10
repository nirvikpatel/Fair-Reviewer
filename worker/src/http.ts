/** Response helpers and the security headers every API response carries. */

const API_HEADERS: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...API_HEADERS, ...extra } });
}

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) {
    return json({ error: { code: err.code, message: err.message } }, err.status);
  }
  // Never echo internal details to the client.
  console.error("unhandled", err instanceof Error ? err.message : String(err));
  return json({ error: { code: "internal", message: "Something went wrong. Please try again." } }, 500);
}

/** Read a JSON body with a hard size cap, refusing anything that is not JSON. */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  const type = request.headers.get("Content-Type") || "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "unsupported-media-type", "Send application/json.");
  }
  const declared = Number(request.headers.get("Content-Length") || "0");
  if (declared > maxBytes) throw new HttpError(413, "too-large", "Request body is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "empty", "Request body is empty.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "too-large", "Request body is too large.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, "bad-json", "Request body is not valid JSON.");
  }
}

/** Only accept browser requests from our own origin (blocks cross-site use of the API). */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("Origin");
  const site = request.headers.get("Sec-Fetch-Site");
  const self = new URL(request.url).origin;
  if (origin && origin !== self) throw new HttpError(403, "cross-origin", "Cross-origin requests are not allowed.");
  if (site && site !== "same-origin" && site !== "none") {
    throw new HttpError(403, "cross-origin", "Cross-origin requests are not allowed.");
  }
}

/**
 * A keyed hash of the client IP, so per-visitor quotas never store a raw address.
 * IPv6 addresses are grouped by their /64 prefix, since one client usually holds a whole /64.
 */
export async function ipKey(request: Request, salt: string): Promise<string> {
  let ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (ip.includes(":")) {
    const parts = ip.split("::")[0].split(":");
    ip = `${parts.slice(0, 4).join(":")}::/64`;
  }
  const data = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
