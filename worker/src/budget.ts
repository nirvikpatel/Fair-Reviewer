import { DurableObject } from "cloudflare:workers";

/**
 * BudgetGuard keeps the AI spend under a hard daily cap.
 *
 * One global instance (a Durable Object runs one request at a time, so the
 * check-and-reserve below is atomic). Before every model call the Worker
 * reserves an upper-bound estimate of the call's cost; afterwards it settles
 * the reservation with the real cost Workers AI reports. A call is refused
 * when spent + reserved + estimate would pass the cap (minus a 5% safety
 * margin), so the cap can never be crossed, even with many calls in flight.
 * A reservation that is never settled (a crashed request) stays counted at
 * its upper bound.
 *
 * Each visitor (salted hash of the IP, IPv6 grouped by /64) also has a daily
 * dollar allowance, so a handful of clients cannot use up everyone's budget.
 *
 * Costs are tracked in neurons, Workers AI's billing unit
 * ($0.011 per 1,000 neurons). The free daily allocation is ignored, which
 * only makes the cap more conservative.
 */

export const USD_PER_NEURON = 0.011 / 1000;
const SAFETY = 0.95;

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
    this.sql.exec(`CREATE TABLE IF NOT EXISTS holds (
      id TEXT PRIMARY KEY, day TEXT NOT NULL, ip TEXT NOT NULL, neurons REAL NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS visitors (
      day TEXT NOT NULL, ip TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0,
      neurons REAL NOT NULL DEFAULT 0, lookups INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ip))`);
    // Tables from the first version.
    this.sql.exec("DROP TABLE IF EXISTS reservations");
    this.sql.exec("DROP TABLE IF EXISTS ip_calls");
  }

  private row(day: string): { spent: number; reserved: number; calls: number } {
    this.sql.exec("INSERT OR IGNORE INTO days (day) VALUES (?)", day);
    const r = this.sql.exec("SELECT spent, reserved, calls FROM days WHERE day = ?", day).one();
    return { spent: Number(r.spent), reserved: Number(r.reserved), calls: Number(r.calls) };
  }

  private visitor(day: string, ip: string): { calls: number; neurons: number; lookups: number } {
    this.sql.exec("INSERT OR IGNORE INTO visitors (day, ip) VALUES (?, ?)", day, ip);
    const r = this.sql.exec("SELECT calls, neurons, lookups FROM visitors WHERE day = ? AND ip = ?", day, ip).one();
    return { calls: Number(r.calls), neurons: Number(r.neurons), lookups: Number(r.lookups) };
  }

  private prune(today: string): void {
    // Holds from earlier days stay counted in their own day's row; only the
    // per-visitor counters and old history are dropped.
    this.sql.exec("DELETE FROM holds WHERE day < ?", today);
    this.sql.exec("DELETE FROM visitors WHERE day < ?", today);
    this.sql.exec("DELETE FROM days WHERE day < date(?, '-7 days')", today);
  }

  async reserve(
    estimateNeurons: number,
    capUsd: number,
    ip: string,
    ipDailyCalls: number,
    ipDailyUsd: number,
  ): Promise<ReserveResult> {
    const day = utcDay();
    this.prune(day);
    const capNeurons = (capUsd / USD_PER_NEURON) * SAFETY;
    const d = this.row(day);
    const remaining = Math.max(0, capNeurons - d.spent - d.reserved);
    if (!(estimateNeurons > 0) || estimateNeurons > remaining) {
      return { ok: false, reason: "budget", remainingUsd: remaining * USD_PER_NEURON };
    }
    const v = this.visitor(day, ip);
    if (v.calls >= ipDailyCalls || v.neurons + estimateNeurons > ipDailyUsd / USD_PER_NEURON) {
      return { ok: false, reason: "ip-quota", remainingUsd: remaining * USD_PER_NEURON };
    }
    const id = crypto.randomUUID();
    this.sql.exec("INSERT INTO holds (id, day, ip, neurons) VALUES (?, ?, ?, ?)", id, day, ip, estimateNeurons);
    this.sql.exec("UPDATE days SET reserved = reserved + ?, calls = calls + 1 WHERE day = ?", estimateNeurons, day);
    this.sql.exec("UPDATE visitors SET calls = calls + 1, neurons = neurons + ? WHERE day = ? AND ip = ?", estimateNeurons, day, ip);
    return { ok: true, reservationId: id, remainingUsd: (remaining - estimateNeurons) * USD_PER_NEURON };
  }

  /**
   * Replace a reservation with the real cost. `actualNeurons` null keeps the
   * full estimate (unknown cost); a failed call that produced no output is
   * settled with a small floor instead.
   */
  async settle(reservationId: string, actualNeurons: number | null): Promise<void> {
    const rows = this.sql.exec("SELECT day, ip, neurons FROM holds WHERE id = ?", reservationId).toArray();
    if (rows.length === 0) return;
    const { day, ip, neurons } = rows[0] as { day: string; ip: string; neurons: number };
    const charged = actualNeurons !== null && Number.isFinite(actualNeurons) && actualNeurons >= 0 ? actualNeurons : neurons;
    this.sql.exec("DELETE FROM holds WHERE id = ?", reservationId);
    this.sql.exec("UPDATE days SET reserved = MAX(0, reserved - ?), spent = spent + ? WHERE day = ?", neurons, charged, day);
    this.sql.exec("UPDATE visitors SET neurons = MAX(0, neurons - ? + ?) WHERE day = ? AND ip = ?", neurons, charged, day, ip);
  }

  /** Count one upstream OpenAlex lookup for a visitor; false once they reach the daily limit. */
  async lookup(ip: string, dailyLimit: number): Promise<boolean> {
    const day = utcDay();
    this.prune(day);
    const v = this.visitor(day, ip);
    if (v.lookups >= dailyLimit) return false;
    this.sql.exec("UPDATE visitors SET lookups = lookups + 1 WHERE day = ? AND ip = ?", day, ip);
    return true;
  }

  async status(capUsd: number): Promise<BudgetStatus> {
    const day = utcDay();
    const d = this.row(day);
    const capNeurons = (capUsd / USD_PER_NEURON) * SAFETY;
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
