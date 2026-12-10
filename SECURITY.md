# Security

## Design

- **Local-first data.** The graph and every query run in the visitor's browser (Relate WebAssembly in a Web Worker). No reviewing data is sent to a server.
- **Minimal AI surface.** `/api/agent` accepts user questions, assistant turns that carry the Worker's own HMAC-SHA256 signature (so the model's real turns can be replayed but none can be invented), and tool results that are JSON objects. The system prompt and the tool list are fixed in the Worker. Sizes, tool names and tool rounds are validated; anything else is rejected with a 400.
- **Hard spend cap.** A Durable Object reserves an upper-bound cost before each Workers AI call and refuses calls that could cross `DAILY_BUDGET_USD` (never more than $5 per UTC day, with a 5% margin), then settles with the real cost. Calls that fail before producing output are charged a small floor.
- **Per-visitor allowance.** Each visitor, identified by a keyed SHA-256 hash of the IP (IPv6 grouped by /64; the key is the `AGENT_SECRET`), has a daily dollar allowance (`PER_IP_DAILY_USD`, default $0.30, max $1) and call limit. The AI routes refuse to run when `AGENT_SECRET` is not set.
- **Abuse limits.** Workers Rate Limiting per visitor on the AI, embedding and OpenAlex routes; cross-origin browser requests to `/api/*` are refused.
- **Headers.** Strict Content-Security-Policy (no inline or third-party scripts; `'wasm-unsafe-eval'` only for the engine), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. See `app/public/_headers` and `worker/src/http.ts`.
- **Secrets.** `AGENT_SECRET` and `OPENALEX_API_KEY` are Worker secrets (`wrangler secret put`), never shipped to the browser or committed.
- **Untrusted text.** Titles and names from OpenAlex are rendered as text (React escapes them), stripped of markup in the proxy, treated as data in the system prompt, and every AI claim is re-checked against the graph. CSV exports neutralise spreadsheet formulas.

## Reporting

Please open a private security advisory on this repository, or contact the maintainer through GitHub. Do not include exploit details in public issues.
