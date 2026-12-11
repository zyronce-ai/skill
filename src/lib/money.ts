/** Indian format paisa: Rs 1,25,000 */

const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Sabse zyada use hone wala: pure rupaye, Rs ke saath */
export function rupees(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  const neg = v < 0;
  const s = `\u20B9${nf0.format(Math.round(Math.abs(v)))}`;
  return neg ? `-${s}` : s;
}

/** Do decimal ke saath (jahan exact dikhana hai) */
export function rupees2(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  const neg = v < 0;
  const s = `\u20B9${nf2.format(Math.abs(v))}`;
  return neg ? `-${s}` : s;
}

export function num(n: number | null | undefined): string {
  return nf0.format(Number(n ?? 0));
}

/** 2 decimal tak round (hisab ke beech mein) */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Dikhane ke liye poora rupaya */
export function roundRupee(n: number): number {
  return Math.round(n);
}
