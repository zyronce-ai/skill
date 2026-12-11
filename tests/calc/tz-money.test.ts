import { describe, expect, it } from 'vitest';
import {
  addMonths, defaultHisabYM, fmtDate, fmtMonth, isFuture, lastSundayIST,
  monthEnd, monthStart, prevYM, shiftDate, todayIST,
} from '../../src/lib/tz';
import { rupees, rupees2, round2 } from '../../src/lib/money';

describe('India time (Asia/Kolkata)', () => {
  it('UTC mein raat 20:00 par India mein agli tareekh ho jati hai', () => {
    // 10 Nov 2026, 20:00 UTC = 11 Nov 2026, 01:30 IST
    expect(todayIST(new Date('2026-11-10T20:00:00Z'))).toBe('2026-11-11');
  });

  it('UTC mein subah 02:00 par India mein wahi din', () => {
    expect(todayIST(new Date('2026-11-10T02:00:00Z'))).toBe('2026-11-10');
  });

  it('mahine ka last din theek nikalta hai (leap year bhi)', () => {
    expect(monthEnd('2026-02')).toBe('2026-02-28');
    expect(monthEnd('2028-02')).toBe('2028-02-29');
    expect(monthEnd('2026-11')).toBe('2026-11-30');
    expect(monthStart('2026-11')).toBe('2026-11-01');
  });

  it('mahina aage-piche karna', () => {
    expect(prevYM('2026-01')).toBe('2025-12');
    expect(addMonths('2026-11', 2)).toBe('2027-01');
    expect(addMonths('2026-01', -13)).toBe('2024-12');
  });

  it('hisab screen: 1-10 tareekh tak pichhla mahina', () => {
    expect(defaultHisabYM(new Date('2026-12-05T06:00:00Z'))).toBe('2026-11');
    expect(defaultHisabYM(new Date('2026-12-10T06:00:00Z'))).toBe('2026-11');
    expect(defaultHisabYM(new Date('2026-12-11T06:00:00Z'))).toBe('2026-12');
  });

  it('kharchi ke liye pichhla Sunday', () => {
    // 11 Dec 2026 = Friday -> pichhla Sunday 6 Dec
    expect(lastSundayIST(new Date('2026-12-11T06:00:00Z'))).toBe('2026-12-06');
    // 6 Dec 2026 khud Sunday hai
    expect(lastSundayIST(new Date('2026-12-06T06:00:00Z'))).toBe('2026-12-06');
  });

  it('aage ki date pakad leta hai', () => {
    const now = new Date('2026-12-11T06:00:00Z');
    expect(isFuture('2026-12-12', now)).toBe(true);
    expect(isFuture('2026-12-11', now)).toBe(false);
    expect(isFuture('2026-12-10', now)).toBe(false);
  });

  it('date DD/MM/YYYY mein dikhti hai', () => {
    expect(fmtDate('2026-12-11')).toBe('11/12/2026');
    expect(fmtMonth('2026-12')).toBe('12/2026');
    expect(fmtDate(null)).toBe('-');
  });

  it('date shift mahine ki hadd par bhi theek', () => {
    expect(shiftDate('2026-12-01', -1)).toBe('2026-11-30');
    expect(shiftDate('2026-02-28', 1)).toBe('2026-03-01');
  });
});

describe('Indian rupee format', () => {
  it('lakh wala comma theek lagta hai', () => {
    expect(rupees(125000)).toBe('\u20B91,25,000');
    expect(rupees(4900)).toBe('\u20B94,900');
    expect(rupees(0)).toBe('\u20B90');
  });

  it('minus amount ke aage minus aata hai', () => {
    expect(rupees(-100)).toBe('-\u20B9100');
  });

  it('do decimal wala format', () => {
    expect(rupees2(500.5)).toBe('\u20B9500.50');
  });

  it('round2 paise ki galti nahi karta', () => {
    expect(round2(15000 / 30 * 1.5)).toBe(750);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
});
