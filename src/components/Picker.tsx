import { useState, type ReactNode } from 'react';
import { useT } from '../i18n';

export interface PickerOption {
  v: string;
  label: string;
  /** Chhoti doosri line (jaise kaam ka naam) */
  sub?: string;
  /** Left side mein photo wagairah */
  icon?: ReactNode;
  disabled?: boolean;
}

/**
 * APP KE ANDAR wala dropdown.
 *
 * Android ka asli <select> ek kala dialog kholta hai jo app se bahar
 * ka lagta hai (malik ne bataya "ekdam bekar lagta hai"). Isliye yahan
 * apna list banaya hai -- wahi rang, wahi bade button, app ke andar hi.
 */
export function Picker({
  value, options, onChange, placeholder, title, disabled,
}: {
  value: string;
  options: PickerOption[];
  onChange: (v: string) => void;
  placeholder?: string;
  title?: string;
  disabled?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const sel = options.find((o) => o.v === value) ?? null;

  return (
    <>
      <button
        type="button"
        className="pickbtn"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {sel?.icon ? <span className="pickico">{sel.icon}</span> : null}
        <span className="grow truncate" style={{ textAlign: 'left' }}>
          {sel ? (
            <>
              {sel.label}
              {sel.sub ? <span className="small muted"> &middot; {sel.sub}</span> : null}
            </>
          ) : (
            <span className="muted">{placeholder ?? t('common.selectOne')}</span>
          )}
        </span>
        <span className="muted">&#9660;</span>
      </button>

      {open ? (
        <div className="backdrop" onClick={() => setOpen(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>{title ?? placeholder ?? t('common.selectOne')}</h3>
            <div className="picklist">
              {options.map((o) => (
                <button
                  key={o.v}
                  type="button"
                  className={`pickrow${o.v === value ? ' on' : ''}`}
                  disabled={o.disabled}
                  onClick={() => {
                    onChange(o.v);
                    setOpen(false);
                  }}
                >
                  {o.icon ? <span className="pickico">{o.icon}</span> : null}
                  <span className="grow" style={{ textAlign: 'left' }}>
                    {o.label}
                    {o.sub ? <div className="small muted">{o.sub}</div> : null}
                  </span>
                  {o.v === value ? <span className="tick">&#10003;</span> : null}
                </button>
              ))}
            </div>
            <div className="acts">
              <button type="button" className="btn grey" onClick={() => setOpen(false)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
