import { useCallback, useEffect, useMemo, useState } from 'react';
import { Screen } from '../components/Shell';
import { Badge, Btn, Chips, Empty, Field, Money, MoneyInput, Spinner, useConfirm, useToast } from '../components/ui';
import { useAppData } from '../data/AppData';
import { useAuth } from '../auth/AuthProvider';
import {
  addAdvance, advancesAll, deleteAdvance, deleteKharchi, kharchiByMonth, paymentsAll, saveKharchiMany,
} from '../data/money';
import { listLocks } from '../data/work';
import { advanceBalanceFor, isAdvanceCut, totalAdvanceCut } from '../domain/hisab';
import type { Advance, Kharchi, PaymentSnapshot } from '../domain/types';
import { Picker } from '../components/Picker';
import { useT } from '../i18n';
import { roleLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { currentYM, fmtDate, isFuture, lastSundayIST, todayIST, ymOf } from '../lib/tz';

export function KharchiScreen() {
  const t = useT();
  const [tab, setTab] = useState<'kharchi' | 'advance'>('kharchi');

  return (
    <Screen title={t('kharchi.title')} back>
      <Chips
        value={tab}
        onChange={setTab}
        options={[
          { v: 'kharchi' as const, label: t('kharchi.tabKharchi') },
          { v: 'advance' as const, label: t('kharchi.tabAdvance') },
        ]}
      />
      <div className="mt">{tab === 'kharchi' ? <KharchiTab /> : <AdvanceTab />}</div>
    </Screen>
  );
}

// ======================================================= KHARCHI
function KharchiTab() {
  const t = useT();
  const { appUser } = useAuth();
  const { staff, staffById } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();

  const [date, setDate] = useState(lastSundayIST());
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [ym, setYm] = useState(currentYM());
  const [list, setList] = useState<Kharchi[] | null>(null);
  const [locked, setLocked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff]);

  const load = useCallback(async () => {
    try {
      const [k, locks] = await Promise.all([kharchiByMonth(ym), listLocks(ym)]);
      setList(k);
      setLocked(new Set(locks));
    } catch {
      setList([]);
    }
  }, [ym]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveAll = async () => {
    setErr(null);
    if (isFuture(date)) return setErr(t('err.noFutureDate'));
    const rows = activeStaff
      .map((s) => ({ staffId: s.id, amount: Number(amounts[s.id] ?? '') }))
      .filter((r) => Number.isFinite(r.amount) && r.amount > 0);
    if (!rows.length) return setErr(t('kharchi.nothingFilled'));

    const blocked = rows.find((r) => locked.has(r.staffId) && ymOf(date) === ym);
    if (blocked) {
      return setErr(t('entry.monthPaid', { name: staffById[blocked.staffId]?.name ?? '' }));
    }

    setBusy(true);
    try {
      const n = await saveKharchiMany(date, rows, appUser!.uid);
      setAmounts({});
      toast.ok(t('kharchi.savedN', { n }));
      if (ymOf(date) !== ym) setYm(ymOf(date));
      else await load();
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const total = (list ?? []).reduce((s, k) => s + k.amount, 0);

  return (
    <>
      <div className="card">
        <Field label={t('kharchi.sundayDate')} hint={t('kharchi.fillHint')}>
          <input type="date" value={date} max={todayIST()} onChange={(e) => setDate(e.target.value)} />
        </Field>

        {activeStaff.map((s) => (
          <div key={s.id} className="item">
            <div className="grow">
              <strong>{s.name}</strong>
              <div className="small muted">{roleLabel(t, s.role)}</div>
            </div>
            <div style={{ width: 110 }}>
              <input
                className="num"
                inputMode="decimal"
                style={{ minHeight: 44, padding: '6px 8px', border: '2px solid var(--line)', borderRadius: 8, width: '100%', fontSize: '1.1rem', textAlign: 'center' }}
                value={amounts[s.id] ?? ''}
                placeholder="0"
                onChange={(e) =>
                  setAmounts((a) => ({ ...a, [s.id]: e.target.value.replace(/[^0-9.]/g, '').slice(0, 8) }))
                }
              />
            </div>
          </div>
        ))}

        {err ? <div className="err mt">{err}</div> : null}
        <div className="mt">
          <Btn onClick={saveAll} disabled={busy}>{t('common.saveAll')}</Btn>
        </div>
      </div>

      <h2>{t('kharchi.monthList')}</h2>
      <div className="card">
        <Field label={t('common.month')}>
          <input type="month" value={ym} onChange={(e) => setYm(e.target.value || currentYM())} />
        </Field>
        <div className="row between">
          <strong>{t('kharchi.total')}</strong>
          <Money v={total} />
        </div>
      </div>

      {list === null ? <Spinner /> : null}
      {list && list.length === 0 ? <Empty text={t('kharchi.noKharchi')} /> : null}
      {list && list.length > 0 ? (
        <div className="card">
          {list
            .slice()
            .sort((a, b) => (a.date < b.date ? 1 : -1))
            .map((k) => (
              <div key={k.id} className="item">
                <div className="grow">
                  <strong>{staffById[k.staffId]?.name ?? k.staffId}</strong>
                  <div className="small muted">{fmtDate(k.date)}</div>
                </div>
                <Money v={k.amount} />
                <button
                  className="btn danger ghost sm"
                  onClick={() => {
                    if (locked.has(k.staffId)) {
                      toast.err(t('kharchi.paidLocked'));
                      return;
                    }
                    confirm.ask({
                      text: t('kharchi.confirmDelete'),
                      danger: true,
                      okText: t('common.delete'),
                      onOk: async () => {
                        try {
                          await deleteKharchi(k.id);
                          toast.ok(t('common.deleted'));
                          await load();
                        } catch (e) {
                          toast.err(t(errKey(e)));
                        }
                      },
                    });
                  }}
                >
                  {t('common.delete')}
                </button>
              </div>
            ))}
        </div>
      ) : null}
      {confirm.node}
      {toast.node}
    </>
  );
}

// ======================================================= ADVANCE
function AdvanceTab() {
  const t = useT();
  const { appUser } = useAuth();
  const { staff, staffById } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();

  const [staffId, setStaffId] = useState('');
  const [date, setDate] = useState(todayIST());
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [ym, setYm] = useState(currentYM());
  const [all, setAll] = useState<Advance[] | null>(null);
  const [payments, setPayments] = useState<PaymentSnapshot[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff]);

  const load = useCallback(async () => {
    try {
      const [a, p] = await Promise.all([advancesAll(), paymentsAll()]);
      setAll(a);
      setPayments(p);
    } catch {
      setAll([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setErr(null);
    if (!staffId) return setErr(t('advance.needStaff'));
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return setErr(t('advance.needAmount'));
    if (isFuture(date)) return setErr(t('err.noFutureDate'));
    setBusy(true);
    try {
      await addAdvance(staffId, date, n, note, appUser!.uid);
      setAmount('');
      setNote('');
      toast.ok(t('advance.saved'));
      await load();
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const monthList = (all ?? []).filter((a) => a.ym === ym);

  return (
    <>
      <div className="card">
        <Field label={t('common.person')}>
          <Picker
            value={staffId}
            onChange={setStaffId}
            placeholder={t('entry.selectStaff')}
            title={t('common.person')}
            options={activeStaff.map((s) => ({
              v: s.id, label: s.name, sub: roleLabel(t, s.role),
            }))}
          />
        </Field>
        {staffId && all ? (
          <div className="row between mb">
            <span>{t('advance.balance')}</span>
            <Money v={advanceBalanceFor(staffId, currentYM(), all, payments)} />
          </div>
        ) : null}
        <Field label={t('common.date')}>
          <input type="date" value={date} max={todayIST()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t('common.amount')}>
          <MoneyInput value={amount} onChange={setAmount} placeholder="0" />
        </Field>
        <Field label={t('common.note')} hint={t('common.optional')} error={err}>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Btn onClick={save} disabled={busy}>{t('advance.new')}</Btn>
      </div>

      <h2>{t('advance.monthList')}</h2>
      <div className="card">
        <Field label={t('common.month')}>
          <input type="month" value={ym} onChange={(e) => setYm(e.target.value || currentYM())} />
        </Field>
        <div className="row between">
          <strong>{t('common.total')}</strong>
          <Money v={monthList.reduce((s, a) => s + a.amount, 0)} />
        </div>
      </div>

      {all === null ? <Spinner /> : null}
      {all && monthList.length === 0 ? <Empty text={t('advance.noAdvance')} /> : null}
      {monthList.length > 0 ? (
        <div className="card">
          {monthList
            .slice()
            .sort((a, b) => (a.date < b.date ? 1 : -1))
            .map((a) => {
              const staffAdv = (all ?? []).filter((x) => x.staffId === a.staffId);
              const cut = isAdvanceCut(a.id, staffAdv, totalAdvanceCut(a.staffId, payments));
              return (
                <div key={a.id} className="item">
                  <div className="grow">
                    <strong>{staffById[a.staffId]?.name ?? a.staffId}</strong>
                    <div className="small muted">
                      {fmtDate(a.date)}{a.note ? ` \u00B7 ${a.note}` : ''}
                    </div>
                    {cut ? <Badge kind="grey">{t('hisab.paid')}</Badge> : null}
                  </div>
                  <Money v={a.amount} />
                  <button
                    className="btn danger ghost sm"
                    onClick={() => {
                      if (cut) {
                        toast.err(t('advance.cutLocked'));
                        return;
                      }
                      confirm.ask({
                        text: t('advance.confirmDelete'),
                        danger: true,
                        okText: t('common.delete'),
                        onOk: async () => {
                          try {
                            await deleteAdvance(a.id);
                            toast.ok(t('common.deleted'));
                            await load();
                          } catch (e) {
                            toast.err(t(errKey(e)));
                          }
                        },
                      });
                    }}
                  >
                    {t('common.delete')}
                  </button>
                </div>
              );
            })}
        </div>
      ) : null}
      {confirm.node}
      {toast.node}
    </>
  );
}
