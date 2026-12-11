import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, type Firestore } from 'firebase/firestore';
import {
  exportAll, isBackupFile, backupSummary, restoreAll, readWholeCollection, PAGE,
} from '../../src/data/backup';
import { ADMIN_UID, makeEnv, seed, SUP_UID, YM } from './helpers';

let env: RulesTestEnvironment;

const asAdmin = () => env.authenticatedContext(ADMIN_UID).firestore() as unknown as Firestore;
const asSup = () => env.authenticatedContext(SUP_UID).firestore() as unknown as Firestore;

beforeEach(async () => {
  if (!env) env = await makeEnv();
  await seed(env);
});

afterAll(async () => {
  if (env) await env.cleanup();
});

/**
 * "Naya khaali Firebase project" jaisa haal banata hai.
 *
 * DHYAN: sab mitane par admin ka KHUD ka users/{uid} doc bhi mit jata hai,
 * aur uske bina rules admin ko bhi kuch likhne nahi dete. Asli zindagi mein
 * bhi naye project mein pehle "Pehla malik account" banana padta hai
 * (README mein likha hai), tab restore chalta hai. Ye test wahi order
 * follow karta hai.
 */
async function emptyProject() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const { setDoc } = await import('firebase/firestore');
    await setDoc(doc(ctx.firestore() as unknown as Firestore, 'users', ADMIN_UID), {
      username: 'malik', name: 'Malik', role: 'admin', disabled: false, createdAt: Date.now(),
    });
  });
}

