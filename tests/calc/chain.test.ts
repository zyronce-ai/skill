import { describe, expect, it } from 'vitest';
import { bottleneck, checkOverLimit, combineCounters, embPending, isLotComplete, stageRows } from '../../src/domain/chain';
import type { Lot, LotCounters } from '../../src/domain/types';

const counters = (c: Partial<LotCounters>): LotCounters => ({
  cutting: 0, silai: 0, dhaga: 0, press: 0, jama: 0, ...c,
});

describe('Checklist 11: lot ki chain aur "Yahan atka hai"', () => {
  const c = counters({ cutting: 150, silai: 110, dhaga: 80, press: 60, jama: 50 });
  const rows = stageRows(c, 150);

  it('baaki = 0 / 40 / 30 / 20 / 10', () => {
    expect(rows.map((r) => r.pending)).toEqual([0, 40, 30, 20, 10]);
  });

  it('har stage ka base theek hai (cutting ka base target)', () => {
    expect(rows.map((r) => r.base)).toEqual([150, 150, 110, 80, 60]);
  });

  it('cutting poori ho gayi (green)', () => {
    expect(rows[0].complete).toBe(true);
    expect(rows[0].pct).toBe(100);
  });

  it('sabse zyada baaki Silai mein -> yahan atka hai', () => {
    expect(bottleneck(rows)).toBe('silai');
  });

  it('lot poora nahi hua', () => {
    expect(isLotComplete(rows)).toBe(false);
  });

  it('sab barabar ho to lot "Poora" dikhta hai', () => {
    const full = stageRows(counters({ cutting: 150, silai: 150, dhaga: 150, press: 150, jama: 150 }), 150);
    expect(isLotComplete(full)).toBe(true);
    expect(bottleneck(full)).toBeNull();
  });

  it('khaali lot mein cutting hi atki hui dikhti hai', () => {
    const rows2 = stageRows(counters({}), 150);
    expect(bottleneck(rows2)).toBe('cutting');
    expect(rows2[0].pending).toBe(150);
  });

  it('barabar baaki ho to chain mein pehle wala stage chuna jata hai', () => {
    const rows3 = stageRows(counters({ cutting: 100, silai: 50 }), 150);
    // cutting baaki 50, silai baaki 50 -> cutting
    expect(rows3[0].pending).toBe(50);
    expect(rows3[1].pending).toBe(50);
    expect(bottleneck(rows3)).toBe('cutting');
  });
});

describe('Checklist 12: entry delete hone par counters ghatna chahiye', () => {
  it('counter + aur - dono taraf theek chalta hai', () => {
    let c = counters({ cutting: 150, silai: 110 });
    // 20 piece ki silai entry add
    c = { ...c, silai: c.silai + 20 };
    expect(stageRows(c, 150)[1].pending).toBe(20);
    // wahi entry delete
    c = { ...c, silai: c.silai - 20 };
    expect(stageRows(c, 150)[1].pending).toBe(40);
    expect(c.silai).toBe(110);
  });
});

describe('Checklist 13: over-limit warning', () => {
  const c = counters({ cutting: 150, silai: 110 });

  it('silai 110 + 50 = 160 > cutting 150 -> warning', () => {
    const chk = checkOverLimit('silai', 50, c, 150);
    expect(chk.over).toBe(true);
    expect(chk.willBe).toBe(160);
    expect(chk.base).toBe(150);
  });

  it('silai 110 + 40 = 150 -> warning nahi', () => {
    expect(checkOverLimit('silai', 40, c, 150).over).toBe(false);
  });

  it('cutting target se zyada -> warning', () => {
    const chk = checkOverLimit('cutting', 10, c, 150);
    expect(chk.over).toBe(true);
    expect(chk.willBe).toBe(160);
    expect(chk.base).toBe(150);
  });

  it('press apne base (dhaga) se zyada -> warning', () => {
    const c2 = counters({ cutting: 150, silai: 110, dhaga: 80, press: 60 });
    expect(checkOverLimit('press', 30, c2, 150).over).toBe(true);
    expect(checkOverLimit('press', 20, c2, 150).over).toBe(false);
  });
});

describe('Checklist 14: embroidery pending', () => {
  it('8 bheje, 5 aaye -> 3 pending', () => {
    expect(embPending({ sent: 8, returned: 5 })).toBe(3);
  });

  it('sab aa gaye -> 0', () => {
    expect(embPending({ sent: 8, returned: 8 })).toBe(0);
  });

  it('bheje se zyada wapas aana galat hai (warning ke liye check)', () => {
    const emb = { sent: 8, returned: 5 };
    const tryReturn = 5;
    expect(emb.returned + tryReturn > emb.sent).toBe(true);
    const okReturn = 3;
    expect(emb.returned + okReturn > emb.sent).toBe(false);
  });
});

describe('Ek design ke kai lot ka combined chain', () => {
  const mk = (id: string, target: number, c: Partial<LotCounters>): Lot => ({
    id, lotNo: id, lotNoLower: id, designId: 'd1', designCode: 'G-12', category: 'gown',
    embVendor: 'v', fabricMeters: 10, targetPieces: target, receivedDate: '2026-11-01',
    status: 'open', c: counters(c), emb: { sent: 0, returned: 0 },
  });

  it('do lot ke total jud jate hain', () => {
    const { counters: tc, target } = combineCounters([
      mk('L1', 150, { cutting: 150, silai: 110 }),
      mk('L2', 100, { cutting: 50, silai: 20 }),
    ]);
    expect(target).toBe(250);
    expect(tc.cutting).toBe(200);
    expect(tc.silai).toBe(130);
    const rows = stageRows(tc, target);
    expect(rows[0].pending).toBe(50);
    expect(rows[1].pending).toBe(70);
  });
});
