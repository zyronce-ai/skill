import type { DictKey } from '../i18n/en';

/**
 * Firebase ke English error code ko hamari translated key mein badalta hai.
 * Isliye Hindi mode mein koi English error message nahi dikhta.
 */
export function errKey(e: unknown): DictKey {
  const code = String((e as { code?: string })?.code ?? '').toLowerCase();
  const msg = String((e as { message?: string })?.message ?? '').toLowerCase();

  if (code.includes('permission-denied') || msg.includes('permission')) return 'err.permission';
  if (code.includes('unavailable') || code.includes('network') || msg.includes('offline')) return 'err.noNet';
  if (code.includes('not-found')) return 'err.notFound';
  return 'err.generic';
}

/** Login screen ke liye alag mapping (zyada saaf message) */
export function loginErrKey(e: unknown): DictKey {
  const code = String((e as { code?: string })?.code ?? '').toLowerCase();
  if (code.includes('wrong-password') || code.includes('invalid-credential') || code.includes('invalid-password')) {
    return 'login.wrong';
  }
  if (code.includes('user-not-found') || code.includes('invalid-email')) return 'login.noUser';
  if (code.includes('user-disabled')) return 'login.disabled';
  if (code.includes('too-many-requests')) return 'login.tooMany';
  if (code.includes('network-request-failed')) return 'login.noNet';
  return 'login.wrong';
}

export function pwdErrKey(e: unknown): DictKey {
  const code = String((e as { code?: string })?.code ?? '').toLowerCase();
  if (code.includes('wrong-password') || code.includes('invalid-credential')) return 'pwd.wrongOld';
  if (code.includes('weak-password')) return 'pwd.tooShort';
  if (code.includes('network-request-failed')) return 'err.noNet';
  return 'err.generic';
}
