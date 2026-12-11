import { STAGES, type Lot, type LotCounters, type Stage } from './types';

/** Chain: cutting -> silai -> dhaga -> press -> jama */
export const PREV_STAGE: Record<Stage, Stage | null> = {
  cutting: null, // iska base target pieces hai
  silai: 'cutting',
  dhaga: 'silai',
  press: 'dhaga',
  jama: 'press',
};

export interface StageRow {
  stage: Stage;
  done: number;
  base: number; // kitne ho sakte the
  pending: number;
  complete: boolean;
  pct: number;
}

export function emptyCounters(): LotCounters {
  return { cutting: 0, silai: 0, dhaga: 0, press: 0, jama: 0 };
}

/** Ek stage ka base (uske upar wale stage ka done, cutting ke liye target) */
export function baseFor(stage: Stage, counters: LotCounters, targetPieces: number): number {
  const prev = PREV_STAGE[stage];
  return prev === null ? targetPieces : counters[prev];
}

export function stageRows(counters: LotCounters, targetPieces: number): StageRow[] {
  return STAGES.map((stage) => {
    const done = counters[stage] ?? 0;
    const base = baseFor(stage, counters, targetPieces);
    const pending = Math.max(0, base - done);
    return {
      stage,
      done,
      base,
      pending,
      complete: base > 0 && pending === 0,
      pct: base > 0 ? Math.min(100, Math.round((done / base) * 100)) : 0,
    };
  });
}

/**
 * Sabse zyada baaki wala stage = "yahan atka hai".
 * Barabar ho to chain mein jo pehle aata hai wo.
 */
export function bottleneck(rows: StageRow[]): Stage | null {
  let best: StageRow | null = null;
  for (const r of rows) {
    if (r.pending <= 0) continue;
    if (!best || r.pending > best.pending) best = r;
  }
  return best ? best.stage : null;
}

export function isLotComplete(rows: StageRow[]): boolean {
  return rows.every((r) => r.pending === 0) && rows[0].base > 0;
}

export function totalPending(rows: StageRow[]): number {
  return rows.reduce((s, r) => s + r.pending, 0);
}

/** Embroidery: bheje - wapas aaye */
export function embPending(emb: { sent: number; returned: number } | undefined): number {
  if (!emb) return 0;
  return Math.max(0, (emb.sent ?? 0) - (emb.returned ?? 0));
}

/**
 * Entry se pehle check: is entry ke baad stage apne base se aage nikal jayega?
 * Nikal gaya to warning dikhani hai (save confirm ke baad hi).
 */
export interface OverLimitCheck {
  over: boolean;
  stage: Stage;
  willBe: number;
  base: number;
}

export function checkOverLimit(
  stage: Stage,
  addPieces: number,
  counters: LotCounters,
  targetPieces: number,
): OverLimitCheck {
  const willBe = (counters[stage] ?? 0) + addPieces;
  const base = baseFor(stage, counters, targetPieces);
  return { over: willBe > base, stage, willBe, base };
}

/** Kai lot ke counters ko jod ke ek combined chain (design ka total) */
export function combineCounters(lots: Lot[]): { counters: LotCounters; target: number } {
  const counters = emptyCounters();
  let target = 0;
  for (const l of lots) {
    target += l.targetPieces ?? 0;
    for (const s of STAGES) counters[s] += l.c?.[s] ?? 0;
  }
  return { counters, target };
}
