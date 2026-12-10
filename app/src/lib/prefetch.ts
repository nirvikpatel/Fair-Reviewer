import wasmUrl from "@relate/relate-wasm/relate_bg.wasm?url";

/**
 * Get the dashboard's big files into the browser cache before a visitor opens it.
 *
 * The graph engine (about 3.3 MB) and the demo graph (about 0.5 MB) are fetched as
 * low-priority prefetches, so they never compete with the page being read; nothing
 * is compiled or built until the dashboard opens. Called when a visitor points at a
 * dashboard link, and skipped on slow or data-saving connections.
 */
let done = false;

export function prefetchDashboard(): void {
  if (done) return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }).connection;
  if (conn?.saveData || /(^|-)2g$|^3g$/.test(conn?.effectiveType || "") || (typeof conn?.downlink === "number" && conn.downlink < 2)) return;
  done = true;
  void import("../dashboard/Shell").catch(() => undefined);
  for (const href of [wasmUrl, "/data/graphlearn-2027.json"]) {
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = href;
    document.head.appendChild(link);
  }
}
