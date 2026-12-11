import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { fbConfig, isConfigured } from './config';

let _app: FirebaseApp | null = null;
let _db: Firestore | null = null;
let _auth: Auth | null = null;

export function app(): FirebaseApp {
  if (!_app) {
    _app = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(fbConfig);
  }
  return _app;
}

/**
 * Firestore OFFLINE cache ke saath.
 * Isliye WiFi band hone par bhi entry phone mein save hoti hai
 * aur net aane par apne aap chadh jati hai.
 */
export function db(): Firestore {
  if (!_db) {
    _db = initializeFirestore(app(), {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    });
  }
  return _db;
}

export function auth(): Auth {
  if (!_auth) _auth = getAuth(app());
  return _auth;
}

/**
 * SIRF TEST ke liye: Firestore instance badal do, taki asli
 * addEntry/deleteEntry wagairah emulator par chalaye ja sakein.
 * App ke code mein ye kahin call nahi hota.
 */
export function __setDbForTests(f: Firestore | null): void {
  _db = f;
}

export { isConfigured };

/**
 * Doosra (secondary) Firebase app.
 * Isse admin naya login banata hai aur KHUD logout nahi hota,
 * kyunki login state alag app instance mein banta hai.
 */
export function secondaryApp(): FirebaseApp {
  const name = 'karkhana-secondary';
  return getApps().find((a) => a.name === name) ?? initializeApp(fbConfig, name);
}

export function secondaryAuth(): Auth {
  return getAuth(secondaryApp());
}
