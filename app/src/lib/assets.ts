/**
 * Where this build's files come from.
 *
 * The page itself is always served by the Worker on workers.dev. Its code, styles, the demo
 * graph and the Relate engine load from a copy of the same build on Cloudflare Pages when that
 * copy answers, and from this site when it does not (see app/asset-host.ts). Files that load
 * other files resolve them next to themselves, so everything after the first file follows it.
 */
const here = import.meta.url;

/** The folder that holds assets/, data/ and samples/ for the copy this code came from. */
export const ASSET_BASE: string = import.meta.env.DEV ? `${location.origin}/` : new URL("..", here).href;

/** A file from app/public (such as "data/graphlearn-2027.json") in the same copy as this code. */
export function assetUrl(path: string): string {
  return new URL(path.replace(/^\/+/, ""), ASSET_BASE).href;
}
