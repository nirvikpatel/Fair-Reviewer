/**
 * Fetch the dashboard's code before a visitor opens it, when they point at a dashboard link.
 *
 * Only the page code (a few small files) is fetched early. The graph engine (about 3.3 MB)
 * and the demo graph are not prefetched: a low-priority prefetch of the same file can hold
 * back the real download when the dashboard opens, so the dashboard downloads them itself at
 * normal priority, with a progress bar. Skipped on slow or data-saving connections.
 */
let done = false;

export function prefetchDashboard(): void {
  if (done) return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType || "")) return;
  done = true;
  void import("../dashboard/Shell").catch(() => undefined);
}
