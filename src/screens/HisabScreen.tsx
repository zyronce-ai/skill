import { useCallback, useEffect, useMemo, useState } from 'react';
import { Screen } from '../components/Shell';
import { Badge, Btn, Empty, Field, Money, MoneyInput, Spinner, useConfirm, useToast } from '../components/ui';
import { MissingRateWarning } from '../components/MissingRate';
import { useAppData } from '../data/AppData';
import { useAuth } from '../auth/AuthProvider';
import {
  advancesAll, getSalaries, kharchiByMonth, loadRateBook, markPaid, paymentsAll, undoPaid,
} from '../data/money';
import { attendanceByMonth, entriesByMonth } from '../data/work';
import { advanceBalanceFor, buildHisab, carryInFor, snapshotFrom, type HisabCard } from '../domain/hisab';
import { rateOn } from '../domain/rates';
import { findMissingRates } from '../domain/rateCheck';
import type { RateBook } from '../domain/earnings';
import {
  SALARIED_ROLES, type Advance, type Attendance, type Kharchi, type PaymentSnapshot,
  type SalaryDoc, type Staff, type WorkEntry,
} from '../domain/types';
import { useT } from '../i18n';
import { roleLabel, stageLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { APP_VERSION } from '../firebase/config';
import { defaultHisabYM, fmtDateTime, monthEnd } from '../lib/tz';
import { num, rupees } from '../lib/money';

export function HisabScreen() {
  const t = useT();
  const { appUser } = useAuth();
  const { staff } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();

  const [ym, setYm] = useState(defaultHisabYM());
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<WorkEntry[]>([]);
  const [att, setAtt] = useState<Attendance[]>([]);
  const [kharchi, setKharchi] = useState<Kharchi[]>([]);
  const [advances, setAdvances] = useState<Advance[]>([]);
  const [payments, setPayments] = useState<PaymentSnapshot[]>([]);
  const [salaries, setSalaries] = useState<Record<string, SalaryDoc>>({});
  const [rates, setRates] = useState<RateBook>({ silai: {}, dhaga: null, press: null });
  const [cuts, setCuts] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const [e, a, k, adv, pay, sal, rb] = await Promise.all([
        entriesByMonth(ym),
        attendanceByMonth(ym),
        kharchiByMonth(ym),
        advancesAll(),
        paymentsAll(),
        getSalaries(),
        loadRateBook(),
      ]);
      setEntries(e);
      setAtt(a);
      setKharchi(k);
      setAdvances(adv);
      setPayments(pay);
      setSalaries(sal);
      setRates(rb);
      setCuts({});
    } catch (e2) {
      setErr(t(errKey(e2)));
    } finally {
      setLoading(false);
    }
  }, [ym, t]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Jinka is mahine kaam hai, ya salary wale chalu staff, ya jinko paid kiya */
  const rows = useMemo(() => {
    const activeIds = new Set<string>();
    for (const e of entries) if (e.staffId) activeIds.add(e.staffId);
    for (const a of att) activeIds.add(a.staffId);
    for (const k of kharchi) activeIds.add(k.staffId);
    for (const p of payments) if (p.ym === ym) activeIds.add(p.staffId);

    const list = staff.filter(
      (s) => activeIds.has(s.id) || (s.active && SALARIED_ROLES.includes(s.role)),
    );

    return list.map((s) => {
      const paid = payments.find((p) => p.staffId === s.id && p.ym === ym) ?? null;
      const myEntries = entries.filter((e) => e.staffId === s.id);
      const myAtt = att.filter((a) => a.staffId === s.id);
      const myKharchi = kharchi.filter((k) => k.staffId === s.id).reduce((x, k) => x + k.amount, 0);
      const salaryOnMonth = SALARIED_ROLES.includes(s.role)
        ? rateOn(monthEnd(ym), salaries[s.id]?.history) || salaries[s.id]?.current || 0
        : 0;

      const card = buildHisab({
        staff: s,
        ym,
        entries: myEntries,
        rates,
        monthlySalary: salaryOnMonth,
        attendance: myAtt,
        kharchiTotal: myKharchi,
        advanceBalanceBefore: advanceBalanceFor(s.id, ym, advances, payments),
        carryInDeduction: carryInFor(s.id, ym, payments),
        advanceCutOverride:
          cuts[s.id] === undefined || cuts[s.id] === '' ? undefined : Number(cuts[s.id]),
      });
      return { staff: s, card, paid };
    });
  }, [staff, entries, att, kharchi, advances, payments, salaries, rates, ym, cuts]);

  /* Paisa dene se PEHLE pata chal jaye ki kisi kaam ka rate chhoot gaya hai */
  const missingRates = useMemo(() => findMissingRates(entries, rates), [entries, rates]);

  const totals = useMemo(() => {
    let toPay = 0;
    let kh = 0;
    let earn = 0;
    for (const r of rows) {
      if (r.paid) {
        kh += r.paid.kharchi ?? 0;
        earn += r.paid.pieceEarnings ?? 0;
      } else {
        toPay += r.card.payable;
        kh += r.card.kharchi;
        earn += r.card.pieceEarnings;
      }
    }
    return { toPay, kh, earn };
  }, [rows]);

  return (
    <Screen title={t('hisab.title')} back>
      <div className="card">
        <Field label={t('common.month')} hint={t('hisab.payBy')}>
          <input type="month" value={ym} onChange={(e) => setYm(e.target.value || defaultHisabYM())} />
        </Field>
        <div className="row between"><span>{t('hisab.totalToPay')}</span><Money v={totals.toPay} /></div>
        <div className="row between"><span>{t('hisab.totalKharchi')}</span><Money v={totals.kh} /></div>
        <div className="row between"><span>{t('hisab.totalEarnings')}</span><Money v={totals.earn} /></div>
      </div>

      {err ? <div className="banner red">{err}</div> : null}
      {!loading ? <MissingRateWarning items={missingRates} /> : null}
      {loading ? <Spinner /> : null}
      {!loading && rows.length === 0 ? <Empty text={t('hisab.noStaff')} /> : null}

      {!loading
        ? rows.map((r) => (
            <HisabCardView
              key={r.staff.id}
              staff={r.staff}
              card={r.card}
              paid={r.paid}
              cutText={cuts[r.staff.id] ?? ''}
              onCut={(v) => setCuts((c) => ({ ...c, [r.staff.id]: v }))}
              onPay={() =>
                confirm.ask({
                  text: t('hisab.confirmPaid', {
                    name: r.staff.name,
                    amount: rupees(r.card.payable),
                  }),
                  okText: t('hisab.markPaid'),
                  onOk: async () => {
                    try {
                      await markPaid(snapshotFrom(r.card, appUser!.uid, APP_VERSION));
                      toast.ok(t('hisab.paidDone'));
                      await load();
                    } catch (e) {
                      toast.err(t(errKey(e)));
                    }
                  },
                })
              }
              onUndo={() =>
                confirm.ask({
                  text: t('hisab.confirmUndo', { name: r.staff.name }),
                  danger: true,
                  okText: t('hisab.undoPaid'),
                  onOk: async () => {
                    try {
                      await undoPaid(r.staff.id, ym);
                      toast.ok(t('hisab.undoDone'));
                      await load();
                    } catch (e) {
                      toast.err(t(errKey(e)));
                    }
                  },
                })
              }
            />
          ))
        : null}

      {confirm.node}
      {toast.node}
    </Screen>
  );
}

