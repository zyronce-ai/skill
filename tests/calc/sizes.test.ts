import { describe, expect, it } from 'vitest';
import {
  checkOverLimitSize, countersOfSize, hasSizes, lotSizes, sizeCountersTotal,
  sizeMatrix, sizeStageRows, sizeTargetTotal, stageRows, untaggedPieces,
} from '../../src/domain/chain';
import type { Lot, LotCounters } from '../../src/domain/types';

const counters = (c: Partial<LotCounters>): LotCounters => ({
  cutting: 0, silai: 0, dhaga: 0, press: 0, jama: 0, ...c,
});

/** S:30 M:50 L:40 = 120 ka lot */
const lot = (over: Partial<Lot> = {}): Lot => ({
  id: 'L1', lotNo: '101', lotNoLower: '101', designId: 'd1', designCode: 'G-12',
  category: 'gown', embVendor: 'v', fabricMeters: 250, targetPieces: 120,
  receivedDate: '2026-11-01', status: 'open',
  sizeTargets: { S: 30, M: 50, L: 40 },
  c: counters({ cutting: 120, silai: 70 }),
  cs: {
    S: counters({ cutting: 30, silai: 30 }),
    M: counters({ cutting: 50, silai: 25 }),
    L: counters({ cutting: 40, silai: 15 }),
  },
  emb: { sent: 0, returned: 0 },
  ...over,
});

describe('Lot mein size: S / M / L ka alag hisab', () => {
  it('size rakhi hai ya nahi, ye pata chalta hai', () => {
    expect(hasSizes(lot())).toBe(true);
    expect(hasSizes(lot({ sizeTargets: {} }))).toBe(false);
    expect(hasSizes(lot({ sizeTargets: undefined }))).toBe(false);
    // 0 wali size ginti mein nahi
    expect(hasSizes(lot({ sizeTargets: { S: 0 } }))).toBe(false);
  });

  it('sirf wahi size dikhti hain jinka target rakha hai', () => {
    expect(lotSizes(lot())).toEqual(['S', 'M', 'L']);
    expect(lotSizes(lot({ sizeTargets: { M: 10, XXL: 5 } }))).toEqual(['M', 'XXL']);
  });

  it('size ke target ka jod kul target hota hai', () => {
    expect(sizeTargetTotal({ S: 30, M: 50, L: 40 })).toBe(120);
    expect(sizeTargetTotal({})).toBe(0);
    expect(sizeTargetTotal(undefined)).toBe(0);
  });

  it('kaun si size kitni kati aur kitni sili (asli sawaal)', () => {
    const l = lot();
    expect(countersOfSize(l.cs, 'S')).toEqual(counters({ cutting: 30, silai: 30 }));
    expect(countersOfSize(l.cs, 'M').silai).toBe(25);
    // jis size ka data nahi, uske sab 0 (error nahi)
    expect(countersOfSize(l.cs, 'XXL')).toEqual(counters({}));
  });

  it('S size poori sil gayi, M aur L baaki hai', () => {
    const l = lot();
    const s = sizeStageRows(l, 'S');
    expect(s[0].pending).toBe(0); // cutting 30/30
    expect(s[1].pending).toBe(0); // silai 30/30 -> poori
    expect(s[1].complete).toBe(true);

    const m = sizeStageRows(l, 'M');
    expect(m[1].done).toBe(25);
    expect(m[1].base).toBe(50);
    expect(m[1].pending).toBe(25); // M ki 25 silai baaki

    const lg = sizeStageRows(l, 'L');
    expect(lg[1].pending).toBe(25); // L ki 25 baaki
  });

  it('size-wise table ke liye poora matrix banta hai', () => {
    const m = sizeMatrix(lot());
    expect(m.map((x) => x.size)).toEqual(['S', 'M', 'L']);
    expect(m[0].target).toBe(30);
    expect(m[1].rows[1].pending).toBe(25);
  });
});

describe('Size ke saath over-limit warning', () => {
  it('M ki silai M ki cutting se zyada ho rahi hai -> warning', () => {
    // M: cutting 50, silai 25 -> 30 aur silai = 55 > 50
    const chk = checkOverLimitSize('silai', 30, lot(), 'M');
    expect(chk.over).toBe(true);
    expect(chk.willBe).toBe(55);
    expect(chk.base).toBe(50);
  });

  it('M ki 25 silai theek hai -> koi warning nahi', () => {
    expect(checkOverLimitSize('silai', 25, lot(), 'M').over).toBe(false);
  });

  it('S ki silai poori ho chuki, ek bhi aur -> warning', () => {
    expect(checkOverLimitSize('silai', 1, lot(), 'S').over).toBe(true);
  });

  it('size ki cutting target se zyada -> warning', () => {
    expect(checkOverLimitSize('cutting', 1, lot(), 'S').over).toBe(true);
    expect(checkOverLimitSize('cutting', 1, lot({
      sizeTargets: { S: 31 }, cs: { S: counters({ cutting: 30 }) },
    }), 'S').over).toBe(false);
  });

  it('ASLI FAYDA: kul total theek lage, par ek size galat ho', () => {
    // Kul: cutting 120, silai 70 -> 20 aur silai karne par 90, total theek hai
    const l = lot();
    const total = stageRows(l.c, l.targetPieces);
    expect(total[1].pending).toBe(50); // kul 50 silai baaki -> total par warning nahi
    // par S size poori ho chuki hai, usme 20 aur nahi ho sakte
    expect(checkOverLimitSize('silai', 20, l, 'S').over).toBe(true);
  });
});

describe('Purani entries (jinme size nahi thi) saath mein chalti hain', () => {
  it('size wale counters ka jod nikalta hai', () => {
    const l = lot();
    expect(sizeCountersTotal(l.cs).cutting).toBe(120);
    expect(sizeCountersTotal(l.cs).silai).toBe(70);
    expect(sizeCountersTotal(undefined)).toEqual(counters({}));
  });

  it('bina size wale piece alag se dikhte hain', () => {
    // kul silai 80 hai par size-wise sirf 70 -> 10 bina size ke
    const l = lot({ c: counters({ cutting: 120, silai: 80 }) });
    expect(untaggedPieces(l, 'silai')).toBe(10);
    expect(untaggedPieces(l, 'cutting')).toBe(0);
  });

  it('size na rakhi ho to pura lot bina size ka hai', () => {
    const l = lot({ sizeTargets: {}, cs: undefined, c: counters({ cutting: 100 }) });
    expect(hasSizes(l)).toBe(false);
    expect(untaggedPieces(l, 'cutting')).toBe(100);
  });
});
