import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, type Firestore } from 'firebase/firestore';

export const PROJECT_ID = 'karkhana-test';

export const ADMIN_UID = 'uid-admin';
export const SUP_UID = 'uid-supervisor';
export const DISABLED_UID = 'uid-disabled';
export const STRANGER_UID = 'uid-stranger'; // login hai, par users/ doc nahi

export const YM = '2026-11';
export const D1 = '2026-11-10';

export async function makeEnv(): Promise<RulesTestEnvironment> {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8085';
  const [h, p] = host.split(':');
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
      host: h,
      port: Number(p),
    },
  });
}

/** Rules bypass karke seed data daalo */
export async function seed(env: RulesTestEnvironment) {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;

    await setDoc(doc(db, 'users', ADMIN_UID), {
      username: 'malik', name: 'Malik', role: 'admin', disabled: false, createdAt: Date.now(),
    });
    await setDoc(doc(db, 'users', SUP_UID), {
      username: 'raju', name: 'Raju', role: 'supervisor', disabled: false, createdAt: Date.now(),
    });
    await setDoc(doc(db, 'users', DISABLED_UID), {
      username: 'bandkiya', name: 'Band Kiya', role: 'supervisor', disabled: true, createdAt: Date.now(),
    });

    await setDoc(doc(db, 'staff', 'st-karigar'), {
      name: 'Ramu', role: 'karigar', active: true, joinedDate: '2025-01-01',
    });
    await setDoc(doc(db, 'staff', 'st-master'), {
      name: 'Mastro', role: 'master', active: true, joinedDate: '2025-01-01',
    });

    await setDoc(doc(db, 'staffSalaries', 'st-master'), {
      current: 15000, history: [{ rate: 15000, from: '2025-01-01' }],
    });

    await setDoc(doc(db, 'designs', 'd-g12'), {
      category: 'gown', code: 'G-12', codeLower: 'g-12', active: true, hasPhoto: false,
    });
    await setDoc(doc(db, 'designPhotos', 'd-g12'), { b64: 'xx', bytes: 10, w: 400, h: 300 });
    await setDoc(doc(db, 'designRates', 'd-g12'), {
      current: 40, history: [{ rate: 40, from: '2025-01-01' }],
    });
    await setDoc(doc(db, 'globalRates', 'dhaga'), {
      current: 2, history: [{ rate: 2, from: '2025-01-01' }],
    });
    await setDoc(doc(db, 'globalRates', 'press'), {
      current: 5, history: [{ rate: 5, from: '2025-01-01' }],
    });

    await setDoc(doc(db, 'lots', 'L1'), {
      lotNo: '101', lotNoLower: '101', designId: 'd-g12', designCode: 'G-12', category: 'gown',
      embVendor: 'Imran bhai', fabricMeters: 300, targetPieces: 150, receivedDate: '2026-11-01',
      status: 'open', c: { cutting: 150, silai: 110, dhaga: 80, press: 60, jama: 50 },
      emb: { sent: 8, returned: 5 },
    });
    await setDoc(doc(db, 'lots', 'L-closed'), {
      lotNo: '99', lotNoLower: '99', designId: 'd-g12', designCode: 'G-12', category: 'gown',
      embVendor: 'x', fabricMeters: 10, targetPieces: 10, receivedDate: '2026-10-01',
      status: 'closed', c: { cutting: 10, silai: 10, dhaga: 10, press: 10, jama: 10 },
      emb: { sent: 0, returned: 0 },
    });
    await setDoc(doc(db, 'lots', 'L-empty'), {
      lotNo: '102', lotNoLower: '102', designId: 'd-g12', designCode: 'G-12', category: 'gown',
      embVendor: 'x', fabricMeters: 10, targetPieces: 10, receivedDate: '2026-11-01',
      status: 'open', c: { cutting: 0, silai: 0, dhaga: 0, press: 0, jama: 0 },
      emb: { sent: 0, returned: 0 },
    });

    await setDoc(doc(db, 'entries', 'e-free'), entryData('st-karigar', SUP_UID));
    await setDoc(doc(db, 'entries', 'e-locked'), entryData('st-locked', SUP_UID));

    await setDoc(doc(db, 'attendance', `st-master_${D1}`), {
      staffId: 'st-master', date: D1, ym: YM, kind: 'full',
    });
    await setDoc(doc(db, 'attendance', `st-lockmaster_${D1}`), {
      staffId: 'st-lockmaster', date: D1, ym: YM, kind: 'full',
    });

    await setDoc(doc(db, 'kharchi', 'k1'), {
      staffId: 'st-karigar', date: '2026-11-08', ym: YM, amount: 500,
    });
    await setDoc(doc(db, 'kharchi', 'k-locked'), {
      staffId: 'st-locked', date: '2026-11-08', ym: YM, amount: 500,
    });
    await setDoc(doc(db, 'advances', 'a1'), {
      staffId: 'st-karigar', date: '2026-11-05', ym: YM, amount: 1000,
    });
    await setDoc(doc(db, 'payments', `st-locked_${YM}`), {
      staffId: 'st-locked', ym: YM, netPay: 3400, paidAt: Date.now(), paidBy: ADMIN_UID,
    });
    await setDoc(doc(db, 'meta', 'backup'), { lastBackupAt: Date.now() });

    // Ye do staff ka ye mahina PAID hai
    await setDoc(doc(db, 'locks', `st-locked_${YM}`), { paid: true, paidAt: Date.now() });
    await setDoc(doc(db, 'locks', `st-lockmaster_${YM}`), { paid: true, paidAt: Date.now() });
  });
}

export function entryData(staffId: string | null, createdBy: string, extra: Record<string, unknown> = {}) {
  return {
    date: D1,
    ym: YM,
    stage: 'silai',
    lotId: 'L1',
    lotNo: '101',
    designId: 'd-g12',
    designCode: 'G-12',
    staffId,
    staffRole: 'karigar',
    pieces: 10,
    createdBy,
    createdAt: Date.now(),
    ...extra,
  };
}
