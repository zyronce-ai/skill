import { round2, roundRupee } from '../lib/money';
import type { Attendance } from './types';

/** Full day = 1, Half day = 0.5 */
export function leaveDaysOf(list: Pick<Attendance, 'kind'>[]): number {
  return list.reduce((s, a) => s + (a.kind === 'half' ? 0.5 : 1), 0);
}

/**
 * Chhutti ki kataai = monthly salary / 30 * leave days.
 * Hisab 2 decimal tak, dikhane ke liye poora rupaya.
 */
export function leaveDeduction(monthlySalary: number, leaveDays: number): number {
  if (!monthlySalary || !leaveDays) return 0;
  return round2((monthlySalary / 30) * leaveDays);
}

export function leaveDeductionRupee(monthlySalary: number, leaveDays: number): number {
  return roundRupee(leaveDeduction(monthlySalary, leaveDays));
}
