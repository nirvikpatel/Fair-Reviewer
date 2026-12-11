/**
 * Number formats shared by the landing page, the brief and the dashboard, so the same
 * statistic reads the same everywhere.
 */

/**
 * The share of the first expertise match that the second keeps, e.g. "99.5%".
 * Computed from the averages as printed (3 decimals), so a reader who divides the two
 * numbers shown beside it gets the same percentage.
 */
export function retainedShare(before: number, after: number): string | null {
  const b = Number(before.toFixed(3));
  const a = Number(after.toFixed(3));
  if (!b) return null;
  // A proposal can match better than the current assignment; that reads as "100%", not "100.0%".
  if (a >= b) return "100%";
  return `${((a / b) * 100).toFixed(1)}%`;
}

/** "56.1 ms" rather than a raw float such as 56.099999999999994. */
export function formatMs(ms: number): string {
  return `${ms >= 100 ? Math.round(ms) : ms.toFixed(1)} ms`;
}

/** "1 row", "12 rows". */
export function countLabel(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}
