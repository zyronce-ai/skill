import {
  deleteDoc, doc, getDoc, getDocs, increment, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/app';
import { emptyCounters } from '../domain/chain';
import type {
  Attendance, Design, DesignPhoto, EmbIssue, Lot, Stage, Staff, WorkEntry,
} from '../domain/types';
import { ymOf } from '../lib/tz';
import { C, LIMITS, col, getList, getOne, orderBy, q, qLimit, ref, where } from './core';

// =========================== STAFF ===========================

export async function listStaff(): Promise<Staff[]> {
  return getList<Staff>(q(C.staff, orderBy('name'), qLimit(LIMITS.staff)));
}

export async function saveStaff(id: string | null, data: Omit<Staff, 'id'>) {
  const payload = {
    name: data.name.trim(),
    phone: data.phone?.trim() || '',
    role: data.role,
    active: data.active,
    joinedDate: data.joinedDate,
    ...(id ? { updatedAt: Date.now() } : { createdAt: Date.now() }),
  };
  if (id) {
    await updateDoc(ref(C.staff, id), payload);
    return id;
  }
  const newRef = doc(col(C.staff));
  await setDoc(newRef, payload);
  return newRef.id;
}

// =========================== DESIGNS ===========================

export async function listDesigns(): Promise<Design[]> {
  return getList<Design>(q(C.designs, orderBy('codeLower'), qLimit(LIMITS.designs)));
}

export async function designCodeTaken(code: string, exceptId?: string): Promise<boolean> {
  const snap = await getDocs(q(C.designs, where('codeLower', '==', code.trim().toLowerCase()), qLimit(2)));
  return snap.docs.some((d) => d.id !== exceptId);
}

export async function saveDesign(id: string | null, data: Omit<Design, 'id' | 'codeLower'>) {
  const payload = {
    category: data.category,
    code: data.code.trim(),
    codeLower: data.code.trim().toLowerCase(),
    name: data.name?.trim() || '',
    active: data.active,
    hasPhoto: data.hasPhoto,
    ...(id ? { updatedAt: Date.now() } : { createdAt: Date.now() }),
  };
  if (id) {
    await updateDoc(ref(C.designs, id), payload);
    return id;
  }
  const newRef = doc(col(C.designs));
  await setDoc(newRef, payload);
  return newRef.id;
}

/** Photo alag doc mein hai, isliye list halki rehti hai (zarurat par hi load) */
export async function getDesignPhoto(designId: string): Promise<DesignPhoto | null> {
  return getOne<DesignPhoto>(C.designPhotos, designId);
}

export async function saveDesignPhoto(designId: string, b64: string, w: number, h: number) {
  await setDoc(ref(C.designPhotos, designId), {
    b64, bytes: b64.length, w, h, updatedAt: Date.now(),
  });
  await updateDoc(ref(C.designs, designId), { hasPhoto: true });
}

export async function deleteDesignPhoto(designId: string) {
  await deleteDoc(ref(C.designPhotos, designId));
  await updateDoc(ref(C.designs, designId), { hasPhoto: false });
}

// =========================== LOTS ===========================

export async function listLots(): Promise<Lot[]> {
  return getList<Lot>(q(C.lots, orderBy('createdAt', 'desc'), qLimit(LIMITS.lots)));
}

export async function getLot(id: string): Promise<Lot | null> {
  return getOne<Lot>(C.lots, id);
}

export async function lotNoTaken(lotNo: string, exceptId?: string): Promise<boolean> {
  const snap = await getDocs(q(C.lots, where('lotNoLower', '==', lotNo.trim().toLowerCase()), qLimit(2)));
  return snap.docs.some((d) => d.id !== exceptId);
}

export type LotInput = Omit<Lot, 'id' | 'lotNoLower' | 'c' | 'cs' | 'emb' | 'createdAt' | 'updatedAt'>;

export async function saveLot(id: string | null, data: LotInput) {
  const base = {
    lotNo: data.lotNo.trim(),
    lotNoLower: data.lotNo.trim().toLowerCase(),
    designId: data.designId,
    designCode: data.designCode,
    category: data.category,
    embVendor: data.embVendor?.trim() || '',
    fabricMeters: Number(data.fabricMeters) || 0,
    targetPieces: Math.round(Number(data.targetPieces) || 0),
    receivedDate: data.receivedDate,
    notes: data.notes?.trim() || '',
    status: data.status,
    sizeTargets: data.sizeTargets ?? {},
  };
  if (id) {
    await updateDoc(ref(C.lots, id), { ...base, updatedAt: Date.now() });
    return id;
  }
  const newRef = doc(col(C.lots));
  await setDoc(newRef, {
    ...base,
    c: emptyCounters(),
    emb: { sent: 0, returned: 0 },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  return newRef.id;
}

export async function setLotStatus(id: string, status: 'open' | 'closed') {
  await updateDoc(ref(C.lots, id), { status, updatedAt: Date.now() });
}

// =========================== ENTRIES ===========================

export async function entriesByDate(date: string): Promise<WorkEntry[]> {
  return getList<WorkEntry>(q(C.entries, where('date', '==', date), qLimit(LIMITS.entriesPerDay)));
}

export async function entriesByLot(lotId: string): Promise<WorkEntry[]> {
  return getList<WorkEntry>(
    q(C.entries, where('lotId', '==', lotId), orderBy('date', 'desc'), qLimit(LIMITS.entriesPerLot)),
  );
}

export async function entriesByMonth(ym: string): Promise<WorkEntry[]> {
  return getList<WorkEntry>(
    q(C.entries, where('ym', '==', ym), orderBy('staffId'), qLimit(LIMITS.entriesPerMonth)),
  );
}

export async function entriesByRange(from: string, to: string, max = LIMITS.report): Promise<WorkEntry[]> {
  return getList<WorkEntry>(
    q(C.entries, where('date', '>=', from), where('date', '<=', to), orderBy('date', 'desc'), qLimit(max)),
  );
}

export type EntryInput = Omit<WorkEntry, 'id' | 'ym' | 'createdAt'>;

/**
 * Entry aur lot ka counter EK HI BATCH mein jate hain.
 * Isliye total aur entries kabhi alag-alag nahi ho sakte.
 */
export async function addEntry(input: EntryInput): Promise<string> {
  const batch = writeBatch(db());
  const entryRef = doc(col(C.entries));
  const pieces = Math.round(input.pieces);

  batch.set(entryRef, {
    date: input.date,
    ym: ymOf(input.date),
    stage: input.stage,
    lotId: input.lotId,
    lotNo: input.lotNo,
    designId: input.designId,
    designCode: input.designCode,
    staffId: input.staffId ?? null,
    staffRole: input.staffRole ?? null,
    size: input.size ?? null,
    pieces,
    createdBy: input.createdBy,
    createdAt: Date.now(),
  });

  // Lot ka total, aur size diya ho to us SIZE ka total bhi -- usi batch mein
  const lotUpdate: Record<string, unknown> = {
    [`c.${input.stage}`]: increment(pieces),
    updatedAt: Date.now(),
  };
  if (input.size) lotUpdate[`cs.${input.size}.${input.stage}`] = increment(pieces);

  batch.update(ref(C.lots, input.lotId), lotUpdate);
  await batch.commit();
  return entryRef.id;
}

/** Delete bhi usi batch mein counter ghatata hai (checklist 12) */
export async function deleteEntry(entry: WorkEntry) {
  const batch = writeBatch(db());
  const pieces = Math.round(entry.pieces);
  batch.delete(ref(C.entries, entry.id));

  const lotUpdate: Record<string, unknown> = {
    [`c.${entry.stage}`]: increment(-pieces),
    updatedAt: Date.now(),
  };
  if (entry.size) lotUpdate[`cs.${entry.size}.${entry.stage}`] = increment(-pieces);

  batch.update(ref(C.lots, entry.lotId), lotUpdate);
  await batch.commit();
}

// =========================== EMBROIDERY ===========================

export async function embByLot(lotId: string): Promise<EmbIssue[]> {
  return getList<EmbIssue>(
    q(C.embIssues, where('lotId', '==', lotId), orderBy('date', 'desc'), qLimit(500)),
  );
}

export async function addEmb(input: Omit<EmbIssue, 'id'>) {
  const batch = writeBatch(db());
  const r = doc(col(C.embIssues));
  batch.set(r, { ...input, pieces: Math.round(input.pieces), createdAt: Date.now() });
  batch.update(ref(C.lots, input.lotId), {
    [`emb.${input.kind}`]: increment(Math.round(input.pieces)),
    updatedAt: Date.now(),
  });
  await batch.commit();
  return r.id;
}

export async function deleteEmb(item: EmbIssue) {
  const batch = writeBatch(db());
  batch.delete(ref(C.embIssues, item.id));
  batch.update(ref(C.lots, item.lotId), {
    [`emb.${item.kind}`]: increment(-Math.round(item.pieces)),
    updatedAt: Date.now(),
  });
  await batch.commit();
}

// =========================== HAZRI ===========================

export function attendanceId(staffId: string, date: string) {
  return `${staffId}_${date}`;
}

export async function attendanceByMonth(ym: string): Promise<Attendance[]> {
  return getList<Attendance>(q(C.attendance, where('ym', '==', ym), orderBy('date', 'desc'), qLimit(2000)));
}

export async function setLeave(staffId: string, date: string, kind: 'full' | 'half', uid: string) {
  const id = attendanceId(staffId, date);
  const existed = (await getDoc(ref(C.attendance, id))).exists();
  await setDoc(ref(C.attendance, id), {
    staffId, date, ym: ymOf(date), kind, createdBy: uid, createdAt: Date.now(),
  });
  return existed; // true = update hua, false = naya laga
}

export async function deleteLeave(id: string) {
  await deleteDoc(ref(C.attendance, id));
}

// =========================== LOCK (paid mahina) ===========================

export function lockDocId(staffId: string, ym: string) {
  return `${staffId}_${ym}`;
}

export async function isMonthLocked(staffId: string, ym: string): Promise<boolean> {
  const snap = await getDoc(ref(C.locks, lockDocId(staffId, ym)));
  return snap.exists();
}

/** Us mahine ke jitne staff paid ho chuke hain, unki id list */
export async function listLocks(ym: string): Promise<string[]> {
  const snap = await getDocs(q(C.locks, where('ym', '==', ym), qLimit(500)));
  return snap.docs.map((d) => (d.data() as { staffId: string }).staffId);
}

export type { Stage };
