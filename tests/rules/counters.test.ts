import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, type Firestore } from 'firebase/firestore';
import { __setDbForTests } from '../../src/firebase/app';
import { addEntry, addEmb, deleteEmb, deleteEntry, entriesByDate } from '../../src/data/work';
import { embPending, stageRows } from '../../src/domain/chain';
import type { LotCounters, WorkEntry } from '../../src/domain/types';
import { ADMIN_UID, D1, makeEnv, seed, YM } from './helpers';

/**
 * Ye test ASLI code (addEntry / deleteEntry / addEmb) ko emulator par
 * chala ke dekhta hai ki lot ke counter theek badhte-ghatte hain.
 * Checklist 12 isi se prove hota hai.
 */

let env: RulesTestEnvironment;

beforeEach(async () => {
  if (!env) env = await makeEnv();
  await seed(env);
  __setDbForTests(env.authenticatedContext(ADMIN_UID).firestore() as unknown as Firestore);
});

afterEach(() => {
  __setDbForTests(null);
});

afterAll(async () => {
  if (env) await env.cleanup();
});

const db = () => env.authenticatedContext(ADMIN_UID).firestore() as unknown as Firestore;

async function counters(lotId = 'L1'): Promise<LotCounters> {
  const snap = await getDoc(doc(db(), 'lots', lotId));
  return snap.data()!.c as LotCounters;
}

const newEntry = (pieces: number, stage: WorkEntry['stage'] = 'silai') => ({
  date: D1,
  stage,
  lotId: 'L1',
  lotNo: '101',
  designId: 'd-g12',
  designCode: 'G-12',
  staffId: 'st-karigar',
  staffRole: 'karigar' as const,
  pieces,
  createdBy: ADMIN_UID,
});

describe('Checklist 12: entry banane/hatane par lot ke counter theek chalte hain', () => {
  it('entry save hone par counter BADHTA hai (ek hi batch mein)', async () => {
    expect((await counters()).silai).toBe(110);
    await addEntry(newEntry(25));
    expect((await counters()).silai).toBe(135);
  });

  it('entry hatane par counter GHATTA hai', async () => {
    const id = await addEntry(newEntry(25));
    expect((await counters()).silai).toBe(135);

    const snap = await getDoc(doc(db(), 'entries', id));
    await deleteEntry({ id, ...(snap.data() as object) } as WorkEntry);

    expect((await counters()).silai).toBe(110);
    expect((await getDoc(doc(db(), 'entries', id))).exists()).toBe(false);
  });

  it('kai entry ke baad bhi total aur entries ka jod barabar rehta hai', async () => {
    const ids: string[] = [];
    for (const n of [10, 20, 5]) ids.push(await addEntry(newEntry(n)));
    expect((await counters()).silai).toBe(110 + 35);

    // ek entry hatao
    const s = await getDoc(doc(db(), 'entries', ids[1]));
    await deleteEntry({ id: ids[1], ...(s.data() as object) } as WorkEntry);
    expect((await counters()).silai).toBe(110 + 15);

    // us din ki entries ka jod milao.
    // Seed mein L1 par us date ki do silai entry hain (10 + 10),
    // aur upar hamne 10 + 5 jodi (20 wali hata di) -> 35.
    const day = await entriesByDate(D1);
    const sum = day.filter((e) => e.stage === 'silai' && e.lotId === 'L1')
      .reduce((x, e) => x + e.pieces, 0);
    expect(sum).toBe(35);
  });

  it('har stage ka apna counter hai, doosra nahi hilta', async () => {
    const before = await counters();
    await addEntry(newEntry(7, 'press'));
    const after = await counters();
    expect(after.press).toBe(before.press + 7);
    expect(after.silai).toBe(before.silai);
    expect(after.cutting).toBe(before.cutting);
  });

  it('counter ghatne par "baaki" wapas bada ho jata hai (checklist 11 ka ulta)', async () => {
    const id = await addEntry(newEntry(40)); // silai 110 -> 150, baaki 0
    let rows = stageRows(await counters(), 150);
    expect(rows[1].pending).toBe(0);
    expect(rows[1].complete).toBe(true);

    const s = await getDoc(doc(db(), 'entries', id));
    await deleteEntry({ id, ...(s.data() as object) } as WorkEntry);
    rows = stageRows(await counters(), 150);
    expect(rows[1].pending).toBe(40);
  });

  it('lot hi na ho to entry bhi nahi banti (batch poora fail hota hai)', async () => {
    const before = (await getDocs(collection(db(), 'entries'))).size;
    await expect(addEntry({ ...newEntry(5), lotId: 'L-nahi-hai' })).rejects.toBeTruthy();
    const after = (await getDocs(collection(db(), 'entries'))).size;
    expect(after).toBe(before);
  });
});

