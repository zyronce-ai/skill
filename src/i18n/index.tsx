import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en, type Dict, type DictKey } from './en';
import { hi } from './hi';

export type Lang = 'hi' | 'en';

const DICTS: Record<Lang, Dict> = { en, hi };
const STORE_KEY = 'kh.lang';

export type TFunc = (key: DictKey, vars?: Record<string, string | number>) => string;

interface LangCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggle: () => void;
  t: TFunc;
}

const Ctx = createContext<LangCtx | null>(null);

function readStored(): Lang {
  try {
    const v = localStorage.getItem(STORE_KEY);
    if (v === 'en' || v === 'hi') return v;
  } catch {
    /* localStorage band ho to default */
  }
  return 'hi'; // default Hinglish
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readStored);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, lang);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback<TFunc>(
    (key, vars) => {
      let s: string = DICTS[lang][key] ?? en[key] ?? String(key);
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          s = s.split(`{${k}}`).join(String(v));
        }
      }
      return s;
    },
    [lang],
  );

  const value = useMemo<LangCtx>(
    () => ({
      lang,
      setLang: setLangState,
      toggle: () => setLangState((l) => (l === 'hi' ? 'en' : 'hi')),
      t,
    }),
    [lang, t],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang(): LangCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('LangProvider missing');
  return c;
}

export function useT(): TFunc {
  return useLang().t;
}

export type { DictKey };
