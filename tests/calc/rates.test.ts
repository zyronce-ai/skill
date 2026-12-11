import { describe, expect, it } from 'vitest';
import { pushRate, rateOn } from '../../src/domain/rates';
import { buildHisab } from '../../src/domain/hisab';
import type { RateBook } from '../../src/domain/earnings';
import type { Staff, WorkEntry } from '../../src/domain/types';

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
