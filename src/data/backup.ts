import {
  collection, doc, documentId, getDocs, limit, orderBy, query, startAfter,
  writeBatch, type Firestore, type QueryConstraint, type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db } from '../firebase/app';
import { APP_VERSION } from '../firebase/config';
import { todayIST } from '../lib/tz';
import { C } from './core';

/** Backup mein ye saari collections jati hain (locks SABSE AAKHIR mein) */
export const BACKUP_COLLECTIONS: string[] = [
  C.users, C.logins, C.staff, C.staffSalaries, C.designs, C.designPhotos,
  C.designRates, C.globalRates, C.lots, C.entries, C.embIssues,
  C.attendance, C.kharchi, C.advances, C.payments, C.meta, C.locks,
];

export interface BackupFile {
  app: 'karkhana-hisab';
  version: string;
  takenAt: number;
  takenOn: string; // YYYY-MM-DD (IST)
  counts: Record<string, number>;
  data: Record<string, Record<string, unknown>[]>;
}

/**
 * Ek page mein kitne record. Firestore ek query mein 10,000 se zyada
 * nahi deta, isliye chhote page (2,000) mein padhte hain aur jodte jate hain.
 * Isse backup ki koi hadd nahi rehti -- 50,000 entry ho to bhi aa jayengi.
 */
export const PAGE = 2000;

/** Ek collection ka saara data, page-by-page */
export async function readWholeCollection(
  fs: Firestore,
  name: string,
  pageSize: number = PAGE,
): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  let cursor: QueryDocumentSnapshot | null = null;

  for (;;) {
    const parts: QueryConstraint[] = cursor
      ? [orderBy(documentId()), startAfter(cursor), limit(pageSize)]
      : [orderBy(documentId()), limit(pageSize)];
    const snap: QuerySnapshot = await getDocs(query(collection(fs, name), ...parts));

    for (const d of snap.docs) out.push({ __id: d.id, ...d.data() });

    if (snap.size < pageSize) break; // aakhri page aa gaya
    cursor = snap.docs[snap.size - 1];
  }
  return out;
}

/**
 * Saara data ek JSON mein (admin only -- rules se hi protected).
 *
 * `fs` dene ka option isliye hai ki test mein emulator ka Firestore
 * de sake (asli app mein default db() hi chalta hai).
 */
export async function exportAll(fs: Firestore = db()): Promise<BackupFile> {
  const data: Record<string, Record<string, unknown>[]> = {};
  const counts: Record<string, number> = {};

  for (const name of BACKUP_COLLECTIONS) {
    const rows = await readWholeCollection(fs, name);
    data[name] = rows;
    counts[name] = rows.length;
  }

  return {
    app: 'karkhana-hisab',
    version: APP_VERSION,
    takenAt: Date.now(),
    takenOn: todayIST(),
    counts,
    data,
  };
}

export function isBackupFile(x: unknown): x is BackupFile {
  const f = x as BackupFile;
  return Boolean(f && f.app === 'karkhana-hisab' && f.data && typeof f.data === 'object');
}

export function backupSummary(f: BackupFile): { name: string; n: number }[] {
  return Object.entries(f.counts ?? {})
    .filter(([, n]) => n > 0)
    .map(([name, n]) => ({ name, n }));
}

/**
 * Restore.
 *
 * Dhyan: `locks` SABSE AAKHIR mein likhte hain aur restore se PEHLE
 * purane locks hata dete hain. Warna rules (jo paid mahine ko lock karte hain)
 * entries/hazri/kharchi ka restore hi reject kar dete.
 */
export async function restoreAll(
  file: BackupFile,
  onProgress?: (done: number, total: number) => void,
  fs: Firestore = db(),
): Promise<number> {
  const total = Object.values(file.data).reduce((s, arr) => s + arr.length, 0);
  let done = 0;

  // 1) purane locks hatao (page-by-page, taki limit na phate)
  for (;;) {
    const snap = await getDocs(query(collection(fs, C.locks), limit(PAGE)));
    if (snap.empty) break;
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(fs);
      for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref);
      await batch.commit();
    }
    if (snap.size < PAGE) break;
  }

  // 2) locks ke alawa sab likho, locks SABSE AAKHIR mein
  const order = [...BACKUP_COLLECTIONS.filter((c) => c !== C.locks), C.locks];

  for (const name of order) {
    const rows = file.data[name] ?? [];
    for (let i = 0; i < rows.length; i += 400) {
      const chunk = rows.slice(i, i + 400);
      const batch = writeBatch(fs);
      for (const row of chunk) {
        const { __id, ...rest } = row as { __id?: string } & Record<string, unknown>;
        const r = __id ? doc(fs, name, __id) : doc(collection(fs, name));
        batch.set(r, rest);
      }
      await batch.commit();
      done += chunk.length;
      onProgress?.(done, total);
    }
  }
  return done;
}
