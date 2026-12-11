import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Screen } from '../components/Shell';
import { Btn, Chips, Empty, Field, NumInput, Spinner, useConfirm, useToast } from '../components/ui';
import { LotPicker } from '../components/LotPicker';
import { Picker } from '../components/Picker';
import { DesignThumb } from '../components/DesignThumb';
import { useAppData } from '../data/AppData';
import { useAuth } from '../auth/AuthProvider';
import { addEntry, deleteEntry, entriesByDate, listLocks } from '../data/work';
import {
  checkOverLimit, checkOverLimitSize, hasSizes, lotSizes, sizeStageRows, stageRows,
} from '../domain/chain';
import {
  STAGES, STAGE_ROLES, STAGE_STAFF_OPTIONAL, type Size, type Stage, type WorkEntry,
} from '../domain/types';
import { useT } from '../i18n';
import { roleLabel, stageLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { fmtDate, isFuture, todayIST, ymOf } from '../lib/tz';
import { num } from '../lib/money';

export function EntryScreen() {
  const t = useT();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { appUser, isAdmin } = useAuth();
  const { lots, staff, staffById, designById, reloadLots } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();

  const [date, setDate] = useState<string>(todayIST());
  const [stage, setStage] = useState<Stage>('silai');
  const [lotId, setLotId] = useState<string | null>(params.get('lot'));
  const [staffId, setStaffId] = useState<string>('');
  const [size, setSize] = useState<Size | ''>('');
  const [pieces, setPieces] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [dayEntries, setDayEntries] = useState<WorkEntry[] | null>(null);
  const [lockedStaff, setLockedStaff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const openLots = useMemo(() => lots.filter((l) => l.status === 'open'), [lots]);
  const lot = lots.find((l) => l.id === lotId) ?? null;

  // Us stage par kaun kaam karta hai, sirf CHALU staff
  const staffOptions = useMemo(() => {
    const roles = STAGE_ROLES[stage];
    return staff.filter((s) => s.active && roles.includes(s.role));
  }, [staff, stage]);

  const loadDay = useCallback(async () => {
    try {
      const list = await entriesByDate(date);
      list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      setDayEntries(list);
    } catch {
      setDayEntries([]);
    }
  }, [date]);

  useEffect(() => {
    void loadDay();
  }, [loadDay]);

  // Us mahine ke paid (locked) staff -- ek chhoti query
  useEffect(() => {
    let alive = true;
    listLocks(ymOf(date))
      .then((ids) => alive && setLockedStaff(new Set(ids)))
      .catch(() => alive && setLockedStaff(new Set()));
    return () => {
      alive = false;
    };
  }, [date]);

  // Stage badla to agar chuna hua aadmi us stage ka nahi hai, hata do
  useEffect(() => {
    if (staffId && !staffOptions.some((s) => s.id === staffId)) setStaffId('');
  }, [staffOptions, staffId]);

  /* Is lot mein kaun si size rakhi gayi hai */
  const sizes = useMemo(() => (lot ? lotSizes(lot) : []), [lot]);
  const lotHasSizes = Boolean(lot && hasSizes(lot));

  // Lot badla to agar chuni hui size us lot mein nahi hai, hata do
  useEffect(() => {
    if (size && !sizes.includes(size as Size)) setSize('');
  }, [sizes, size]);

  const statusLine = useMemo(() => {
    if (!lot) return null;
    const row = stageRows(lot.c, lot.targetPieces).find((r) => r.stage === stage)!;
    return t('entry.stageStatus', {
      stage: stageLabel(t, stage),
      done: num(row.done),
      base: num(row.base),
      pending: num(row.pending),
    });
  }, [lot, stage, t]);

  /* Size chuni ho to US SIZE ka status bhi dikhao -- asli kaam ki baat */
  const sizeStatusLine = useMemo(() => {
    if (!lot || !size) return null;
    const row = sizeStageRows(lot, size as Size).find((r) => r.stage === stage)!;
    return t('size.stageStatus', {
      stage: stageLabel(t, stage),
      size: size === 'Free' ? t('size.freeLong') : size,
      done: num(row.done),
      base: num(row.base),
      pending: num(row.pending),
    });
  }, [lot, size, stage, t]);

  const doSave = async () => {
    const n = Number(pieces);
    setBusy(true);
    setErr(null);
    try {
      await addEntry({
        date,
        stage,
        lotId: lot!.id,
        lotNo: lot!.lotNo,
        designId: lot!.designId,
        designCode: lot!.designCode,
        staffId: staffId || null,
        staffRole: staffId ? staffById[staffId]?.role ?? null : null,
        size: size || null,
        pieces: n,
        createdBy: appUser!.uid,
      });
      toast.ok(t('entry.saved'));
      setPieces(''); // date / stage / lot waise hi rehte hain, agli entry turant
      await Promise.all([loadDay(), reloadLots()]);
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const onSave = () => {
    setErr(null);
    const n = Number(pieces);

    if (!lot) return setErr(t('entry.needLot'));
    if (lot.status !== 'open') return setErr(t('entry.lotClosed'));
    if (isFuture(date)) return setErr(t('entry.futureDate'));
    if (!STAGE_STAFF_OPTIONAL[stage] && !staffId) return setErr(t('entry.needStaff'));
    if (lotHasSizes && !size) return setErr(t('size.needSize'));
    if (!Number.isInteger(n) || n <= 0) return setErr(t('entry.needPieces'));

    if (staffId && lockedStaff.has(staffId)) {
      return setErr(t('entry.monthPaid', { name: staffById[staffId]?.name ?? '' }));
    }

    // Over-limit warning: confirm ke BAAD hi save (checklist 13)
    // Size rakhi ho to SIZE ka check pehle -- kul total theek lag sakta hai
    // aur phir bhi ek size galat ho sakti hai.
    if (lotHasSizes && size) {
      const sChk = checkOverLimitSize(stage, n, lot, size as Size);
      if (sChk.over) {
        confirm.ask({
          text: t('size.overLimit', {
            size: size === 'Free' ? t('size.freeLong') : size,
            stage: stageLabel(t, stage),
            willBe: num(sChk.willBe),
            base: num(sChk.base),
          }),
          okText: t('common.save'),
          onOk: doSave,
        });
        return;
      }
    }

    const chk = checkOverLimit(stage, n, lot.c, lot.targetPieces);
    if (chk.over) {
      confirm.ask({
        text: t('entry.overLimit', {
          stage: stageLabel(t, stage),
          willBe: num(chk.willBe),
          base: num(chk.base),
        }),
        okText: t('common.save'),
        onOk: doSave,
      });
      return;
    }
    void doSave();
  };

  const onDelete = (e: WorkEntry) => {
    if (e.staffId && lockedStaff.has(e.staffId)) {
      toast.err(t('entry.monthPaid', { name: staffById[e.staffId]?.name ?? '' }));
      return;
    }
    confirm.ask({
      text: t('entry.confirmDelete'),
      danger: true,
      okText: t('common.delete'),
      onOk: async () => {
        try {
          await deleteEntry(e);
          toast.ok(t('common.deleted'));
          await Promise.all([loadDay(), reloadLots()]);
        } catch (e2) {
          toast.err(t(errKey(e2)));
        }
      },
    });
  };

  return (
    <Screen title={t('entry.title')}>
      <div className="card">
        <Field label={t('common.date')}>
          <input
            type="date"
            value={date}
            max={todayIST()}
            onChange={(e) => setDate(e.target.value || todayIST())}
          />
        </Field>

        <h3>{t('entry.stage')}</h3>
        <Chips
          grid
          value={stage}
          onChange={setStage}
          options={STAGES.map((s) => ({ v: s, label: stageLabel(t, s) }))}
        />

        <h3>{t('entry.lot')}</h3>
        {openLots.length === 0 ? (
          <>
            <Empty text={t('entry.noOpenLots')} />
            <Btn onClick={() => nav('/lot-form')}>{t('entry.newLot')}</Btn>
          </>
        ) : (
          <LotPicker lots={openLots} value={lotId} onChange={setLotId} />
        )}

        {statusLine ? <div className="banner info mt">{statusLine}</div> : null}

        {lotHasSizes ? (
          <>
            <h3>{t('size.title')}</h3>
            <Chips
              value={size}
              onChange={(v) => setSize(v as Size | '')}
              options={sizes.map((sz) => ({
                v: sz as Size | '',
                label: sz === 'Free' ? t('size.freeLong') : sz,
              }))}
            />
            {sizeStatusLine ? (
              <div className="banner info mt">{sizeStatusLine}</div>
            ) : null}
          </>
        ) : null}

        <h3>{stage === 'jama' ? t('entry.whoTook') : t('entry.whoDidIt')}</h3>
        {STAGE_ROLES[stage].length === 0 ? (
          <div className="muted">{t('entry.nobody')}</div>
        ) : staffOptions.length === 0 ? (
          /* Khali dropdown kabhi nahi -- saaf batao kya karna hai */
          <div className="banner red">
            {t('entry.noStaffForStage', {
              role: STAGE_ROLES[stage].map((r) => roleLabel(t, r)).join(' / '),
            })}
            <div className="mt">
              {isAdmin ? (
                <Btn kind="ghost" size="sm" onClick={() => nav('/staff')}>
                  {t('entry.goMakeStaff')}
                </Btn>
              ) : (
                <span className="small">{t('entry.askOwnerStaff')}</span>
              )}
            </div>
          </div>
        ) : (
          <Field
            hint={
              stage === 'jama'
                ? t('entry.whoTookHint')
                : STAGE_STAFF_OPTIONAL[stage]
                  ? t('common.optional')
                  : undefined
            }
          >
            <Picker
              value={staffId}
              onChange={setStaffId}
              placeholder={t('entry.selectStaff')}
              title={stage === 'jama' ? t('entry.whoTook') : t('entry.whoDidIt')}
              options={staffOptions.map((s) => ({
                v: s.id,
                label: s.name,
                sub: `${roleLabel(t, s.role)}${lockedStaff.has(s.id) ? ` \u00B7 ${t('hisab.paid')}` : ''}`,
              }))}
            />
          </Field>
        )}

        <Field label={t('common.pieces')} hint={t('entry.piecesHint')} error={err}>
          <NumInput value={pieces} onChange={setPieces} placeholder="0" max={100000} />
        </Field>

        <Btn onClick={onSave} disabled={busy}>
          {busy ? t('common.loading') : t('entry.save')}
        </Btn>
      </div>

      <h2>{t('entry.todayList')} &middot; {fmtDate(date)}</h2>
      {dayEntries === null ? <Spinner /> : null}
      {dayEntries && dayEntries.length === 0 ? <Empty text={t('entry.noEntries')} /> : null}
      {dayEntries && dayEntries.length > 0 ? (
        <div className="card">
          {dayEntries.map((e) => (
            <div key={e.id} className="item">
              <DesignThumb design={designById[e.designId]} />
              <div className="grow">
                <strong>{stageLabel(t, e.stage)}</strong> &middot; {num(e.pieces)} {t('common.pcs')}
                <div className="small muted">
                  {t('lot.no')} {e.lotNo} &middot; {e.designCode}
                  {e.size ? ` \u00B7 ${e.size}` : ''}
                  {e.staffId ? ` \u00B7 ${staffById[e.staffId]?.name ?? ''}` : ''}
                </div>
              </div>
              <button className="btn danger ghost sm" onClick={() => onDelete(e)}>
                {t('common.delete')}
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {confirm.node}
      {toast.node}
    </Screen>
  );
}
