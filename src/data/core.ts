import {
  collection, doc, getDoc, getDocs, limit as qLimit, orderBy, query, where,
  type DocumentData, type Query, type QueryConstraint,
} from 'firebase/firestore';
import { db } from '../firebase/app';

/** Collection ke naam ek hi jagah */
export const C = {
  users: 'users',
  logins: 'logins',
  staff: 'staff',
  staffSalaries: 'staffSalaries',
  designs: 'designs',
  designPhotos: 'designPhotos',
  designRates: 'designRates',
  globalRates: 'globalRates',
  lots: 'lots',
  entries: 'entries',
  embIssues: 'embIssues',
  attendance: 'attendance',
  kharchi: 'kharchi',
  advances: 'advances',
  payments: 'payments',
  locks: 'locks',
  meta: 'meta',
} as const;

/** Ek hi jagah se limit, taki free plan ke reads kabhi na phate */
export const LIMITS = {
  lots: 300,
  entriesPerDay: 300,
  entriesPerLot: 1000,
  entriesPerMonth: 5000,
  report: 1000,
  staff: 200,
  designs: 300,
} as const;

export function col(name: string) {
  return collection(db(), name);
}

export function ref(name: string, id: string) {
  return doc(db(), name, id);
}

export function withId<T>(snap: { id: string; data: () => DocumentData }): T {
  return { id: snap.id, ...(snap.data() as object) } as T;
}

export async function getList<T>(q: Query<DocumentData>): Promise<T[]> {
  const snap = await getDocs(q);
  return snap.docs.map((d) => withId<T>(d));
}

export async function getOne<T>(name: string, id: string): Promise<T | null> {
  const snap = await getDoc(ref(name, id));
  return snap.exists() ? withId<T>(snap) : null;
}

export function q(name: string, ...parts: QueryConstraint[]) {
  return query(col(name), ...parts);
}

export { where, orderBy, qLimit };
