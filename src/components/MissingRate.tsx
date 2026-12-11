import { useNavigate } from 'react-router-dom';
import type { MissingRate } from '../domain/rateCheck';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n';
import { Btn } from './ui';
import { num } from '../lib/money';

/**
 * "Rate nahi daala, isliye ₹0 dikh raha hai" wali chetavni.
 *
 * Supervisor ko ye nahi dikhti -- usko rupaye ki baat dikhani hi nahi hai.
 */
export function MissingRateWarning({ items }: { items: MissingRate[] }) {
  const t = useT();
  const nav = useNavigate();
  const { isAdmin } = useAuth();

  if (!isAdmin || items.length === 0) return null;

  const needsRateScreen = items.some((i) => i.kind === 'dhaga' || i.kind === 'press');
  const needsDesignScreen = items.some((i) => i.kind === 'silai');

  return (
    <div className="banner red">
      <strong>{t('rate.missingTitle')}</strong>
      <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
        {items.map((i) => (
          <li key={`${i.kind}-${i.designId ?? ''}`}>
            {i.kind === 'dhaga'
              ? t('rate.missingDhaga', { n: num(i.pieces) })
              : i.kind === 'press'
                ? t('rate.missingPress', { n: num(i.pieces) })
                : t('rate.missingSilai', { code: i.designCode ?? '', n: num(i.pieces) })}
          </li>
        ))}
      </ul>
      <div className="small" style={{ marginTop: 6 }}>{t('rate.missingHelp')}</div>
      <div className="row mt" style={{ gap: 8 }}>
        {needsRateScreen ? (
          <Btn kind="ghost" size="sm" onClick={() => nav('/rates')}>
            {t('rate.goSetRates')}
          </Btn>
        ) : null}
        {needsDesignScreen ? (
          <Btn kind="ghost" size="sm" onClick={() => nav('/design')}>
            {t('rate.goSetDesign')}
          </Btn>
        ) : null}
      </div>
    </div>
  );
}
