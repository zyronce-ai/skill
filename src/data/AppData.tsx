import {
  createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode,
} from 'react';
import { useAuth } from '../auth/AuthProvider';
import type { Design, Lot, Staff } from '../domain/types';
import { listDesigns, listLots, listStaff } from './work';
import { emptyRateBook, type RateBook } from '../domain/earnings';
import { loadRateBook } from './money';

/**
 * Chhoti aur kam badalne wali list (staff, design, lot) ek baar load hoti hain
 * aur app ke andar reuse hoti hain. Isse main screen bahut kam reads leta hai
 * (free plan ke 50,000 reads/din se bahut neeche).
 *
 * Badhne wali collections (entries, kharchi, payments) par KOI live listener
 * nahi hai -- wo screen ke hisab se filter + limit ke saath padhi jati hain.
 */
interface AppDataCtx {
  staff: Staff[];
  designs: Design[];
  lots: Lot[];
  /** rates sirf admin ke liye (supervisor ko rules hi mana kar dete hain) */
  rates: RateBook;
  loading: boolean;
  error: boolean;
  reload: () => Promise<void>;
  reloadLots: () => Promise<void>;
  staffById: Record<string, Staff>;
  designById: Record<string, Design>;
  lotById: Record<string, Lot>;
}

const Ctx = createContext<AppDataCtx | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const { appUser, isAdmin } = useAuth();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [rates, setRates] = useState<RateBook>(emptyRateBook());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    if (!appUser) return;
    setLoading(true);
    setError(false);
    try {
      const [s, d, l] = await Promise.all([listStaff(), listDesigns(), listLots()]);
      setStaff(s);
      setDesigns(d);
      setLots(l);
      if (isAdmin) setRates(await loadRateBook());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [appUser, isAdmin]);

  const reloadLots = useCallback(async () => {
    if (!appUser) return;
    try {
      setLots(await listLots());
    } catch {
      /* offline hone par cache wali list hi rahegi */
    }
  }, [appUser]);

  useEffect(() => {
    if (appUser) void reload();
    else {
      setStaff([]);
      setDesigns([]);
      setLots([]);
      setRates(emptyRateBook());
      setLoading(false);
    }
  }, [appUser, reload]);

  const value = useMemo<AppDataCtx>(() => {
    const staffById: Record<string, Staff> = {};
    for (const s of staff) staffById[s.id] = s;
    const designById: Record<string, Design> = {};
    for (const d of designs) designById[d.id] = d;
    const lotById: Record<string, Lot> = {};
    for (const l of lots) lotById[l.id] = l;
    return {
      staff, designs, lots, rates, loading, error,
      reload, reloadLots, staffById, designById, lotById,
    };
  }, [staff, designs, lots, rates, loading, error, reload, reloadLots]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppData(): AppDataCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppDataProvider missing');
  return c;
}
