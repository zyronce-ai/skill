import { describe, expect, it } from 'vitest';
import { en } from '../../src/i18n/en';
import { hi } from '../../src/i18n/hi';
import { errKey, loginErrKey, pwdErrKey } from '../../src/lib/errors';

describe('Checklist 15: Hindi aur English dono poore hone chahiye', () => {
  const enKeys = Object.keys(en).sort();
  const hiKeys = Object.keys(hi).sort();

  it('dono dictionary mein ek jitni keys hain', () => {
    expect(hiKeys).toEqual(enKeys);
  });

  it('Hindi mein koi label khaali nahi hai', () => {
    const empty = Object.entries(hi).filter(([, v]) => !v || !String(v).trim());
    expect(empty).toEqual([]);
  });

  it('English mein koi label khaali nahi hai', () => {
    const empty = Object.entries(en).filter(([, v]) => !v || !String(v).trim());
    expect(empty).toEqual([]);
  });

  it('jahan {placeholder} hai wo dono bhasha mein same hai', () => {
    const vars = (s: string) => (s.match(/\{(\w+)\}/g) ?? []).sort().join(',');
    const bad: string[] = [];
    for (const k of enKeys) {
      const a = vars(en[k as keyof typeof en]);
      const b = vars(hi[k as keyof typeof hi]);
      if (a !== b) bad.push(`${k}: en(${a}) != hi(${b})`);
    }
    expect(bad).toEqual([]);
  });

  it('har error message ki translation hai (koi raw English nahi)', () => {
    const codes = [
      'permission-denied', 'unavailable', 'not-found', 'auth/wrong-password',
      'auth/user-not-found', 'auth/user-disabled', 'auth/too-many-requests',
      'auth/network-request-failed', 'auth/weak-password', 'kuch-aur',
    ];
    for (const code of codes) {
      for (const fn of [errKey, loginErrKey, pwdErrKey]) {
        const key = fn({ code });
        expect(en[key], `en missing ${key}`).toBeTruthy();
        expect(hi[key], `hi missing ${key}`).toBeTruthy();
      }
    }
  });

  it('kuch zaruri Hinglish shabd Hindi mein hone chahiye', () => {
    expect(hi['maal.title']).toBe('Maal kahan hai');
    expect(hi['more.kharchi']).toContain('Kharchi');
    expect(hi['more.hazri']).toBe('Hazri');
    expect(hi['hisab.toPay']).toBe('Dena hai');
    expect(hi['maal.stuckHere']).toBe('Yahan atka hai: {stage}');
  });
});
