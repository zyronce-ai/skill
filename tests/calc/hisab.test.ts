import { describe, expect, it } from 'vitest';
import {
  buildHisab, advanceBalanceFor, carryInFor, isAdvanceCut, totalAdvanceCut,
} from '../../src/domain/hisab';
import type { RateBook } from '../../src/domain/earnings';
import {
  STAGE_ROLES, STAGE_STAFF_OPTIONAL,
  type Advance, type Attendance, type PaymentSnapshot, type Staff, type WorkEntry,
} from '../../src/domain/types';

const YM = '2026-11';

function staff(role: Staff['role'], id = 's1', name = 'Test'): Staff {
  return { id, name, role, active: true, joinedDate: '2025-01-01' };
}

function entry(p: Partial<WorkEntry> & Pick<WorkEntry, 'stage' | 'pieces'>): WorkEntry {
  return {
    id: Math.random().toString(36).slice(2),
    date: `${YM}-10`,
    ym: YM,
    lotId: 'L1',
    lotNo: '101',
    designId: 'd-g12',
    designCode: 'G-12',
    staffId: 's1',
    staffRole: 'karigar',
    createdBy: 'u1',
    ...p,
  } as WorkEntry;
}

/** G-12 = Rs 40, K-07 = Rs 25, dhaga = Rs 2, press = Rs 5 */
const book: RateBook = {
  silai: {
    'd-g12': { id: 'd-g12', current: 40, history: [{ rate: 40, from: '2025-01-01' }] },
    'd-k07': { id: 'd-k07', current: 25, history: [{ rate: 25, from: '2025-01-01' }] },
  },
  dhaga: { id: 'dhaga', current: 2, history: [{ rate: 2, from: '2025-01-01' }] },
  press: { id: 'press', current: 5, history: [{ rate: 5, from: '2025-01-01' }] },
};

const karigarEntries = [
  entry({ stage: 'silai', pieces: 60, designId: 'd-g12', designCode: 'G-12' }),
  entry({ stage: 'silai', pieces: 100, designId: 'd-k07', designCode: 'K-07' }),
];

describe('Checklist 5: karigar ki kamai, kharchi aur pura advance cut', () => {
  const card = buildHisab({
    staff: staff('karigar'),
    ym: YM,
    entries: karigarEntries,
    rates: book,
    monthlySalary: 0,
    attendance: [],
    kharchiTotal: 500,
    advanceBalanceBefore: 1000,
    carryInDeduction: 0,
  });

  it('60 x 40 + 100 x 25 = 4900', () => {
    expect(card.pieceEarnings).toBe(4900);
  });

  it('advance 1000 pura cut hota hai (auto)', () => {
    expect(card.advanceCut).toBe(1000);
    expect(card.advanceBalanceAfter).toBe(0);
  });

  it('dena hai = 3400', () => {
    expect(card.payable).toBe(3400);
    expect(card.isNegative).toBe(false);
    expect(card.carryOut).toBe(0);
  });

  it('design-wise line theek hai', () => {
    const g12 = card.perDesign.find((d) => d.designCode === 'G-12')!;
    const k07 = card.perDesign.find((d) => d.designCode === 'K-07')!;
    expect(g12.pieces).toBe(60);
    expect(g12.amount).toBe(2400);
    expect(k07.pieces).toBe(100);
    expect(k07.amount).toBe(2500);
    expect(card.stagePieces.silai).toBe(160);
  });
});

describe('Checklist 6: advance cut 400 -> 4000, balance 600 aage jata hai', () => {
  const card = buildHisab({
    staff: staff('karigar'),
    ym: YM,
    entries: karigarEntries,
    rates: book,
    monthlySalary: 0,
    attendance: [],
    kharchiTotal: 500,
    advanceBalanceBefore: 1000,
    carryInDeduction: 0,
    advanceCutOverride: 400,
  });

  it('dena hai 4000', () => {
    expect(card.payable).toBe(4000);
  });

  it('advance balance 600 bacha', () => {
    expect(card.advanceBalanceAfter).toBe(600);
  });

  it('balance se zyada cut nahi ho sakta', () => {
    const over = buildHisab({
      staff: staff('karigar'), ym: YM, entries: karigarEntries, rates: book,
      monthlySalary: 0, attendance: [], kharchiTotal: 500,
      advanceBalanceBefore: 1000, carryInDeduction: 0, advanceCutOverride: 5000,
    });
    expect(over.advanceCut).toBe(1000);
  });
});

