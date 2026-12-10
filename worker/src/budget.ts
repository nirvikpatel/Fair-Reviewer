import { DurableObject } from "cloudflare:workers";

/**
 * BudgetGuard keeps the AI spend under a hard daily cap.
 *
 * One global instance (a Durable Object runs one request at a time, so the
 * check-and-reserve below is atomic). Before every model call the Worker
 * reserves an upper-bound estimate of the call's cost; afterwards it settles
 * the reservation with the real cost Workers AI reports. A call is refused
 * when spent + reserved + estimate would pass the cap, so the cap can never
 * be crossed, even with many calls in flight. A reservation that is never
 * settled (a crashed request) stays counted at its upper bound.
 *
 * Costs are tracked in neurons, Workers AI's billing unit
 * ($0.011 per 1,000 neurons). The free daily allocation is ignored, which
 * only makes the cap more conservative.
 */

export const USD_PER_NEURON = 0.011 / 1000;

export interface ReserveResult {
  ok: boolean;
  reason?: "budget" | "ip-quota";
  reservationId?: string;
  remainingUsd: number;
}

export interface BudgetStatus {
  day: string;
  capUsd: number;
  spentUsd: number;
  reservedUsd: number;
  remainingUsd: number;
  calls: number;
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export class BudgetGuard extends DurableObject {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS days (
      day TEXT PRIMARY KEY, spent REAL NOT NULL DEFAULT 0, reserved REAL NOT NULL DEFAULT 0,
      calls INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY, day TEXT NOT NULL, neurons REAL NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS ip_calls (
      day TEXT NOT NULL, ip TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ip))`);
  }

  private row(day: string): { spent: number; reserved: number; calls: number } {
    this.sql.exec("INSERT OR IGNORE INTO days (day) VALUES (?)", day);
    const r = this.sql.exec("SELECT spent, reserved, calls FROM days WHERE day = ?", day).one();
    return { spent: Number(r.spent), reserved: Number(r.reserved), calls: Number(r.calls) };
  }

  private prune(today: string): void {
    // Keep a week of history; drop stale reservations and per-IP counters.
    this.sql.exec("DELETE FROM reservations WHERE day < ?", today);
    this.sql.exec("DELETE FROM ip_calls WHERE day < ?", today);
    this.sql.exec("DELETE FROM days WHERE day < date(?, '-7 days')", today);
  }

  async reserve(estimateNeurons: number, capUsd: number, ipHash: string, ipDailyLimit: number): Promise<ReserveResult> {
    const day = utcDay();
    this.prune(day);
    const capNeurons = capUsd / USD_PER_NEURON;
    const d = this.row(day);
    const remaining = Math.max(0, capNeurons - d.spent - d.reserved);
    if (!(estimateNeurons > 0) || estimateNeurons > remaining) {
      return { ok: false, reason: "budget", remainingUsd: remaining * USD_PER_NEURON };
    }
    this.sql.exec("INSERT OR IGNORE INTO ip_calls (day, ip) VALUES (?, ?)", day, ipHash);
    const ipCalls = Number(this.sql.exec("SELECT calls FROM ip_calls WHERE day = ? AND ip = ?", day, ipHash).one().calls);
    if (ipCalls >= ipDailyLimit) {
      return { ok: false, reason: "ip-quota", remainingUsd: remaining * USD_PER_NEURON };
    }
    const id = crypto.randomUUID();
    this.sql.exec("INSERT INTO reservations (id, day, neurons) VALUES (?, ?, ?)", id, day, estimateNeurons);
    this.sql.exec("UPDATE days SET reserved = reserved + ?, calls = calls + 1 WHERE day = ?", estimateNeurons, day);
    this.sql.exec("UPDATE ip_calls SET calls = calls + 1 WHERE day = ? AND ip = ?", day, ipHash);
    return { ok: true, reservationId: id, remainingUsd: (remaining - estimateNeurons) * USD_PER_NEURON };
  }

  /** Replace a reservation with the real cost. `actualNeurons` null keeps the estimate. */
  async settle(reservationId: string, actualNeurons: number | null): Promise<void> {
    const rows = this.sql.exec("SELECT day, neurons FROM reservations WHERE id = ?", reservationId).toArray();
    if (rows.length === 0) return;
    const { day, neurons } = rows[0] as { day: string; neurons: number };
    const charged = actualNeurons !== null && Number.isFinite(actualNeurons) && actualNeurons >= 0 ? actualNeurons : neurons;
    this.sql.exec("DELETE FROM reservations WHERE id = ?", reservationId);
    this.sql.exec(
      "UPDATE days SET reserved = MAX(0, reserved - ?), spent = spent + ? WHERE day = ?",
      neurons, charged, day,
    );
  }

  async status(capUsd: number): Promise<BudgetStatus> {
    const day = utcDay();
    const d = this.row(day);
    const capNeurons = capUsd / USD_PER_NEURON;
    return {
      day,
      capUsd,
      spentUsd: round(d.spent * USD_PER_NEURON),
      reservedUsd: round(d.reserved * USD_PER_NEURON),
      remainingUsd: round(Math.max(0, capNeurons - d.spent - d.reserved) * USD_PER_NEURON),
      calls: d.calls,
    };
  }
}

function round(x: number): number {
  return Math.round(x * 10000) / 10000;
}
