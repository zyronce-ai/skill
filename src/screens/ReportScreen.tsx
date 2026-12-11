import { useCallback, useEffect, useMemo, useState } from 'react';
import { Screen } from '../components/Shell';
import { AdminOnly, Btn, Empty, Field, Money, Spinner, useToast } from '../components/ui';
import { Picker } from '../components/Picker';
import { MissingRateWarning } from '../components/MissingRate';
import { DesignThumb } from '../components/DesignThumb';
import { useAppData } from '../data/AppData';
import { useAuth } from '../auth/AuthProvider';
import { entriesByRange } from '../data/work';
import { LIMITS } from '../data/core';
import { amountForEntry, rateForEntry } from '../domain/earnings';
import { findMissingRates } from '../domain/rateCheck';
import { SIZES, STAGES, type Size, type Stage, type WorkEntry } from '../domain/types';
import { useT } from '../i18n';
import { roleLabel, stageLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { currentYM, fmtDate, monthStart, todayIST } from '../lib/tz';
import { num } from '../lib/money';
import { EXCEL_MIME, excelBase64, toCsv, type Row } from '../lib/sheet';
import { saveAndShare, saveAndShareBinary } from '../lib/share';

export function ReportScreen() {
  const t = useT();
  const { isAdmin } = useAuth();
  const { staff, staffById, designs, designById, lots, rates } = useAppData();
  const toast = useToast();

  const [from, setFrom] = useState(monthStart(currentYM()));
  const [to, setTo] = useState(todayIST());
  const [staffId, setStaffId] = useState('');
  const [designId, setDesignId] = useState('');
  const [lotId, setLotId] = useState('');
  const [stage, setStage] = useState<Stage | ''>('');
  const [size, setSize] = useState<Size | ''>('');
  const [rows, setRows] = useState<WorkEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    setRows(null);
    try {
      setRows(await entriesByRange(from, to));
    } catch (e) {
      setErr(t(errKey(e)));
      setRows([]);
    }
  }, [from, to, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () =>
      (rows ?? []).filter(
        (e) =>
          (!staffId || e.staffId === staffId) &&
          (!designId || e.designId === designId) &&
          (!lotId || e.lotId === lotId) &&
          (!stage || e.stage === stage) &&
          (!size || e.size === size),
      ),
    [rows, staffId, designId, lotId, stage, size],
  );

  /** Summary: aadmi -> kaam -> design */
  const summary = useMemo(() => {
    const map = new Map<string, {
      staffId: string | null; stage: Stage; designCode: string;
      size: string; pieces: number; amount: number;
    }>();
    for (const e of filtered) {
      // Size bhi grouping mein hai, taki pata chale "kaun si size kisne sili"
      const key = `${e.staffId ?? '-'}|${e.stage}|${e.designId}|${e.size ?? '-'}`;
      const prev = map.get(key);
      const amt = isAdmin ? amountForEntry(e, rates) : 0;
      if (prev) {
        prev.pieces += e.pieces;
        prev.amount += amt;
      } else {
        map.set(key, {
          staffId: e.staffId, stage: e.stage, designCode: e.designCode,
          size: e.size ?? '-', pieces: e.pieces, amount: amt,
        });
      }
    }
    return [...map.values()].sort((a, b) => {
      const an = a.staffId ? staffById[a.staffId]?.name ?? '' : 'zzz';
      const bn = b.staffId ? staffById[b.staffId]?.name ?? '' : 'zzz';
      if (an !== bn) return an.localeCompare(bn);
      if (a.stage !== b.stage) return STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage);
      return b.pieces - a.pieces;
    });
  }, [filtered, isAdmin, rates, staffById]);

  /* Jin kaamon ka rate nahi daala, unko saaf batao -- warna ₹0 chup-chaap
     dikhta hai aur lagta hai app galat hai */
  const missingRates = useMemo(
    () => (isAdmin ? findMissingRates(filtered, rates) : []),
    [filtered, rates, isAdmin],
  );

  const totals = useMemo(
    () => ({
      pieces: filtered.reduce((s, e) => s + e.pieces, 0),
      amount: isAdmin ? filtered.reduce((s, e) => s + amountForEntry(e, rates), 0) : 0,
    }),
    [filtered, isAdmin, rates],
  );

  const exportRows = (): Row[] =>
    filtered.map((e) => {
      const base: Row = {
        Date: fmtDate(e.date),
        Stage: stageLabel(t, e.stage),
        Lot: e.lotNo,
        Design: e.designCode,
        Size: e.size ?? '',
        Person: e.staffId ? staffById[e.staffId]?.name ?? '' : '-',
        Pieces: e.pieces,
      };
      if (isAdmin) {
        base.Rate = rateForEntry(e, rates);
        base.Amount = amountForEntry(e, rates);
      }
      return base;
    });

  const doCsv = async () => {
    try {
      const name = `karkhana-report-${from}_${to}.csv`;
      await saveAndShare(name, toCsv(exportRows()), 'text/csv');
      toast.ok(t('report.exported'));
    } catch (e) {
      toast.err(t(errKey(e)));
    }
  };

  const doExcel = async () => {
    try {
      const sheets = [
        { name: 'Entries', rows: exportRows() },
        {
          name: 'Summary',
          rows: summary.map((s) => {
            const r: Row = {
              Person: s.staffId ? staffById[s.staffId]?.name ?? '' : '-',
              Stage: stageLabel(t, s.stage),
              Design: s.designCode,
              Size: s.size,
              Pieces: s.pieces,
            };
            if (isAdmin) r.Amount = s.amount;
            return r;
          }),
        },
      ];
      const name = `karkhana-report-${from}_${to}.xlsx`;
      await saveAndShareBinary(name, await excelBase64(sheets), EXCEL_MIME);
      toast.ok(t('report.exported'));
    } catch (e) {
      toast.err(t(errKey(e)));
    }
  };

  return (
    <Screen title={t('report.title')}>
      <div className="card">
        <div className="row" style={{ gap: 8 }}>
          <div className="grow">
            <Field label={t('common.fromDate')}>
              <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            </Field>
          </div>
          <div className="grow">
            <Field label={t('common.toDate')}>
              <input type="date" value={to} max={todayIST()} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
        </div>

        <Field label={t('report.staff')}>
          <Picker
            value={staffId}
            onChange={setStaffId}
            placeholder={t('common.all')}
            title={t('report.staff')}
            options={[
              { v: '', label: t('common.all') },
              ...staff.map((s) => ({ v: s.id, label: s.name, sub: roleLabel(t, s.role) })),
            ]}
          />
        </Field>
        <Field label={t('report.design')}>
          <Picker
            value={designId}
            onChange={setDesignId}
            placeholder={t('common.all')}
            title={t('report.design')}
            options={[
              { v: '', label: t('common.all') },
              ...designs.map((d) => ({
                v: d.id,
                label: d.code,
                sub: d.name || undefined,
                icon: <DesignThumb design={d} />,
              })),
            ]}
          />
        </Field>
        <Field label={t('report.lot')}>
          <Picker
            value={lotId}
            onChange={setLotId}
            placeholder={t('common.all')}
            title={t('report.lot')}
            options={[
              { v: '', label: t('common.all') },
              ...lots.map((l) => ({
                v: l.id,
                label: `${t('lot.no')} ${l.lotNo}`,
                sub: l.designCode,
                icon: <DesignThumb design={designById[l.designId]} />,
              })),
            ]}
          />
        </Field>
        <Field label={t('size.title')}>
          <Picker
            value={size}
            onChange={(v) => setSize(v as Size | '')}
            placeholder={t('common.all')}
            title={t('size.title')}
            options={[
              { v: '', label: t('common.all') },
              ...SIZES.map((sz) => ({
                v: sz, label: sz === 'Free' ? t('size.freeLong') : sz,
              })),
            ]}
          />
        </Field>
        <Field label={t('report.stage')}>
          <Picker
            value={stage}
            onChange={(v) => setStage(v as Stage | '')}
            placeholder={t('common.all')}
            title={t('report.stage')}
            options={[
              { v: '', label: t('common.all') },
              ...STAGES.map((s) => ({ v: s, label: stageLabel(t, s) })),
            ]}
          />
        </Field>
      </div>

      {err ? <div className="banner red">{err}</div> : null}
      <MissingRateWarning items={missingRates} />
      {rows === null ? <Spinner /> : null}

      {rows && rows.length >= LIMITS.report ? (
        <div className="banner">{t('report.tooMany', { n: LIMITS.report })}</div>
      ) : null}

      {rows && filtered.length === 0 ? <Empty text={t('report.noData')} /> : null}

      {filtered.length > 0 ? (
        <>
          <div className="card">
            <div className="row between">
              <strong>{t('common.total')}</strong>
              <span>
                {num(totals.pieces)} {t('common.pcs')}
                <AdminOnly> &middot; <Money v={totals.amount} /></AdminOnly>
              </span>
            </div>
            <div className="small muted">{t('report.rows', { n: filtered.length })}</div>
          </div>

          <h2>{t('report.summary')}</h2>
          <div className="card scrollx">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('common.person')}</th>
                  <th>{t('report.stage')}</th>
                  <th>{t('report.design')}</th>
                  <th>{t('size.title')}</th>
                  <th className="n">{t('common.pieces')}</th>
                  {isAdmin ? <th className="n">{t('common.amount')}</th> : null}
                </tr>
              </thead>
              <tbody>
                {summary.map((s, i) => (
                  <tr key={i}>
                    <td>{s.staffId ? staffById[s.staffId]?.name ?? '' : '-'}</td>
                    <td>{stageLabel(t, s.stage)}</td>
                    <td>{s.designCode}</td>
                    <td>{s.size}</td>
                    <td className="n">{num(s.pieces)}</td>
                    {isAdmin ? <td className="n"><Money v={s.amount} /></td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>{t('report.fullList')}</h2>
          <div className="card scrollx">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('common.date')}</th>
                  <th>{t('report.stage')}</th>
                  <th>{t('report.lot')}</th>
                  <th>{t('report.design')}</th>
                  <th>{t('size.title')}</th>
                  <th>{t('common.person')}</th>
                  <th className="n">{t('common.pieces')}</th>
                  {isAdmin ? <th className="n">{t('common.amount')}</th> : null}
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id}>
                    <td className="nowrap">{fmtDate(e.date)}</td>
                    <td>{stageLabel(t, e.stage)}</td>
                    <td>{e.lotNo}</td>
                    <td>{e.designCode}</td>
                    <td>{e.size ?? '-'}</td>
                    <td>{e.staffId ? staffById[e.staffId]?.name ?? '' : '-'}</td>
                    <td className="n">{num(e.pieces)}</td>
                    {isAdmin ? <td className="n"><Money v={amountForEntry(e, rates)} /></td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminOnly>
            <div className="row" style={{ gap: 8 }}>
              <Btn kind="ghost" onClick={doCsv}>{t('report.exportCsv')}</Btn>
              <Btn kind="ghost" onClick={doExcel}>{t('report.exportExcel')}</Btn>
            </div>
          </AdminOnly>
        </>
      ) : null}

      {toast.node}
    </Screen>
  );
}
