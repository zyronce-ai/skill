import { round2, roundRupee } from '../lib/money';
import { monthEnd, prevYM } from '../lib/tz';
import { groupByDesign, piecesByStage, totalPieceEarnings, type DesignLine, type RateBook } from './earnings';
import { leaveDaysOf, leaveDeduction } from './salary';
import { SALARIED_ROLES, type Advance, type Attendance, type PaymentSnapshot, type Staff, type Stage, type WorkEntry } from './types';

export interface HisabInput {
  staff: Staff;
  ym: string;
  entries: WorkEntry[]; // sirf is staff ki, sirf is mahine ki
  rates: RateBook;
  monthlySalary: number; // master/helper ke liye, baaki ke liye 0
  attendance: Attendance[];
  kharchiTotal: number;
  advanceBalanceBefore: number;
  /** Pichhle mahine se aaya hua minus (Q1 = carry forward) */
  carryInDeduction: number;
  /** Admin ne box mein jo likha; undefined = auto (jitna ho sake) */
  advanceCutOverride?: number;
}

export interface HisabCard {
  staffId: string;
  staffName: string;
  staffRole: Staff['role'];
  ym: string;
  stagePieces: Partial<Record<Stage, number>>;
  perDesign: DesignLine[];
  pieceEarnings: number;
  salary: number;
  leaveDays: number;
  leaveDeduction: number;
  kharchi: number;
  carryInDeduction: number;
  /** Advance cut se pehle kitna banta hai */
  beforeAdvance: number;
  advanceBalanceBefore: number;
  /** Jitna max cut kar sakte hain (pay ko minus mein le jaye bina) */
  maxAdvanceCut: number;
  advanceCut: number;
  advanceBalanceAfter: number;
  /** Asli hisab (minus bhi ho sakta hai) */
  net: number;
  /** Jo haath mein dena hai (minus kabhi nahi, minus agle mahine jata hai) */
  payable: number;
  /** Agle mahine kat jane wala amount */
  carryOut: number;
  isNegative: boolean;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function buildHisab(input: HisabInput): HisabCard {
  const {
    staff, ym, entries, rates, monthlySalary, attendance,
    kharchiTotal, advanceBalanceBefore, carryInDeduction, advanceCutOverride,
  } = input;

  const salaried = SALARIED_ROLES.includes(staff.role);
  const salary = salaried ? roundRupee(monthlySalary ?? 0) : 0;

  const leaveDays = salaried ? leaveDaysOf(attendance) : 0;
  const deduction = salaried ? roundRupee(leaveDeduction(salary, leaveDays)) : 0;

  const pieceEarnings = roundRupee(totalPieceEarnings(entries, rates));

  const beforeAdvance = round2(pieceEarnings + salary - deduction - kharchiTotal - (carryInDeduction ?? 0));

  const balance = Math.max(0, advanceBalanceBefore ?? 0);
  const maxAdvanceCut = clamp(Math.max(0, beforeAdvance), 0, balance);

  const advanceCut =
    advanceCutOverride === undefined || advanceCutOverride === null
      ? maxAdvanceCut
      : clamp(roundRupee(advanceCutOverride), 0, balance);

  const net = round2(beforeAdvance - advanceCut);
  const payable = net < 0 ? 0 : net;
  const carryOut = net < 0 ? round2(-net) : 0;

  return {
    staffId: staff.id,
    staffName: staff.name,
    staffRole: staff.role,
    ym,
    stagePieces: piecesByStage(entries),
    perDesign: groupByDesign(entries, rates),
    pieceEarnings,
    salary,
    leaveDays,
    leaveDeduction: deduction,
    kharchi: roundRupee(kharchiTotal ?? 0),
    carryInDeduction: roundRupee(carryInDeduction ?? 0),
    beforeAdvance,
    advanceBalanceBefore: balance,
    maxAdvanceCut,
    advanceCut,
    advanceBalanceAfter: round2(balance - advanceCut),
    net,
    payable,
    carryOut,
    isNegative: net < 0,
  };
}

/**
 * Advance ka chalu balance = jitna advance liya (is mahine ke end tak)
 *                           - jitna PAID mahino mein kaata gaya (is mahine se pehle).
 */
export function advanceBalanceFor(
  staffId: string,
  ym: string,
  advances: Advance[],
  payments: PaymentSnapshot[],
): number {
  const end = monthEnd(ym);
  const taken = advances
    .filter((a) => a.staffId === staffId && a.date <= end)
    .reduce((s, a) => s + a.amount, 0);
  const cut = payments
    .filter((p) => p.staffId === staffId && p.ym < ym)
    .reduce((s, p) => s + (p.advanceCut ?? 0), 0);
  return round2(Math.max(0, taken - cut));
}

/** Pichhle mahine ka bacha hua minus, jo is mahine kat jayega */
export function carryInFor(staffId: string, ym: string, payments: PaymentSnapshot[]): number {
  const prev = prevYM(ym);
  const p = payments.find((x) => x.staffId === staffId && x.ym === prev);
  return round2(p?.carryOut ?? 0);
}

export function snapshotFrom(card: HisabCard, paidBy: string, appVersion?: string): Omit<PaymentSnapshot, 'id'> {
  return {
    staffId: card.staffId,
    staffName: card.staffName,
    staffRole: card.staffRole,
    ym: card.ym,
    stagePieces: card.stagePieces,
    perDesign: card.perDesign.map((d) => ({
      stage: d.stage, designId: d.designId, designCode: d.designCode,
      pieces: d.pieces, rate: d.rate, amount: d.amount,
    })),
    pieceEarnings: card.pieceEarnings,
    salary: card.salary,
    leaveDays: card.leaveDays,
    leaveDeduction: card.leaveDeduction,
    kharchi: card.kharchi,
    advanceBalanceBefore: card.advanceBalanceBefore,
    advanceCut: card.advanceCut,
    carryInDeduction: card.carryInDeduction,
    carryOut: card.carryOut,
    netPay: card.payable,
    paidAt: Date.now(),
    paidBy,
    appVersion,
  };
}

export function lockId(staffId: string, ym: string): string {
  return `${staffId}_${ym}`;
}

/**
 * Ye advance paid mahine mein (poora ya thoda) kat chuka hai?
 * Niyam: advances purani-se-nayi kat-ti hain. Jitna total cut PAID mahino mein
 * hua hai, wo pehle purani advance ko khatam karta hai.
 * Is advance se PEHLE wali advances ka jod totalCut se kam hai, matlab
 * is advance par bhi kataai lag chuki hai -> delete mana.
 */
export function isAdvanceCut(
  advanceId: string,
  staffAdvances: Advance[],
  totalCutInPaidMonths: number,
): boolean {
  const sorted = [...staffAdvances].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1,
  );
  let before = 0;
  for (const a of sorted) {
    if (a.id === advanceId) return totalCutInPaidMonths > before;
    before += a.amount;
  }
  return false;
}

/** Kisi staff ke saare paid mahino ka advance cut ka jod */
export function totalAdvanceCut(staffId: string, payments: PaymentSnapshot[]): number {
  return round2(
    payments.filter((p) => p.staffId === staffId).reduce((s, p) => s + (p.advanceCut ?? 0), 0),
  );
}
