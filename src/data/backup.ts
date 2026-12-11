import {
  collection, doc, getDocs, limit, query, writeBatch, type Firestore,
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
 * Saara data ek JSON mein (admin only -- rules se hi protected).
 *
 * `fs` dene ka option isliye hai ki test mein emulator ka Firestore
 * de sake (asli app mein default db() hi chalta hai).
 */
export async function exportAll(fs: Firestore = db()): Promise<BackupFile> {
  const data: Record<string, Record<string, unknown>[]> = {};
  const counts: Record<string, number> = {};

  for (const name of BACKUP_COLLECTIONS) {
    const snap = await getDocs(query(collection(fs, name), limit(20000)));
    data[name] = snap.docs.map((d) => ({ __id: d.id, ...d.data() }));
    counts[name] = snap.docs.length;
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

  // 1) purane locks hatao
  const oldLocks = await getDocs(query(collection(fs, C.locks), limit(5000)));
  for (let i = 0; i < oldLocks.docs.length; i += 400) {
    const batch = writeBatch(fs);
    for (const d of oldLocks.docs.slice(i, i + 400)) batch.delete(d.ref);
    await batch.commit();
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