describe('Checklist 7: master ki salary aur chhutti ki kataai', () => {
  const att = (kind: 'full' | 'half', day: string): Attendance => ({
    id: `s1_${YM}-${day}`, staffId: 's1', date: `${YM}-${day}`, ym: YM, kind,
  });

  it('salary 15000, 1 din chhutti -> 14500', () => {
    const card = buildHisab({
      staff: staff('master'), ym: YM, entries: [], rates: book,
      monthlySalary: 15000, attendance: [att('full', '05')],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.leaveDays).toBe(1);
    expect(card.leaveDeduction).toBe(500);
    expect(card.payable).toBe(14500);
  });

  it('1.5 din chhutti (1 full + 1 half) -> 14250', () => {
    const card = buildHisab({
      staff: staff('master'), ym: YM, entries: [], rates: book,
      monthlySalary: 15000, attendance: [att('full', '05'), att('half', '06')],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.leaveDays).toBe(1.5);
    expect(card.leaveDeduction).toBe(750);
    expect(card.payable).toBe(14250);
  });

  it('karigar par salary/chhutti ka asar nahi', () => {
    const card = buildHisab({
      staff: staff('karigar'), ym: YM, entries: karigarEntries, rates: book,
      monthlySalary: 15000, attendance: [att('full', '05')],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.salary).toBe(0);
    expect(card.leaveDeduction).toBe(0);
    expect(card.payable).toBe(4900);
  });
});

describe('Checklist 8: dhaga aur press ka hisab', () => {
  it('dhaga 80 x 2 = 160', () => {
    const card = buildHisab({
      staff: staff('dhaga'), ym: YM,
      entries: [entry({ stage: 'dhaga', pieces: 80, staffRole: 'dhaga' })],
      rates: book, monthlySalary: 0, attendance: [],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.pieceEarnings).toBe(160);
    expect(card.payable).toBe(160);
  });

  it('press 60 x 5 = 300', () => {
    const card = buildHisab({
      staff: staff('press'), ym: YM,
      entries: [entry({ stage: 'press', pieces: 60, staffRole: 'press' })],
      rates: book, monthlySalary: 0, attendance: [],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.pieceEarnings).toBe(300);
    expect(card.payable).toBe(300);
  });

  it('cutting aur office jama par piece ka paisa nahi', () => {
    const card = buildHisab({
      staff: staff('helper'), ym: YM,
      entries: [entry({ stage: 'cutting', pieces: 150, staffRole: 'helper' })],
      rates: book, monthlySalary: 9000, attendance: [],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.pieceEarnings).toBe(0);
    expect(card.payable).toBe(9000);
  });
});

describe('Q1 (a): kharchi kamai se zyada -> 0 dena, baaki agle mahine', () => {
  const card = buildHisab({
    staff: staff('karigar'), ym: YM,
    entries: [entry({ stage: 'silai', pieces: 10 })], // 10 x 40 = 400
    rates: book, monthlySalary: 0, attendance: [],
    kharchiTotal: 500, advanceBalanceBefore: 0, carryInDeduction: 0,
  });

  it('net minus 100 dikhta hai (red ke liye)', () => {
    expect(card.net).toBe(-100);
    expect(card.isNegative).toBe(true);
  });

  it('haath mein 0 dena hai', () => {
    expect(card.payable).toBe(0);
  });

  it('100 agle mahine jata hai', () => {
    expect(card.carryOut).toBe(100);
  });

  it('kharchi zyada ho to advance cut 0 hi rahega', () => {
    const c2 = buildHisab({
      staff: staff('karigar'), ym: YM,
      entries: [entry({ stage: 'silai', pieces: 10 })],
      rates: book, monthlySalary: 0, attendance: [],
      kharchiTotal: 500, advanceBalanceBefore: 1000, carryInDeduction: 0,
    });
    expect(c2.maxAdvanceCut).toBe(0);
    expect(c2.advanceCut).toBe(0);
    expect(c2.advanceBalanceAfter).toBe(1000);
  });

  it('agle mahine wo 100 kat jata hai', () => {
    const next = buildHisab({
      staff: staff('karigar'), ym: '2026-12',
      entries: [entry({ stage: 'silai', pieces: 10, date: '2026-12-05', ym: '2026-12' })],
      rates: book, monthlySalary: 0, attendance: [],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 100,
    });
    expect(next.carryInDeduction).toBe(100);
    expect(next.payable).toBe(300);
  });
});

describe('Advance balance aur carry forward ka jod', () => {
  const advances: Advance[] = [
    { id: 'a1', staffId: 's1', date: '2026-10-05', ym: '2026-10', amount: 1000 },
    { id: 'a2', staffId: 's1', date: '2026-11-08', ym: YM, amount: 500 },
    { id: 'a3', staffId: 's2', date: '2026-11-08', ym: YM, amount: 900 },
  ];
  const payments = [
    { staffId: 's1', ym: '2026-10', advanceCut: 400, carryOut: 150 } as PaymentSnapshot,
  ];

  it('balance = liya hua - paid mahine mein kata hua', () => {
    expect(advanceBalanceFor('s1', YM, advances, payments)).toBe(1100);
  });

  it('doosre staff ka advance mix nahi hota', () => {
    expect(advanceBalanceFor('s2', YM, advances, payments)).toBe(900);
  });

  it('pichhle mahine ka carryOut is mahine ka carryIn banta hai', () => {
    expect(carryInFor('s1', YM, payments)).toBe(150);
    expect(carryInFor('s2', YM, payments)).toBe(0);
  });
});

describe('Paid mahine mein kata hua advance delete nahi ho sakta', () => {
  const adv: Advance[] = [
    { id: 'a1', staffId: 's1', date: '2026-09-05', ym: '2026-09', amount: 1000 },
    { id: 'a2', staffId: 's1', date: '2026-10-05', ym: '2026-10', amount: 500 },
    { id: 'a3', staffId: 's1', date: '2026-11-05', ym: YM, amount: 800 },
  ];

  it('kuch bhi cut nahi hua -> sab delete ho sakte hain', () => {
    expect(isAdvanceCut('a1', adv, 0)).toBe(false);
    expect(isAdvanceCut('a3', adv, 0)).toBe(false);
  });

  it('600 cut hua -> pehli advance par kataai lagi hai, wo delete nahi hogi', () => {
    expect(isAdvanceCut('a1', adv, 600)).toBe(true);
    expect(isAdvanceCut('a2', adv, 600)).toBe(false);
    expect(isAdvanceCut('a3', adv, 600)).toBe(false);
  });

  it('1200 cut hua -> pehli poori aur doosri thodi kat gayi', () => {
    expect(isAdvanceCut('a1', adv, 1200)).toBe(true);
    expect(isAdvanceCut('a2', adv, 1200)).toBe(true);
    expect(isAdvanceCut('a3', adv, 1200)).toBe(false);
  });

  it('paid mahino ka cut jod leta hai', () => {
    const payments = [
      { staffId: 's1', ym: '2026-09', advanceCut: 400 } as PaymentSnapshot,
      { staffId: 's1', ym: '2026-10', advanceCut: 300 } as PaymentSnapshot,
      { staffId: 's2', ym: '2026-10', advanceCut: 900 } as PaymentSnapshot,
    ];
    expect(totalAdvanceCut('s1', payments)).toBe(700);
    expect(totalAdvanceCut('s2', payments)).toBe(900);
  });
});

describe('Office jama: naam record hota hai, par paisa NAHI banta', () => {
  it('office jama par koi bhi role chun sakte hain', () => {
    expect(STAGE_ROLES.jama).toEqual(
      expect.arrayContaining(['karigar', 'dhaga', 'press', 'master', 'helper']),
    );
  });

  it('aadmi likhna zaruri nahi hai (marzi se)', () => {
    expect(STAGE_STAFF_OPTIONAL.jama).toBe(true);
  });

  it('karigar ne office jama kiya to uski kamai 0 hi rehti hai', () => {
    const card = buildHisab({
      staff: staff('karigar'), ym: YM,
      entries: [entry({ stage: 'jama', pieces: 50, staffRole: 'karigar' })],
      rates: book, monthlySalary: 0, attendance: [],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.pieceEarnings).toBe(0);
    expect(card.payable).toBe(0);
    // par piece ka record dikhta hai
    expect(card.stagePieces.jama).toBe(50);
  });

  it('silai ki kamai par office jama ka koi asar nahi', () => {
    const card = buildHisab({
      staff: staff('karigar'), ym: YM,
      entries: [
        ...karigarEntries, // 4900
        entry({ stage: 'jama', pieces: 160, staffRole: 'karigar' }),
      ],
      rates: book, monthlySalary: 0, attendance: [],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.pieceEarnings).toBe(4900);
    expect(card.stagePieces.jama).toBe(160);
  });

  it('press man ne jama kiya to sirf press ka paisa banta hai', () => {
    const card = buildHisab({
      staff: staff('press'), ym: YM,
      entries: [
        entry({ stage: 'press', pieces: 60, staffRole: 'press' }),
        entry({ stage: 'jama', pieces: 60, staffRole: 'press' }),
      ],
      rates: book, monthlySalary: 0, attendance: [],
      kharchiTotal: 0, advanceBalanceBefore: 0, carryInDeduction: 0,
    });
    expect(card.pieceEarnings).toBe(300); // 60 x 5, jama ka kuch nahi
  });
});
