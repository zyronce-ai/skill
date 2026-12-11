import { describe, expect, it } from 'vitest';
import { pushRate, rateOn } from '../../src/domain/rates';
import { buildHisab } from '../../src/domain/hisab';
import type { RateBook } from '../../src/domain/earnings';
import type { Staff, WorkEntry } from '../../src/domain/types';
import { findMissingRates } from '../../src/domain/rateCheck';

describe('Checklist 9: rate badla to purana mahina nahi badalta', () => {
  // G-12 ka rate 40 tha, 1 December se 50 kar diya
  const history = pushRate(pushRate([], 40, '2026-01-01'), 50, '2026-12-01');
  const book: RateBook = {
    silai: { 'd-g12': { id: 'd-g12', current: 50, history } },
    dhaga: null,
    press: null,
  };

  const staff: Staff = { id: 's1', name: 'Ramu', role: 'karigar', active: true, joinedDate: '2025-01-01' };
  const mk = (date: string, ym: string): WorkEntry => ({
    id: 'e' + date, date, ym, stage: 'silai', lotId: 'L1', lotNo: '101',
    designId: 'd-g12', designCode: 'G-12', staffId: 's1', staffRole: 'karigar',
    pieces: 60, createdBy: 'u1',
  });

  it('November ki entry par purana rate 40', () => {
    expect(rateOn('2026-11-20', history)).toBe(40);
  });

  it('December ki entry par naya rate 50', () => {
    expect(rateOn('2026-12-01', history)).toBe(50);
    expect(rateOn('2026-12-20', history)).toBe(50);
  });

  it('November ka hisab 2400 hi rehta hai (60 x 40)', () => {
    const card = buildHisab({
      staff, ym: '2026-11', entries: [mk('2026-11-20', '2026-11')], rates: book,
      monthlySalary: 0, attendance: [], kharchiTotal: 0,
      advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.pieceEarnings).toBe(2400);
  });

  it('December ka hisab 3000 ho jata hai (60 x 50)', () => {
    const card = buildHisab({
      staff, ym: '2026-12', entries: [mk('2026-12-20', '2026-12')], rates: book,
      monthlySalary: 0, attendance: [], kharchiTotal: 0,
      advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.pieceEarnings).toBe(3000);
  });

  it('rate se purani entry par sabse purana rate lagta hai (0 nahi)', () => {
    expect(rateOn('2024-05-05', history)).toBe(40);
  });

  it('usi date par dobara rate daala to replace hota hai, do line nahi banti', () => {
    const h = pushRate(pushRate([], 40, '2026-01-01'), 45, '2026-01-01');
    expect(h).toHaveLength(1);
    expect(h[0].rate).toBe(45);
  });

  it('history bich mein daali jaye to bhi sorted rehti hai', () => {
    const h = pushRate(pushRate(pushRate([], 40, '2026-01-01'), 60, '2027-01-01'), 50, '2026-06-01');
    expect(h.map((x) => x.from)).toEqual(['2026-01-01', '2026-06-01', '2027-01-01']);
    expect(rateOn('2026-07-01', h)).toBe(50);
  });
});

describe('Rate chhoot gaya to app batayegi (chup-chaap 0 nahi dikhayegi)', () => {
  const staffId = 's1';
  const mk = (stage: 'silai' | 'dhaga' | 'press', pieces: number, designId = 'd-g12'): WorkEntry => ({
    id: `e-${stage}-${pieces}-${designId}`,
    date: '2026-11-10', ym: '2026-11', stage,
    lotId: 'L1', lotNo: '101', designId, designCode: designId === 'd-g12' ? 'G-12' : 'K-07',
    staffId, staffRole: 'karigar', pieces, createdBy: 'u1',
  });

  /** Dhaga aur press ka rate daala hi nahi gaya (asli dikkat jo malik ko aayi) */
  const bookNoGlobal: RateBook = {
    silai: { 'd-g12': { id: 'd-g12', current: 40, history: [{ rate: 40, from: '2025-01-01' }] } },
    dhaga: null,
    press: null,
  };

  it('dhaga ka rate missing hai to wo pakda jata hai (piece ke saath)', () => {
    const miss = findMissingRates([mk('dhaga', 80), mk('dhaga', 20)], bookNoGlobal);
    expect(miss).toEqual([{ kind: 'dhaga', pieces: 100 }]);
  });

  it('press ka rate missing hai to wo bhi', () => {
    const miss = findMissingRates([mk('press', 60)], bookNoGlobal);
    expect(miss).toEqual([{ kind: 'press', pieces: 60 }]);
  });

  it('jiska rate hai (silai) uski shikayat nahi karta', () => {
    expect(findMissingRates([mk('silai', 60)], bookNoGlobal)).toEqual([]);
  });

  it('dono missing ho to dono batata hai', () => {
    const miss = findMissingRates([mk('silai', 60), mk('dhaga', 80), mk('press', 60)], bookNoGlobal);
    expect(miss.map((m) => m.kind).sort()).toEqual(['dhaga', 'press']);
  });

  it('design ka silai rate missing ho to design ka code batata hai', () => {
    const miss = findMissingRates([mk('silai', 100, 'd-k07')], bookNoGlobal);
    expect(miss).toEqual([{ kind: 'silai', designId: 'd-k07', designCode: 'K-07', pieces: 100 }]);
  });

  it('rate daalne ke baad shikayat khatam', () => {
    const fixed: RateBook = {
      ...bookNoGlobal,
      dhaga: { id: 'dhaga', current: 2, history: [{ rate: 2, from: '2025-01-01' }] },
      press: { id: 'press', current: 5, history: [{ rate: 5, from: '2025-01-01' }] },
    };
    expect(findMissingRates([mk('dhaga', 80), mk('press', 60)], fixed)).toEqual([]);
  });

  it('cutting aur office jama ki shikayat kabhi nahi (unka rate hota hi nahi)', () => {
    const jama = { ...mk('press', 50), stage: 'jama' as const };
    const cutting = { ...mk('press', 50), stage: 'cutting' as const };
    expect(findMissingRates([jama, cutting] as WorkEntry[], bookNoGlobal)).toEqual([]);
  });

  it('rate 0 par bhi batata hai (0 ka matlab "daala nahi")', () => {
    const zero: RateBook = {
      ...bookNoGlobal,
      dhaga: { id: 'dhaga', current: 0, history: [{ rate: 0, from: '2025-01-01' }] },
    };
    expect(findMissingRates([mk('dhaga', 80)], zero)).toEqual([{ kind: 'dhaga', pieces: 80 }]);
  });
});
