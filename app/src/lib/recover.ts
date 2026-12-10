/**
 * Recovering from "this tab is older than the site".
 *
 * Every deploy renames the code files. A tab opened before a deploy still asks for
 * the old names, which no longer exist, so loading the next page fails. The fix is
 * to reload and pick up the new version. Right after a deploy the new files can
 * take a moment to reach every Cloudflare location, so the reload waits a little
 * and is tried at most twice in two minutes before the page shows a message.
 */
const KEY = "fair-reviewer.recover";
const WINDOW_MS = 180_000;
const MAX_RELOADS = 3;
let scheduled = false;

export function isChunkError(err: unknown): boolean {
  const msg = String((err as Error | undefined)?.message ?? err ?? "");
  return /dynamically imported module|Importing a module script failed|module script|error loading dynamically imported|Unable to preload|reading 'default'|ChunkLoadError/i.test(msg);
}

/** Waits before the first and second reload: new files usually arrive within seconds. */
const DELAYS_MS = [1200, 5000, 15000];

/** Schedule one reload if the budget allows; true when a reload is coming. */
export function reloadForNewVersion(): boolean {
  if (scheduled) return true;
  const now = Date.now();
  let recent: number[] = [];
  try {
    recent = (JSON.parse(sessionStorage.getItem(KEY) || "[]") as number[]).filter((t) => now - t < WINDOW_MS);
  } catch {
    recent = [];
  }
  if (recent.length >= MAX_RELOADS) return false;
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...recent, now]));
  } catch {
    /* private mode: still reload once */
  }
  scheduled = true;
  window.setTimeout(() => window.location.reload(), DELAYS_MS[recent.length] ?? 6000);
  return true;
}