// =========================================================================
describe('Checklist 19: backup lena aur KHAALI project mein restore karna', () => {
  it('admin pura backup le sakta hai aur usme sab collection aati hain', async () => {
    const file = await exportAll(asAdmin());

    expect(isBackupFile(file)).toBe(true);
    expect(file.app).toBe('karkhana-hisab');
    expect(file.takenOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // paisa wali aur kaam wali dono collection honi chahiye
    for (const c of ['users', 'staff', 'staffSalaries', 'designs', 'designPhotos',
      'designRates', 'globalRates', 'lots', 'entries', 'attendance',
      'kharchi', 'advances', 'payments', 'locks']) {
      expect(file.counts[c], `${c} backup mein nahi hai`).toBeGreaterThan(0);
    }

    const sum = backupSummary(file);
    expect(sum.length).toBeGreaterThan(5);
  });

  it('khaali project mein restore karne par sab record wapas aa jate hain', async () => {
    const file = await exportAll(asAdmin());
    const totalRecords = Object.values(file.data).reduce((s, a) => s + a.length, 0);

    await emptyProject();
    const emptySnap = await getDocs(collection(asAdmin(), 'lots'));
    expect(emptySnap.size).toBe(0);

    const restored = await restoreAll(file, undefined, asAdmin());
    expect(restored).toBe(totalRecords);

    // wapas padh ke milao
    const back = await exportAll(asAdmin());
    expect(back.counts).toEqual(file.counts);
  });

  it('restore ke baad asli value bhi wahi hoti hai (lot counters, rate, photo)', async () => {
    const file = await exportAll(asAdmin());
    await emptyProject();
    await restoreAll(file, undefined, asAdmin());

    const db = asAdmin();

    const lot = await getDoc(doc(db, 'lots', 'L1'));
    expect(lot.exists()).toBe(true);
    expect(lot.data()!.c).toEqual({ cutting: 150, silai: 110, dhaga: 80, press: 60, jama: 50 });
    expect(lot.data()!.emb).toEqual({ sent: 8, returned: 5 });
    expect(lot.data()!.lotNo).toBe('101');

    const rate = await getDoc(doc(db, 'designRates', 'd-g12'));
    expect(rate.data()!.current).toBe(40);
    expect(rate.data()!.history).toEqual([{ rate: 40, from: '2025-01-01' }]);

    const photo = await getDoc(doc(db, 'designPhotos', 'd-g12'));
    expect(photo.data()!.b64).toBe('xx');

    const salary = await getDoc(doc(db, 'staffSalaries', 'st-master'));
    expect(salary.data()!.current).toBe(15000);
  });

  it('paid mahine ka lock bhi wapas aata hai, aur lock dobara kaam karta hai', async () => {
    const file = await exportAll(asAdmin());
    await emptyProject();
    await restoreAll(file, undefined, asAdmin());

    const lock = await getDoc(doc(asAdmin(), 'locks', `st-locked_${YM}`));
    expect(lock.exists()).toBe(true);

    // lock wapas aane ke baad us staff ki entry phir se band
    await assertFails(
      (async () => {
        const { setDoc } = await import('firebase/firestore');
        await setDoc(doc(asSup(), 'entries', 'e-after-restore'), {
          date: `${YM}-10`, ym: YM, stage: 'silai', lotId: 'L1', lotNo: '101',
          designId: 'd-g12', designCode: 'G-12', staffId: 'st-locked',
          staffRole: 'karigar', pieces: 5, createdBy: SUP_UID,
        });
      })(),
    );
  });

  it('restore locked mahine ki entries ko bhi likh pata hai (locks aakhir mein jate hain)', async () => {
    // seed mein e-locked entry hai jiska mahina PAID hai.
    // Agar restore pehle locks likh deta, to ye entry reject ho jati.
    const file = await exportAll(asAdmin());
    expect(file.data.entries.some((e) => (e as { __id: string }).__id === 'e-locked')).toBe(true);

    await emptyProject();
    await restoreAll(file, undefined, asAdmin());

    const e = await getDoc(doc(asAdmin(), 'entries', 'e-locked'));
    expect(e.exists()).toBe(true);
    expect(e.data()!.staffId).toBe('st-locked');
  });

  it('supervisor backup NAHI le sakta (paisa wali collection par rules rok dete hain)', async () => {
    await assertFails(exportAll(asSup()));
  });

  it('supervisor restore NAHI kar sakta', async () => {
    const file = await exportAll(asAdmin());
    await assertFails(restoreAll(file, undefined, asSup()));
  });

  it('galat file pehchan leta hai', () => {
    expect(isBackupFile({ app: 'kuch-aur', data: {} })).toBe(false);
    expect(isBackupFile(null)).toBe(false);
    expect(isBackupFile({ app: 'karkhana-hisab' })).toBe(false);
  });
});

// =========================================================================
describe('Restore ke liye di gayi chhoot se suraksha kamzor nahi hui', () => {
  it('admin doosre ki banayi entry likh sakta hai (restore ke liye zaruri)', async () => {
    const { setDoc } = await import('firebase/firestore');
    // createdBy = SUP_UID, likh raha hai ADMIN -- restore mein aisa hi hota hai
    await setDoc(doc(asAdmin(), 'entries', 'e-restored'), {
      date: `${YM}-11`, ym: YM, stage: 'silai', lotId: 'L1', lotNo: '101',
      designId: 'd-g12', designCode: 'G-12', staffId: 'st-karigar',
      staffRole: 'karigar', pieces: 7, createdBy: SUP_UID,
    });
    const e = await getDoc(doc(asAdmin(), 'entries', 'e-restored'));
    expect(e.data()!.createdBy).toBe(SUP_UID);
  });

  it('admin BAND lot mein bhi purani entry restore kar sakta hai', async () => {
    const { setDoc } = await import('firebase/firestore');
    await setDoc(doc(asAdmin(), 'entries', 'e-closed-restore'), {
      date: '2026-10-05', ym: '2026-10', stage: 'silai', lotId: 'L-closed', lotNo: '99',
      designId: 'd-g12', designCode: 'G-12', staffId: 'st-karigar',
      staffRole: 'karigar', pieces: 3, createdBy: SUP_UID,
    });
    expect((await getDoc(doc(asAdmin(), 'entries', 'e-closed-restore'))).exists()).toBe(true);
  });

  it('phir bhi admin paid mahine mein entry nahi daal sakta (lock bana hua hai)', async () => {
    const { setDoc } = await import('firebase/firestore');
    await assertFails(
      setDoc(doc(asAdmin(), 'entries', 'e-locked-admin'), {
        date: `${YM}-11`, ym: YM, stage: 'silai', lotId: 'L1', lotNo: '101',
        designId: 'd-g12', designCode: 'G-12', staffId: 'st-locked',
        staffRole: 'karigar', pieces: 7, createdBy: ADMIN_UID,
      }),
    );
  });

  it('phir bhi entry mein rate/amount nahi likh sakta (admin bhi nahi)', async () => {
    const { setDoc } = await import('firebase/firestore');
    await assertFails(
      setDoc(doc(asAdmin(), 'entries', 'e-rate-admin'), {
        date: `${YM}-11`, ym: YM, stage: 'silai', lotId: 'L1', lotNo: '101',
        designId: 'd-g12', designCode: 'G-12', staffId: 'st-karigar',
        staffRole: 'karigar', pieces: 7, createdBy: ADMIN_UID, rate: 40,
      }),
    );
  });

  it('supervisor par purani sakhti waisi hi hai: doosre ke naam se entry nahi', async () => {
    const { setDoc } = await import('firebase/firestore');
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-fake-sup'), {
        date: `${YM}-11`, ym: YM, stage: 'silai', lotId: 'L1', lotNo: '101',
        designId: 'd-g12', designCode: 'G-12', staffId: 'st-karigar',
        staffRole: 'karigar', pieces: 7, createdBy: ADMIN_UID,
      }),
    );
  });

  it('supervisor band lot mein entry nahi daal sakta', async () => {
    const { setDoc } = await import('firebase/firestore');
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-closed-sup'), {
        date: '2026-10-05', ym: '2026-10', stage: 'silai', lotId: 'L-closed', lotNo: '99',
        designId: 'd-g12', designCode: 'G-12', staffId: 'st-karigar',
        staffRole: 'karigar', pieces: 3, createdBy: SUP_UID,
      }),
    );
  });
});

