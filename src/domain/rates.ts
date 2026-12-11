import type { RateDoc, RatePoint } from './types';

/**
 * Rate history se wo rate nikalo jo di gayi DATE par chal raha tha.
 * Niyam: sabse bada "from" jo date se bada na ho.
 * Agar entry ki date sabhi rate se purani hai, to sabse purana rate use hota hai
 * (warna purani entry ka paisa 0 ho jata, jo galat hai).
 */
export function rateOn(date: string, history: RatePoint[] | undefined | null): number {
  if (!history || history.length === 0) return 0;
  const sorted = [...history].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  let picked: RatePoint | null = null;
  for (const p of sorted) {
    if (p.from <= date) picked = p;
    else break;
  }
  return (picked ?? sorted[0]).rate;
}

export function rateOnDoc(date: string, doc: RateDoc | undefined | null): number {
  if (!doc) return 0;
  if (doc.history && doc.history.length) return rateOn(date, doc.history);
  return doc.current ?? 0;
}

/**
 * Naya rate history mein jodo. Agar usi date ka rate pehle se hai to replace.
 * History hamesha date ke hisab se sorted rehti hai.
 */
export function pushRate(history: RatePoint[] | undefined, rate: number, from: string): RatePoint[] {
  const list = (history ?? []).filter((p) => p.from !== from);
  list.push({ rate, from });
  list.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  return list;
}

/** Aaj ke hisab se chalu rate */
export function currentRate(history: RatePoint[] | undefined, today: string): number {
  return rateOn(today, history);
}