describe('Checklist 14: kadhai (embroidery) ke counter', () => {
  it('8 bheje + 5 aaye par pending 3 (asli code se)', async () => {
    // seed mein pehle se sent 8 / returned 5 hai -> pending 3
    const lot = await getDoc(doc(db(), 'lots', 'L1'));
    expect(embPending(lot.data()!.emb)).toBe(3);
  });

  it('naya "wapas bheja" jodne par sent badhta hai, hatane par ghatta hai', async () => {
    const id = await addEmb({
      lotId: 'L1', kind: 'sent', date: D1, pieces: 4, note: 'kadhai kharab', createdBy: ADMIN_UID,
    });
    let lot = await getDoc(doc(db(), 'lots', 'L1'));
    expect(lot.data()!.emb.sent).toBe(12);
    expect(embPending(lot.data()!.emb)).toBe(7);

    const s = await getDoc(doc(db(), 'embIssues', id));
    await deleteEmb({ id, ...(s.data() as object) } as never);
    lot = await getDoc(doc(db(), 'lots', 'L1'));
    expect(lot.data()!.emb.sent).toBe(8);
    expect(embPending(lot.data()!.emb)).toBe(3);
  });

  it('"theek ho ke aaye" jodne par pending ghatta hai', async () => {
    await addEmb({ lotId: 'L1', kind: 'returned', date: D1, pieces: 3, createdBy: ADMIN_UID });
    const lot = await getDoc(doc(db(), 'lots', 'L1'));
    expect(lot.data()!.emb.returned).toBe(8);
    expect(embPending(lot.data()!.emb)).toBe(0);
  });
});

describe('Checklist 10 (asli code se): paid mahine mein entry nahi banti', () => {
  it('paid staff ki entry addEntry se bhi reject hoti hai', async () => {
    await expect(
      addEntry({ ...newEntry(5), staffId: 'st-locked' }),
    ).rejects.toBeTruthy();
  });

  it('reject hone par lot ka counter bhi nahi badalta', async () => {
    const before = (await counters()).silai;
    await expect(addEntry({ ...newEntry(5), staffId: 'st-locked' })).rejects.toBeTruthy();
    expect((await counters()).silai).toBe(before);
  });

  it('aage ki tareekh ki entry reject hoti hai', async () => {
    await expect(
      addEntry({ ...newEntry(5), date: '2099-01-01' }),
    ).rejects.toBeTruthy();
  });
});

describe('YM apne aap date se banta hai', () => {
  it('entry ka ym date ke mahine se match karta hai', async () => {
    const id = await addEntry(newEntry(3));
    const snap = await getDoc(doc(db(), 'entries', id));
    expect(snap.data()!.ym).toBe(YM);
    expect(snap.data()!.date).toBe(D1);
  });

  it('entry mein rate/amount ka koi field nahi jata', async () => {
    const id = await addEntry(newEntry(3));
    const snap = await getDoc(doc(db(), 'entries', id));
    const keys = Object.keys(snap.data()!);
    expect(keys).not.toContain('rate');
    expect(keys).not.toContain('amount');
  });
});

describe('Size-wise counters asli Firestore par', () => {
  const sizeEntry = (pieces: number, size: 'S' | 'M' | 'L', stage: WorkEntry['stage'] = 'silai') => ({
    ...newEntry(pieces, stage),
    size,
  });

  it('size wali entry par lot ka total AUR us size ka total dono badhte hain', async () => {
    const id = await addEntry(sizeEntry(12, 'M'));
    const lot = await getDoc(doc(db(), 'lots', 'L1'));

    expect(lot.data()!.c.silai).toBe(122); // 110 + 12
    expect(lot.data()!.cs.M.silai).toBe(12);

    const e = await getDoc(doc(db(), 'entries', id));
    expect(e.data()!.size).toBe('M');
  });

  it('delete par dono ghatte hain', async () => {
    const id = await addEntry(sizeEntry(12, 'M'));
    const snap = await getDoc(doc(db(), 'entries', id));
    await deleteEntry({ id, ...(snap.data() as object) } as WorkEntry);

    const lot = await getDoc(doc(db(), 'lots', 'L1'));
    expect(lot.data()!.c.silai).toBe(110);
    expect(lot.data()!.cs.M.silai).toBe(0);
  });

  it('har size ka counter alag rehta hai', async () => {
    await addEntry(sizeEntry(10, 'S'));
    await addEntry(sizeEntry(20, 'M'));
    await addEntry(sizeEntry(5, 'S'));

    const lot = await getDoc(doc(db(), 'lots', 'L1'));
    expect(lot.data()!.cs.S.silai).toBe(15);
    expect(lot.data()!.cs.M.silai).toBe(20);
    expect(lot.data()!.c.silai).toBe(110 + 35);
  });

  it('size ka apna stage alag (silai aur press mix nahi hote)', async () => {
    await addEntry(sizeEntry(10, 'L', 'silai'));
    await addEntry(sizeEntry(4, 'L', 'press'));

    const lot = await getDoc(doc(db(), 'lots', 'L1'));
    expect(lot.data()!.cs.L.silai).toBe(10);
    expect(lot.data()!.cs.L.press).toBe(4);
  });

  it('bina size wali entry par size ka counter nahi banta (purana tareeka chalta hai)', async () => {
    await addEntry(newEntry(7));
    const lot = await getDoc(doc(db(), 'lots', 'L1'));
    expect(lot.data()!.c.silai).toBe(117);
    expect(lot.data()!.cs).toBeUndefined();
  });

  it('galat size (jaise "XXXL") rules se reject hoti hai', async () => {
    await expect(
      addEntry({ ...newEntry(5), size: 'XXXL' as never }),
    ).rejects.toBeTruthy();
  });
});