// =========================================================================
describe('Firestore ki 10,000 wali limit (asli phone par mila bug)', () => {
  it('ek query mein 10,000 se zyada maanga hi nahi jata', () => {
    // Asli Firebase ne mana kar diya tha:
    // "Limit value in the structured query is over the maximum value of 10000"
    expect(PAGE).toBeLessThanOrEqual(10000);
    expect(PAGE).toBeGreaterThan(0);
  });

  it('page-by-page padhna chalta hai (page ki hadd par bhi record nahi chhootte)', async () => {
    const { setDoc } = await import('firebase/firestore');
    const db = asAdmin();

    // 7 naye staff jodo (seed mein 2 pehle se hain -> kul 9)
    for (let i = 1; i <= 7; i++) {
      await setDoc(doc(db, 'staff', `st-page-${i}`), {
        name: `Karigar ${i}`, role: 'karigar', active: true, joinedDate: '2026-01-01',
      });
    }

    // page = 3 rakh ke padho: 3 + 3 + 3 = teen page, aakhri page bhi pura
    const rows = await readWholeCollection(db, 'staff', 3);
    expect(rows).toHaveLength(9);

    // koi record do baar na aaye
    const ids = rows.map((r) => (r as { __id: string }).__id);
    expect(new Set(ids).size).toBe(9);

    // page = 4 (aakhri page aadha) par bhi utne hi
    expect(await readWholeCollection(db, 'staff', 4)).toHaveLength(9);
    // page = 100 (ek hi page) par bhi utne hi
    expect(await readWholeCollection(db, 'staff', 100)).toHaveLength(9);
  });

  it('khaali collection par khaali list aati hai, error nahi', async () => {
    expect(await readWholeCollection(asAdmin(), 'embIssues', 3)).toEqual([]);
  });

  it('bade data ka backup bhi pura aata hai (page se zyada entries)', async () => {
    const { setDoc } = await import('firebase/firestore');
    const db = asAdmin();
    for (let i = 1; i <= 5; i++) {
      await setDoc(doc(db, 'embIssues', `em-page-${i}`), {
        lotId: 'L1', kind: 'sent', date: `2026-11-0${i}`, pieces: i, createdBy: ADMIN_UID,
      });
    }
    const file = await exportAll(db);
    expect(file.counts.embIssues).toBe(5);
    expect(file.data.embIssues).toHaveLength(5);
  });
});
