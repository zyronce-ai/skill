import { useEffect, useState } from 'react';
import { Screen } from '../components/Shell';
import { Btn, Field, Money, MoneyInput, Spinner, useToast } from '../components/ui';
import { getGlobalRate, setGlobalRate } from '../data/money';
import { useAppData } from '../data/AppData';
import type { RateDoc } from '../domain/types';
import { useT } from '../i18n';
import { errKey } from '../lib/errors';
import { fmtDate, todayIST } from '../lib/tz';

export function RatesScreen() {
  const t = useT();
  const toast = useToast();
  const { reload } = useAppData();
  const [dhaga, setDhaga] = useState<RateDoc | null>(null);
  const [press, setPress] = useState<RateDoc | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [d, p] = await Promise.all([getGlobalRate('dhaga'), getGlobalRate('press')]);
      setDhaga(d);
      setPress(p);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <Screen title={t('rate.title')} back>
      <div className="banner info">{t('rate.paidMonthSafe')}</div>
      {loading ? <Spinner /> : null}
      {!loading ? (
        <>
          <RateBlock
            title={t('rate.dhaga')}
            doc={dhaga}
            onSave={async (rate, from) => {
              await setGlobalRate('dhaga', rate, from);
              await Promise.all([load(), reload()]);
              toast.ok(t('rate.saved'));
            }}
          />
          <RateBlock
            title={t('rate.press')}
            doc={press}
            onSave={async (rate, from) => {
              await setGlobalRate('press', rate, from);
              await Promise.all([load(), reload()]);
              toast.ok(t('rate.saved'));
            }}
          />
        </>
      ) : null}
      {toast.node}
    </Screen>
  );
}

function RateBlock({
  title, doc, onSave,
}: {
  title: string;
  doc: RateDoc | null;
  onSave: (rate: number, from: string) => Promise<void>;
}) {
  const t = useT();
  const [val, setVal] = useState('');
  const [from, setFrom] = useState(todayIST());
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(null);
    const n = Number(val);
    if (val.trim() === '' || !Number.isFinite(n) || n < 0) return setErr(t('rate.needRate'));
    setBusy(true);
    try {
      await onSave(n, from);
      setVal('');
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const history = [...(doc?.history ?? [])].sort((a, b) => (a.from < b.from ? 1 : -1));

  return (
    <div className="card">
      <strong>{title}</strong>
      <div className="row between mt">
        <span>{t('rate.current')}</span>
        <Money v={doc?.current ?? 0} />
      </div>

      <div className="sep" />
      <Field label={t('rate.newRate')}>
        <MoneyInput value={val} onChange={setVal} placeholder="0" />
      </Field>
      <Field label={t('rate.effectiveFrom')} hint={t('rate.effectiveHint')} error={err}>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
      </Field>
      <Btn onClick={submit} disabled={busy}>{t('common.save')}</Btn>

      <h3>{t('rate.history')}</h3>
      {history.length === 0 ? (
        <div className="muted small">{t('rate.noHistory')}</div>
      ) : (
        <table className="tbl">
          <tbody>
            {history.map((h) => (
              <tr key={h.from}>
                <td>{fmtDate(h.from)}</td>
                <td className="n"><Money v={h.rate} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
