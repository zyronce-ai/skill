import {
  SIZES, STAGES, type Lot, type LotCounters, type Size, type SizeMap, type Stage,
} from './types';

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

// ===========================================================================
//  SIZE ka hisab (S / M / L / XL ...)
// ===========================================================================


/** Is lot mein size rakhi gayi hai ya nahi */
export function hasSizes(lot: Pick<Lot, 'sizeTargets'>): boolean {
  const st = lot.sizeTargets;
  if (!st) return false;
  return SIZES.some((s) => (st[s] ?? 0) > 0);
}

/** Jin size ka target rakha gaya hai, sirf wahi (chain order mein) */
export function lotSizes(lot: Pick<Lot, 'sizeTargets'>): Size[] {
  const st = lot.sizeTargets ?? {};
  return SIZES.filter((s) => (st[s] ?? 0) > 0);
}

/** Sab size ke target ka jod */
export function sizeTargetTotal(sizeTargets: SizeMap<number> | undefined): number {
  if (!sizeTargets) return 0;
  return SIZES.reduce((sum, s) => sum + (sizeTargets[s] ?? 0), 0);
}

/** Ek size ke counters (na ho to sab 0) */
export function countersOfSize(
  cs: SizeMap<LotCounters> | undefined,
  size: Size,
): LotCounters {
  const c = cs?.[size];
  return {
    cutting: c?.cutting ?? 0,
    silai: c?.silai ?? 0,
    dhaga: c?.dhaga ?? 0,
    press: c?.press ?? 0,
    jama: c?.jama ?? 0,
  };
}

/** Ek size ka pura chain (jaise pure lot ka chain, par sirf us size ka) */
export function sizeStageRows(
  lot: Pick<Lot, 'cs' | 'sizeTargets'>,
  size: Size,
): StageRow[] {
  return stageRows(countersOfSize(lot.cs, size), lot.sizeTargets?.[size] ?? 0);
}

/**
 * Size ke saath over-limit check.
 *
 * Jab lot mein size rakhi ho, to asli sawaal ye hai:
 * "M size ki silai, M size ki cutting se zyada to nahi ho rahi?"
 * Pure lot ka total theek lag sakta hai aur phir bhi ek size galat ho
 * sakti hai -- isliye size wala check zyada kaam ka hai.
 */
export function checkOverLimitSize(
  stage: Stage,
  addPieces: number,
  lot: Pick<Lot, 'cs' | 'sizeTargets'>,
  size: Size,
): OverLimitCheck {
  const counters = countersOfSize(lot.cs, size);
  const target = lot.sizeTargets?.[size] ?? 0;
  return checkOverLimit(stage, addPieces, counters, target);
}

/** Size-wise jod: har size ka ek stage ka done (table dikhane ke liye) */
export function sizeMatrix(
  lot: Pick<Lot, 'cs' | 'sizeTargets'>,
): { size: Size; target: number; rows: StageRow[] }[] {
  return lotSizes(lot).map((size) => ({
    size,
    target: lot.sizeTargets?.[size] ?? 0,
    rows: sizeStageRows(lot, size),
  }));
}

/**
 * Size-wise counters ka jod pure lot ke counters se milta hai ya nahi.
 * (Purani entries jinme size nahi thi, unki wajah se fark ho sakta hai --
 *  isliye ye sirf dikhane/jaanch ke liye hai, rok ke liye nahi.)
 */
export function sizeCountersTotal(cs: SizeMap<LotCounters> | undefined): LotCounters {
  const out = emptyCounters();
  if (!cs) return out;
  for (const s of SIZES) {
    const c = cs[s];
    if (!c) continue;
    for (const st of STAGES) out[st] += c[st] ?? 0;
  }
  return out;
}

/** Jitne piece bina size wali entry se aaye (purana data) */
export function untaggedPieces(lot: Pick<Lot, 'c' | 'cs'>, stage: Stage): number {
  return Math.max(0, (lot.c?.[stage] ?? 0) - (sizeCountersTotal(lot.cs)[stage] ?? 0));
}
