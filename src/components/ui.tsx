import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLang, useT } from '../i18n';
import type { DictKey } from '../i18n/en';
import { rupees } from '../lib/money';
import { useCanSeeMoney } from '../auth/AuthProvider';

// ---------------------------------------------------------------- Field
export function Field({
  label, hint, error, children,
}: { label?: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <div className="field">
      {label ? <label>{label}</label> : null}
      {children}
      {hint ? <div className="hint">{hint}</div> : null}
      {error ? <div className="err">{error}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------- Numeric input
/** Phone par NUMBER KEYPAD khulta hai (inputMode numeric) */
export function NumInput({
  value, onChange, placeholder, autoFocus, max,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  max?: number;
}) {
  return (
    <input
      className="num"
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      value={value}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(e) => {
        const clean = e.target.value.replace(/[^0-9]/g, '').slice(0, 9);
        if (max !== undefined && Number(clean) > max) return;
        onChange(clean);
      }}
    />
  );
}

/** Paise ke liye (decimal allowed) */
export function MoneyInput({
  value, onChange, placeholder,
}: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      className="num"
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, '').slice(0, 10))}
    />
  );
}

// ---------------------------------------------------------------- Money (role gated)
/**
 * Rupaya SIRF yahin se dikhta hai.
 * Supervisor ke login par kuch bhi render nahi hota (checklist 17).
 */
export function Money({ v, className = '' }: { v: number | null | undefined; className?: string }) {
  const can = useCanSeeMoney();
  if (!can) return null;
  const n = Number(v ?? 0);
  const cls = n < 0 ? 'neg' : '';
  return <span className={`money ${cls} ${className}`}>{rupees(n)}</span>;
}

/** Jahan sirf admin ko kuch bhi dikhana ho */
export function AdminOnly({ children }: { children: ReactNode }) {
  return useCanSeeMoney() ? <>{children}</> : null;
}

// ---------------------------------------------------------------- Buttons
export function Btn({
  children, onClick, kind = 'primary', size, disabled, type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: 'primary' | 'ghost' | 'danger' | 'danger-ghost' | 'grey';
  size?: 'sm';
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  const cls = {
    primary: 'btn',
    ghost: 'btn ghost',
    danger: 'btn danger',
    'danger-ghost': 'btn danger ghost',
    grey: 'btn grey',
  }[kind];
  return (
    <button type={type} className={`${cls}${size === 'sm' ? ' sm' : ''}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- Confirm dialog
export interface ConfirmReq {
  text: string;
  okText?: string;
  danger?: boolean;
  onOk: () => void | Promise<void>;
}

export function ConfirmDialog({ req, onClose }: { req: ConfirmReq | null; onClose: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  if (!req) return null;
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{t('common.confirmTitle')}</h3>
        <div>{req.text}</div>
        <div className="acts">
          <Btn kind="grey" onClick={onClose}>{t('common.cancel')}</Btn>
          <Btn
            kind={req.danger ? 'danger' : 'primary'}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await req.onOk();
              } finally {
                setBusy(false);
                onClose();
              }
            }}
          >
            {req.okText ?? t('common.yes')}
          </Btn>
        </div>
      </div>
    </div>
  );
}

/** Confirm box chalane ka chhota hook */
export function useConfirm() {
  const [req, setReq] = useState<ConfirmReq | null>(null);
  return {
    ask: (r: ConfirmReq) => setReq(r),
    node: <ConfirmDialog req={req} onClose={() => setReq(null)} />,
  };
}

// ---------------------------------------------------------------- Toast
export interface ToastMsg { text: string; kind?: 'ok' | 'err' }

export function useToast() {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = (text: string, kind: 'ok' | 'err' = 'ok') => {
    setMsg({ text, kind });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 2600);
  };
  return {
    show,
    ok: (text: string) => show(text, 'ok'),
    err: (text: string) => show(text, 'err'),
    node: msg ? <div className={`toast ${msg.kind}`}>{msg.text}</div> : null,
  };
}

// ---------------------------------------------------------------- Misc
export function Spinner() {
  return <div className="spinner" aria-label="loading" />;
}

export function Empty({ textKey, text }: { textKey?: DictKey; text?: string }) {
  const t = useT();
  return <div className="card center muted">{text ?? t(textKey ?? 'common.none')}</div>;
}

export function Badge({
  children, kind = 'teal',
}: { children: ReactNode; kind?: 'teal' | 'red' | 'green' | 'amber' | 'grey' }) {
  return <span className={`badge ${kind === 'teal' ? '' : kind}`}>{children}</span>;
}

export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <div className="langtoggle" role="group">
      <button aria-pressed={lang === 'hi'} onClick={() => setLang('hi')}>हिं</button>
      <button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
    </div>
  );
}

export function Chips<T extends string>({
  value, options, onChange, grid,
}: {
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
  grid?: boolean;
}) {
  return (
    <div className={grid ? 'stagegrid' : 'chips'}>
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          className="chip"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
