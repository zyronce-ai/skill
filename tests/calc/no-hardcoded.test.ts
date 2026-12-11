import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Do pakke niyam, test se bandhe hue:
 *
 * 1. Checklist 15: screen par koi English text seedha likha na ho --
 *    sab kuch t() se aaye, warna Hindi mode mein mixed English dikhega.
 * 2. Checklist 17: rupaya (rupees) seedha kahin render na ho --
 *    sirf <Money> component se, jo admin ke alawa kuch dikhata hi nahi.
 */

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(p)) out.push(p);
  }
  return out;
}

const UI_DIRS = ['src/screens', 'src/components'];
const uiFiles = UI_DIRS.flatMap((d) => walk(d));

describe('Checklist 15: screens mein seedha English text nahi hona chahiye', () => {
  it('JSX ke andar koi plain English vaakya nahi hai', () => {
    // <tag>Some English</tag> jaisa text dhundo.
    // Aakhir mein `</` zaruri hai, warna TypeScript ke generics
    // (jaise Promise<void>) bhi pakad mein aa jate hain.
    const textNode = />\s*([A-Za-z][A-Za-z]{2,}(?:\s+[A-Za-z]+)*)\s*<\//g;
    const offenders: string[] = [];

    for (const f of uiFiles) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(textNode)) {
        const text = m[1].trim();
        offenders.push(`${f}: "${text}"`);
      }
    }

    expect(offenders).toEqual([]);
  });

  it('placeholder / aria-label jaisi jagah bhi seedha English nahi', () => {
    const attrs = /(placeholder|title)=["']([A-Za-z][^"']{3,})["']/g;
    const offenders: string[] = [];
    for (const f of uiFiles) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(attrs)) offenders.push(`${f}: ${m[1]}="${m[2]}"`);
    }
    expect(offenders).toEqual([]);
  });
});

describe('Checklist 17: supervisor ko rupaya kahin nahi dikh sakta', () => {
  /** Jahan rupees() allowed hai: format wali file, Money component, aur admin-only screen */
  const ALLOWED = [
    'src/lib/money.ts',
    'src/components/ui.tsx', // <Money> khud, jo role check karta hai
    'src/screens/HisabScreen.tsx', // sirf admin route; confirm box ke text ke liye
  ];

  it('rupees() sirf allowed files mein use hota hai', () => {
    const offenders: string[] = [];
    for (const f of walk('src')) {
      if (ALLOWED.some((a) => f.endsWith(a.replace('src/', '')) && f.includes(a))) continue;
      const src = readFileSync(f, 'utf8');
      if (/\brupees2?\s*\(/.test(src)) offenders.push(f);
    }
    expect(offenders).toEqual([]);
  });

  it('<Money> component role check karta hai (useCanSeeMoney)', () => {
    const ui = readFileSync('src/components/ui.tsx', 'utf8');
    const money = ui.slice(ui.indexOf('export function Money'), ui.indexOf('export function AdminOnly'));
    expect(money).toContain('useCanSeeMoney');
    expect(money).toMatch(/if\s*\(!can\)\s*return null/);
  });

  it('AdminOnly bhi role check karta hai', () => {
    const ui = readFileSync('src/components/ui.tsx', 'utf8');
    const block = ui.slice(ui.indexOf('export function AdminOnly'));
    expect(block.slice(0, 200)).toContain('useCanSeeMoney');
  });

  it('supervisor wale screens (Entry, Maal, Hazri, Lot) rupaya import hi nahi karte', () => {
    const shared = [
      'src/screens/EntryScreen.tsx',
      'src/screens/MaalScreen.tsx',
      'src/screens/HazriScreen.tsx',
      'src/screens/LotDetailScreen.tsx',
      'src/screens/LotFormScreen.tsx',
    ];
    for (const f of shared) {
      const src = readFileSync(f, 'utf8');
      expect(src, `${f} mein rupees() nahi hona chahiye`).not.toMatch(/\brupees2?\s*\(/);
      expect(src, `${f} mein <Money> nahi hona chahiye`).not.toMatch(/<Money\b/);
    }
  });

  it('paisa wala data layer sirf admin ke screens se use hota hai', () => {
    // money.ts (rates, kharchi, advance, payments) kaun import karta hai
    const importers = walk('src')
      .filter((f) => /from '\.\.\/data\/money'|from '\.\/money'/.test(readFileSync(f, 'utf8')))
      .map((f) => f.replace(/\\/g, '/'));

    const allowed = [
      'src/screens/HisabScreen.tsx',
      'src/screens/KharchiScreen.tsx',
      'src/screens/StaffScreen.tsx',
      'src/screens/DesignScreen.tsx',
      'src/screens/RatesScreen.tsx',
      'src/screens/BackupScreen.tsx',
      'src/screens/MaalScreen.tsx', // sirf backup reminder ka chhota doc
      'src/data/AppData.tsx',
      'src/data/money.ts',
    ];
    const unexpected = importers.filter((f) => !allowed.includes(f));
    expect(unexpected).toEqual([]);
  });
});

describe('Firestore ki hadd: ek query mein 10,000 se zyada nahi maang sakte', () => {
  /**
   * Asli phone par ye bug aaya tha:
   * "Limit value in the structured query is over the maximum value of 10000"
   * Ab poore code mein aisa koi number na ho, isko test pakad lega.
   */
  const MAX = 10000;

  it('limit(...) / qLimit(...) mein koi number 10000 se bada nahi hai', () => {
    const offenders: string[] = [];
    for (const f of walk('src')) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\b(?:qLimit|limit)\s*\(\s*(\d+)\s*\)/g)) {
        const n = Number(m[1]);
        if (n > MAX) offenders.push(`${f}: limit(${n})`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('LIMITS wali settings bhi hadd ke andar hain', () => {
    const src = readFileSync('src/data/core.ts', 'utf8');
    const block = src.slice(src.indexOf('export const LIMITS'), src.indexOf('} as const', src.indexOf('export const LIMITS')));
    const offenders: string[] = [];
    for (const m of block.matchAll(/(\w+)\s*:\s*(\d+)/g)) {
      if (Number(m[2]) > MAX) offenders.push(`${m[1]}: ${m[2]}`);
    }
    expect(offenders).toEqual([]);
  });
});
