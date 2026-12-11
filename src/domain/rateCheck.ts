import { rateForEntry, type RateBook } from './earnings';
import type { WorkEntry } from './types';

/**
 * Jin kaamon ka rate daala hi nahi gaya, unko pakadta hai.
 *
 * Kyun zaruri hai: rate na ho to kamai ₹0 banti hai. Agar app chup-chaap
 * ₹0 dikha de to malik ko lagta hai app galat hai (ya aadmi ko ₹0 de deta
 * hai). Isliye saaf batana padta hai: "rate nahi daala".
 *
 * Silai ka rate design ke saath aata hai, par dhaga aur press ka rate
 * alag se Rate setting mein daalna padta hai -- wahi aksar chhoot jata hai.
 */
export interface MissingRate {
  kind: 'dhaga' | 'press' | 'silai';
  /** silai ke liye kis design ka rate missing hai */
  designCode?: string;
  designId?: string;
  /** kitne piece is waqt ₹0 par pade hain */
  pieces: number;
}

export function findMissingRates(entries: WorkEntry[], book: RateBook): MissingRate[] {
  let dhagaPieces = 0;
  let pressPieces = 0;
  const silai = new Map<string, { code: string; pieces: number }>();

  for (const e of entries) {
    if (e.stage !== 'dhaga' && e.stage !== 'press' && e.stage !== 'silai') continue;
    if (rateForEntry(e, book) > 0) continue; // rate hai, theek hai

    if (e.stage === 'dhaga') dhagaPieces += e.pieces;
    else if (e.stage === 'press') pressPieces += e.pieces;
    else {
      const prev = silai.get(e.designId);
      silai.set(e.designId, {
        code: e.designCode,
        pieces: (prev?.pieces ?? 0) + e.pieces,
      });
    }
  }

  const out: MissingRate[] = [];
  if (dhagaPieces > 0) out.push({ kind: 'dhaga', pieces: dhagaPieces });
  if (pressPieces > 0) out.push({ kind: 'press', pieces: pressPieces });
  for (const [designId, v] of silai) {
    out.push({ kind: 'silai', designId, designCode: v.code, pieces: v.pieces });
  }
  return out;
}
