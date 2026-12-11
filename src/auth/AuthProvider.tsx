import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth, isConfigured } from '../firebase/app';
import type { AppUser } from '../domain/types';
import { ensureAdminLoginMapping, loadAppUser, loginWithUsername } from '../data/users';
import type { DictKey } from '../i18n/en';

interface AuthCtx {
  fbUser: User | null;
  appUser: AppUser | null;
  loading: boolean;
  /** Login na hone ki wajah, translated key */
  reason: DictKey | null;
  isAdmin: boolean;
  isSupervisor: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearReason: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState<DictKey | null>(null);

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false);
      setReason('login.notConfigured');
      return;
    }
    const unsub = onAuthStateChanged(auth(), async (u) => {
      setFbUser(u);
      if (!u) {
        setAppUser(null);
        setLoading(false);
        return;
      }
      try {
        const au = await loadAppUser(u.uid);
        if (!au) {
          // Khud se account bana liya par admin ne role nahi diya -> koi access nahi
          setAppUser(null);
          setReason('login.noAccess');
          await signOut(auth());
        } else if (au.disabled) {
          setAppUser(null);
          setReason('login.disabled');
          await signOut(auth());
        } else {
          setAppUser(au);
          setReason(null);
          // Admin pehli baar email se login kare to uska username->email
          // mapping apne aap ban jata hai, taki aage username se login ho sake.
          if (au.role === 'admin' && u.email) {
            void ensureAdminLoginMapping(au, u.email).catch(() => undefined);
          }
        }
      } catch {
        // Offline hone par users doc cache se aata hai; na mile to login screen
        setAppUser(null);
      } finally {
        setLoading(false);
      }
    });
    return unsub;
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setReason(null);
    await loginWithUsername(username, password);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth());
    setAppUser(null);
    setReason(null);
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      fbUser,
      appUser,
      loading,
      reason,
      isAdmin: appUser?.role === 'admin',
      isSupervisor: appUser?.role === 'supervisor',
      login,
      logout,
      clearReason: () => setReason(null),
    }),
    [fbUser, appUser, loading, reason, login, logout],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AuthProvider missing');
  return c;
}

/**
 * Rupaya dikhane se pehle YE check hota hai.
 * Supervisor ke login par koi bhi paisa render nahi hota.
 */
export function useCanSeeMoney(): boolean {
  return useAuth().isAdmin;
}
