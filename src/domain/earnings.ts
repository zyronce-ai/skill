import { round2 } from '../lib/money';
import { rateOnDoc } from './rates';
import type { RateDoc, Stage, WorkEntry } from './types';

/** Saare rate ek jagah: silai design-wise, dhaga/press ek-ek common rate */
export interface RateBook {
  silai: Record<string, RateDoc | undefined>;
  dhaga?: RateDoc | null;
  press?: RateDoc | null;
}

export function emptyRateBook(): RateBook {
  return { silai: {}, dhaga: null, press: null };
}

/**
 * Ek entry ka rate = ENTRY KI DATE par chal raha rate.
 * Cutting aur Office jama par piece ka paisa nahi (wo mahine ki salary wale hain).
 */
export function rateForEntry(entry: Pick<WorkEntry, 'stage' | 'designId' | 'date'>, book: RateBook): number {
  switch (entry.stage) {
    case 'silai':
      return rateOnDoc(entry.date, book.silai[entry.designId]);
    case 'dhaga':
      return rateOnDoc(entry.date, book.dhaga);
    case 'press':
      return rateOnDoc(entry.date, book.press);
    default:
      return 0;
  }
}

export function amountForEntry(entry: Pick<WorkEntry, 'stage' | 'designId' | 'date' | 'pieces'>, book: RateBook): number {
  return round2(rateForEntry(entry, book) * entry.pieces);
}

export interface DesignLine {
  stage: Stage;
  designId: string;
  designCode: string;
  pieces: number;
  rate: number;
  amount: number;
}

/**
 * Entries ko stage + design + rate ke hisab se group karo.
 * Rate alag ho (mahine ke beech rate badla) to do alag line banengi.
 */
export function groupByDesign(entries: WorkEntry[], book: RateBook): DesignLine[] {
  const map = new Map<string, DesignLine>();
  for (const e of entries) {
    const rate = rateForEntry(e, book);
    const key = `${e.stage}|${e.designId}|${rate}`;
    const prev = map.get(key);
    if (prev) {
      prev.pieces += e.pieces;
      prev.amount = round2(prev.pieces * rate);
    } else {
      map.set(key, {
        stage: e.stage,
        designId: e.designId,
        designCode: e.designCode,
        pieces: e.pieces,
        rate,
        amount: round2(e.pieces * rate),
      });
    }
  }
  return [...map.values()].sort((a, b) =>
    a.stage === b.stage ? b.pieces - a.pieces : a.stage < b.stage ? -1 : 1,
  );
}

export function piecesByStage(entries: WorkEntry[]): Partial<Record<Stage, number>> {
  const out: Partial<Record<Stage, number>> = {};
  for (const e of entries) out[e.stage] = (out[e.stage] ?? 0) + e.pieces;
  return out;
}

export function totalPieceEarnings(entries: WorkEntry[], book: RateBook): number {
  return round2(entries.reduce((s, e) => s + rateForEntry(e, book) * e.pieces, 0));
}
