import { useState } from 'react';
import { DesignThumb } from './DesignThumb';
import { Btn, Empty } from './ui';
import { useAppData } from '../data/AppData';
import type { Lot } from '../domain/types';
import { useT } from '../i18n';

/**
 * Lot chunne wala dropdown.
 * Normal <select> mein photo nahi dikh sakti, isliye ye dialog list hai
 * jisme lot no + design code + PHOTO teeno dikhte hain.
 */
export function LotPicker({
  lots, value, onChange,
}: {
  lots: Lot[];
  value: string | null;
  onChange: (lotId: string) => void;
}) {
  const t = useT();
  const { designById } = useAppData();
  const [open, setOpen] = useState(false);
  const sel = lots.find((l) => l.id === value) ?? null;

  return (
    <>
      <button
        type="button"
        className="chip"
        style={{ width: '100%', minHeight: 60, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}
        onClick={() => setOpen(true)}
      >
        {sel ? (
          <>
            <DesignThumb design={designById[sel.designId]} />
            <span className="grow">
              <strong>{t('lot.no')} {sel.lotNo}</strong>
              <br />
              <span className="small muted">{sel.designCode}</span>
            </span>
          </>
        ) : (
          <span className="grow muted">{t('entry.selectLot')}</span>
        )}
        <span className="muted">&#9660;</span>
      </button>

      {open ? (
        <div className="backdrop" onClick={() => setOpen(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>{t('entry.selectLot')}</h3>
            {lots.length === 0 ? <Empty text={t('entry.noOpenLots')} /> : null}
            {lots.map((l) => (
              <div
                key={l.id}
                className="item"
                role="button"
                onClick={() => {
                  onChange(l.id);
                  setOpen(false);
                }}
              >
                <DesignThumb design={designById[l.designId]} />
                <div className="grow">
                  <strong>{t('lot.no')} {l.lotNo}</strong>
                  <div className="small muted">{l.designCode}</div>
                </div>
                {value === l.id ? <span>&#10003;</span> : null}
              </div>
            ))}
            <div className="acts">
              <Btn kind="grey" onClick={() => setOpen(false)}>{t('common.cancel')}</Btn>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
