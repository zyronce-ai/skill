import {
  createUserWithEmailAndPassword, signOut as fbSignOut,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
  signInWithEmailAndPassword, type User,
} from 'firebase/auth';
import { deleteDoc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { auth, secondaryAuth } from '../firebase/app';
import { LOGIN_DOMAIN } from '../firebase/config';
import type { AppUser } from '../domain/types';
import { C, getList, ref, q, orderBy } from './core';

/**
 * logins/{username} = { email, uid, aliasN }
 * Ye doc login se PEHLE padha jata hai (isliye rules mein iska `get` khula hai).
 * JAAN-BOOJH KE isme sirf internal email alias hai -- na password, na naam,
 * na role. Role aur naam users/{uid} mein hai jo khula nahi hai.
 */
export interface LoginMap {
  id: string;
  email: string;
  uid: string;
  aliasN?: number;
  updatedAt?: number;
}

export function normUsername(u: string): string {
  return u.trim().toLowerCase();
}

export function usernameValid(u: string): boolean {
  return /^[a-z0-9._-]{3,20}$/.test(normUsername(u));
}

/** raju -> raju@karkhana.app ; alias badalne par raju2@karkhana.app */
export function aliasEmail(username: string, n = 1): string {
  const u = normUsername(username);
  return n <= 1 ? `${u}@${LOGIN_DOMAIN}` : `${u}${n}@${LOGIN_DOMAIN}`;
}

/** Username se asli email nikalo. '@' ho to wahi email maan lo (admin ke liye). */
export async function resolveEmail(input: string): Promise<string | null> {
  const s = input.trim();
  if (s.includes('@')) return s;
  const snap = await getDoc(ref(C.logins, normUsername(s)));
  if (!snap.exists()) return null;
  return (snap.data() as LoginMap).email ?? null;
}

export async function loginWithUsername(input: string, password: string) {
  const email = await resolveEmail(input);
  if (!email) {
    const e = new Error('no-user') as Error & { code: string };
    e.code = 'auth/user-not-found';
    throw e;
  }
  return signInWithEmailAndPassword(auth(), email, password);
}

export async function loadAppUser(uid: string): Promise<AppUser | null> {
  const snap = await getDoc(ref(C.users, uid));
  if (!snap.exists()) return null;
  return { uid, ...(snap.data() as Omit<AppUser, 'uid'>) };
}

export async function listUsers(): Promise<AppUser[]> {
  const snap = await getDocs(q(C.users, orderBy('name')));
  return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<AppUser, 'uid'>) }));
}

export async function listLogins(): Promise<LoginMap[]> {
  return getList<LoginMap>(q(C.logins, orderBy('updatedAt', 'desc')));
}

/**
 * Admin naya supervisor login banata hai.
 * SECONDARY app instance use hota hai, isliye admin khud logout NAHI hota.
 */
export async function createSupervisor(username: string, name: string, password: string) {
  const uname = normUsername(username);
  const existing = await getDoc(ref(C.logins, uname));
  if (existing.exists()) {
    const e = new Error('dup') as Error & { code: string };
    e.code = 'kh/duplicate-username';
    throw e;
  }

  const email = aliasEmail(uname, 1);
  const sec = secondaryAuth();
  const cred = await createUserWithEmailAndPassword(sec, email, password);
  const uid = cred.user.uid;
  await fbSignOut(sec); // secondary session turant band

  await setDoc(ref(C.users, uid), {
    username: uname, name: name.trim(), role: 'supervisor',
    disabled: false, createdAt: Date.now(),
  });
  await setDoc(ref(C.logins, uname), { email, uid, aliasN: 1, updatedAt: Date.now() });
  return uid;
}

/**
 * Password reset (Spark plan ka kaam karne wala tareeka).
 *
 * Free plan par client se doosre aadmi ka password badalna possible nahi hai
 * (wo Admin SDK / Cloud Function maangta hai). Isliye:
 *   1. naya email alias banta hai (raju2@karkhana.app) naye password ke saath
 *   2. logins/{username} ka email naye alias par chala jata hai
 *   3. purane uid ka users doc `disabled: true` ho jata hai (access khatam)
 * Aadmi WAHI username aur naya password daal ke login karta hai.
 * Uska kaam ka data staff/ mein hai, login se juda nahi, isliye kuch nahi khota.
 */
export async function resetSupervisorPassword(username: string, newPassword: string) {
  const uname = normUsername(username);
  const snap = await getDoc(ref(C.logins, uname));
  if (!snap.exists()) {
    const e = new Error('no-user') as Error & { code: string };
    e.code = 'auth/user-not-found';
    throw e;
  }
  const cur = snap.data() as LoginMap;
  const nextN = (cur.aliasN ?? 1) + 1;
  const email = aliasEmail(uname, nextN);

  // naam users/ doc se (admin ke paas access hai)
  const old = cur.uid ? await loadAppUser(cur.uid) : null;
  const name = old?.name ?? uname;

  const sec = secondaryAuth();
  const cred = await createUserWithEmailAndPassword(sec, email, newPassword);
  const newUid = cred.user.uid;
  await fbSignOut(sec);

  // naye uid ko wahi role do
  await setDoc(ref(C.users, newUid), {
    username: uname, name, role: 'supervisor',
    disabled: false, createdAt: Date.now(),
  });
  // purane uid ka access band
  if (cur.uid && cur.uid !== newUid) {
    await updateDoc(ref(C.users, cur.uid), { disabled: true });
  }
  await setDoc(ref(C.logins, uname), { email, uid: newUid, aliasN: nextN, updatedAt: Date.now() });
  return newUid;
}

export async function setLoginDisabled(uid: string, disabled: boolean) {
  await updateDoc(ref(C.users, uid), { disabled });
}

export async function deleteLoginMapping(username: string) {
  await deleteDoc(ref(C.logins, normUsername(username)));
}

/** Apna password khud badlo (purana password zaruri hai) */
export async function changeOwnPassword(user: User, oldPassword: string, newPassword: string) {
  const email = user.email;
  if (!email) throw new Error('no-email');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(email, oldPassword));
  await updatePassword(user, newPassword);
}

/** Admin ka pehla login banane ke baad uska logins/ mapping (taki username se login ho) */
export async function ensureAdminLoginMapping(u: AppUser, email: string) {
  const uname = normUsername(u.username || 'malik');
  const snap = await getDoc(ref(C.logins, uname));
  if (snap.exists()) return;
  await setDoc(ref(C.logins, uname), { email, uid: u.uid, aliasN: 1, updatedAt: Date.now() });
}
