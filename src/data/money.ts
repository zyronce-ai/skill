/**
 * SIRF ADMIN ka data. Supervisor ke login par ye functions
 * Firestore rules se hi reject ho jate hain (sirf UI chhupana kaafi nahi).
 */
import { deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/app';
import { pushRate } from '../domain/rates';
import type { Advance, Kharchi, PaymentSnapshot, RateDoc, RatePoint, SalaryDoc } from '../domain/types';
import { emptyRateBook, type RateBook } from '../domain/earnings';
import { ymOf } from '../lib/tz';
import { C, LIMITS, col, getList, getOne, orderBy, q, qLimit, ref, where } from './core';
import { lockDocId } from './work';

// =========================== RATES ===========================

export async function getDesignRates(): Promise<Record<string, RateDoc>> {
  const list = await getList<RateDoc>(q(C.designRates, qLimit(LIMITS.designs)));
  const out: Record<string, RateDoc> = {};
  for (const r of list) out[r.id] = r;
  return out;
}

export async function getDesignRate(designId: string): Promise<RateDoc | null> {
  return getOne<RateDoc>(C.designRates, designId);
}

export async function setDesignRate(designId: string, rate: number, from: string) {
  const cur = await getDesignRate(designId);
  const history = pushRate(cur?.history, rate, from);
  await setDoc(ref(C.designRates, designId), { current: rate, history, updatedAt: Date.now() });
}

export async function getGlobalRate(kind: 'dhaga' | 'press'): Promise<RateDoc | null> {
  return getOne<RateDoc>(C.globalRates, kind);
}

export async function setGlobalRate(kind: 'dhaga' | 'press', rate: number, from: string) {
  const cur = await getGlobalRate(kind);
  const history = pushRate(cur?.history, rate, from);
  await setDoc(ref(C.globalRates, kind), { current: rate, history, updatedAt: Date.now() });
}

/** Hisab/report ke liye saare rate ek saath (chhoti collections, kam reads) */
export async function loadRateBook(): Promise<RateBook> {
  const book = emptyRateBook();
  const [designs, dhaga, press] = await Promise.all([
    getDesignRates(),
    getGlobalRate('dhaga'),
    getGlobalRate('press'),
  ]);
  book.silai = designs;
  book.dhaga = dhaga;
  book.press = press;
  return book;
}

// =========================== SALARY ===========================

export async function getSalaries(): Promise<Record<string, SalaryDoc>> {
  const list = await getList<SalaryDoc>(q(C.staffSalaries, qLimit(LIMITS.staff)));
  const out: Record<string, SalaryDoc> = {};
  for (const s of list) out[s.id] = s;
  return out;
}

export async function setSalary(staffId: string, salary: number, from: string) {
  const cur = await getOne<SalaryDoc>(C.staffSalaries, staffId);
  const history: RatePoint[] = pushRate(cur?.history, salary, from);
  await setDoc(ref(C.staffSalaries, staffId), { current: salary, history, updatedAt: Date.now() });
}

// =========================== KHARCHI ===========================

export async function kharchiByMonth(ym: string): Promise<Kharchi[]> {
  return getList<Kharchi>(q(C.kharchi, where('ym', '==', ym), qLimit(2000)));
}

/** Sunday wali screen: ek button se sirf bhare hue box save hote hain */
export async function saveKharchiMany(
  date: string,
  rows: { staffId: string; amount: number }[],
  uid: string,
) {
  const filled = rows.filter((r) => Number(r.amount) > 0);
  if (!filled.length) return 0;
  const batch = writeBatch(db());
  for (const r of filled) {
    batch.set(doc(col(C.kharchi)), {
      staffId: r.staffId,
      date,
      ym: ymOf(date),
      amount: Math.round(Number(r.amount)),
      createdBy: uid,
      createdAt: Date.now(),
    });
  }
  await batch.commit();
  return filled.length;
}

export async function deleteKharchi(id: string) {
  await deleteDoc(ref(C.kharchi, id));
}

// =========================== ADVANCE ===========================

export async function advancesAll(): Promise<Advance[]> {
  return getList<Advance>(q(C.advances, orderBy('date', 'desc'), qLimit(2000)));
}

export async function advancesByMonth(ym: string): Promise<Advance[]> {
  return getList<Advance>(q(C.advances, where('ym', '==', ym), qLimit(1000)));
}

export async function addAdvance(staffId: string, date: string, amount: number, note: string, uid: string) {
  const r = doc(col(C.advances));
  await setDoc(r, {
    staffId, date, ym: ymOf(date), amount: Math.round(amount),
    note: note.trim(), createdBy: uid, createdAt: Date.now(),
  });
  return r.id;
}

export async function deleteAdvance(id: string) {
  await deleteDoc(ref(C.advances, id));
}

// =========================== PAYMENTS + LOCK ===========================

export async function paymentsAll(): Promise<PaymentSnapshot[]> {
  return getList<PaymentSnapshot>(q(C.payments, orderBy('ym', 'desc'), qLimit(3000)));
}

export async function paymentsByMonth(ym: string): Promise<PaymentSnapshot[]> {
  return getList<PaymentSnapshot>(q(C.payments, where('ym', '==', ym), qLimit(500)));
}

export function paymentId(staffId: string, ym: string) {
  return `${staffId}_${ym}`;
}

/**
 * "Paid karo": snapshot + lock EK BATCH mein.
 * Lock lagne ke baad us aadmi ka us mahine ka data rules se hi band ho jata hai.
 */
export async function markPaid(snap: Omit<PaymentSnapshot, 'id'>) {
  const batch = writeBatch(db());
  batch.set(ref(C.payments, paymentId(snap.staffId, snap.ym)), snap);
  batch.set(ref(C.locks, lockDocId(snap.staffId, snap.ym)), {
    paid: true, paidAt: snap.paidAt, staffId: snap.staffId, ym: snap.ym,
  });
  await batch.commit();
}

/** "Paid hatao": snapshot aur lock dono hat jate hain */
export async function undoPaid(staffId: string, ym: string) {
  const batch = writeBatch(db());
  batch.delete(ref(C.payments, paymentId(staffId, ym)));
  batch.delete(ref(C.locks, lockDocId(staffId, ym)));
  await batch.commit();
}

// =========================== META (backup reminder) ===========================

export interface BackupMeta {
  id: string;
  lastBackupAt?: number;
  lastBackupBy?: string;
}

export async function getBackupMeta(): Promise<BackupMeta | null> {
  const snap = await getDoc(ref(C.meta, 'backup'));
  return snap.exists() ? ({ id: 'backup', ...snap.data() } as BackupMeta) : null;
}

export async function touchBackupMeta(uid: string) {
  await setDoc(ref(C.meta, 'backup'), { lastBackupAt: Date.now(), lastBackupBy: uid });
}

export { getDocs, updateDoc };