function HisabCardView({
  staff, card, paid, cutText, onCut, onPay, onUndo,
}: {
  staff: Staff;
  card: HisabCard;
  paid: PaymentSnapshot | null;
  cutText: string;
  onCut: (v: string) => void;
  onPay: () => void;
  onUndo: () => void;
}) {
  const t = useT();

  // Paid ho gaya to SNAPSHOT ke number dikhte hain (rate badalne se nahi badlenge)
  const v = paid
    ? {
        stagePieces: paid.stagePieces ?? {},
        perDesign: paid.perDesign ?? [],
        pieceEarnings: paid.pieceEarnings ?? 0,
        salary: paid.salary ?? 0,
        leaveDays: paid.leaveDays ?? 0,
        leaveDeduction: paid.leaveDeduction ?? 0,
        kharchi: paid.kharchi ?? 0,
        carryInDeduction: paid.carryInDeduction ?? 0,
        advanceBalanceBefore: paid.advanceBalanceBefore ?? 0,
        advanceCut: paid.advanceCut ?? 0,
        advanceLeft: (paid.advanceBalanceBefore ?? 0) - (paid.advanceCut ?? 0),
        payable: paid.netPay ?? 0,
        carryOut: paid.carryOut ?? 0,
        isNegative: (paid.carryOut ?? 0) > 0,
      }
    : {
        stagePieces: card.stagePieces,
        perDesign: card.perDesign,
        pieceEarnings: card.pieceEarnings,
        salary: card.salary,
        leaveDays: card.leaveDays,
        leaveDeduction: card.leaveDeduction,
        kharchi: card.kharchi,
        carryInDeduction: card.carryInDeduction,
        advanceBalanceBefore: card.advanceBalanceBefore,
        advanceCut: card.advanceCut,
        advanceLeft: card.advanceBalanceAfter,
        payable: card.payable,
        carryOut: card.carryOut,
        isNegative: card.isNegative,
      };

  return (
    <div className={`card ${paid ? 'flag-green' : ''}`}>
      <div className="row between">
        <div>
          <strong style={{ fontSize: '1.05rem' }}>{staff.name}</strong>
          <div className="small muted">{roleLabel(t, staff.role)}</div>
        </div>
        {paid ? (
          <Badge kind="green">{t('hisab.paidOn', { date: fmtDateTime(paid.paidAt) })}</Badge>
        ) : (
          <Badge kind="amber">{t('hisab.pending')}</Badge>
        )}
      </div>

      {Object.keys(v.stagePieces).length ? (
        <div className="small mt">
          {Object.entries(v.stagePieces).map(([s, n]) => (
            <span key={s} style={{ marginRight: 10 }}>
              {stageLabel(t, s as never)}: <strong>{num(n as number)}</strong>
            </span>
          ))}
        </div>
      ) : null}

      {v.perDesign.length ? (
        <div className="small muted">
          {t('hisab.perDesign')}:{' '}
          {v.perDesign.map((d) => `${d.designCode} ${num(d.pieces)}`).join(', ')}
        </div>
      ) : null}

      <div className="sep" />
      <table className="tbl">
        <tbody>
          {v.pieceEarnings ? (
            <tr><td>{t('hisab.pieceEarnings')}</td><td className="n"><Money v={v.pieceEarnings} /></td></tr>
          ) : null}
          {v.salary ? (
            <tr><td>{t('hisab.salary')}</td><td className="n"><Money v={v.salary} /></td></tr>
          ) : null}
          {v.leaveDeduction ? (
            <tr>
              <td>{t('hisab.leaveCut', { days: v.leaveDays })}</td>
              <td className="n"><Money v={-v.leaveDeduction} /></td>
            </tr>
          ) : null}
          {v.kharchi ? (
            <tr><td>{t('hisab.kharchiCut')}</td><td className="n"><Money v={-v.kharchi} /></td></tr>
          ) : null}
          {v.carryInDeduction ? (
            <tr><td>{t('hisab.carryIn')}</td><td className="n"><Money v={-v.carryInDeduction} /></td></tr>
          ) : null}
          {v.advanceBalanceBefore ? (
            <tr><td>{t('hisab.advanceBalance')}</td><td className="n"><Money v={v.advanceBalanceBefore} /></td></tr>
          ) : null}
          {v.advanceCut || (!paid && card.advanceBalanceBefore > 0) ? (
            <tr>
              <td>{t('hisab.advanceCut')}</td>
              <td className="n">
                {paid ? (
                  <Money v={-v.advanceCut} />
                ) : (
                  <div style={{ width: 110, marginLeft: 'auto' }}>
                    <MoneyInput
                      value={cutText === '' ? String(card.advanceCut) : cutText}
                      onChange={onCut}
                    />
                  </div>
                )}
              </td>
            </tr>
          ) : null}
          {v.advanceLeft ? (
            <tr><td>{t('hisab.advanceLeft')}</td><td className="n"><Money v={v.advanceLeft} /></td></tr>
          ) : null}
        </tbody>
      </table>

      {!paid && Number(cutText) > card.advanceBalanceBefore ? (
        <div className="err">{t('hisab.cutTooMuch', { max: rupees(card.advanceBalanceBefore) })}</div>
      ) : null}

      <div className="row between mt">
        <strong>{t('hisab.toPay')}</strong>
        <strong className="money pay" style={{ fontSize: '1.25rem' }}>
          <Money v={v.payable} />
        </strong>
      </div>

      {v.isNegative ? (
        <div className="banner red mt">
          {t('hisab.negative')} &middot; {t('hisab.payZero')}
          <br />
          {t('hisab.carryOut', { amount: rupees(v.carryOut) })}
        </div>
      ) : null}

      <div className="mt">
        {paid ? (
          <>
            <div className="small muted mb">{t('hisab.snapshotNote')}</div>
            <Btn kind="danger-ghost" onClick={onUndo}>{t('hisab.undoPaid')}</Btn>
          </>
        ) : (
          <Btn onClick={onPay}>{t('hisab.markPaid')}</Btn>
        )}
      </div>
    </div>
  );
}
