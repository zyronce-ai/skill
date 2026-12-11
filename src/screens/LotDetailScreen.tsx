import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Screen } from '../components/Shell';
import { ChainRows } from '../components/Chain';
import { DesignThumb } from '../components/DesignThumb';
import { Badge, Btn, Empty, Field, NumInput, Spinner, useConfirm, useToast } from '../components/ui';
import { useAppData } from '../data/AppData';
import { useAuth } from '../auth/AuthProvider';
import { addEmb, deleteEmb, deleteEntry, embByLot, entriesByLot, listLocks, setLotStatus } from '../data/work';
import { embPending, hasSizes, sizeMatrix, untaggedPieces } from '../domain/chain';
import { STAGES, type EmbIssue, type Lot, type Stage, type WorkEntry } from '../domain/types';
import { useT } from '../i18n';
import { catLabel, stageLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { fmtDate, isFuture, todayIST, ymOf } from '../lib/tz';
import { num } from '../lib/money';

export function LotDetailScreen() {
  const t = useT();
  const nav = useNavigate();
  const { id = '' } = useParams();
  const { appUser } = useAuth();
  const { lots, designById, staffById, reloadLots, loading } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();

  const lot = lots.find((l) => l.id === id) ?? null;
  const design = lot ? designById[lot.designId] : null;

  const [entries, setEntries] = useState<WorkEntry[] | null>(null);
  const [emb, setEmb] = useState<EmbIssue[] | null>(null);
  const [openStage, setOpenStage] = useState<Stage | null>(null);
  const [lockedStaff, setLockedStaff] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [e, em] = await Promise.all([entriesByLot(id), embByLot(id)]);
      setEntries(e);
      setEmb(em);
      const months = [...new Set(e.map((x) => x.ym))];
      const locks = await Promise.all(months.map((m) => listLocks(m)));
      setLockedStaff(new Set(locks.flat()));
    } catch {
      setEntries([]);
      setEmb([]);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const byStage = useMemo(() => {
    const out: Record<string, WorkEntry[]> = {};
    for (const e of entries ?? []) (out[e.stage] ??= []).push(e);
    return out;
  }, [entries]);

  if (loading) return <Screen title={t('lot.title')} back><Spinner /></Screen>;
  if (!lot) return <Screen title={t('lot.title')} back><Empty text={t('lot.notFound')} /></Screen>;

  const pending = embPending(lot.emb);

  const onDeleteEntry = (e: WorkEntry) => {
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
          await Promise.all([load(), reloadLots()]);
        } catch (e2) {
          toast.err(t(errKey(e2)));
        }
      },
    });
  };

  return (
    <Screen title={`${t('lot.no')} ${lot.lotNo}`} sub={lot.designCode} back>
      <div className="card">
        <div className="row">
          <DesignThumb design={design} size="lg" />
          <div className="grow">
            <strong style={{ fontSize: '1.1rem' }}>{lot.designCode}</strong>
            <div className="small muted">{design?.name || ''}</div>
            <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
              <Badge kind="grey">{catLabel(t, lot.category)}</Badge>
              {lot.status === 'closed' ? <Badge kind="grey">{t('maal.closed')}</Badge> : null}
              {pending > 0 ? <Badge kind="amber">{t('maal.embPending', { n: pending })}</Badge> : null}
            </div>
          </div>
        </div>

        <div className="sep" />
        <table className="tbl">
          <tbody>
            <tr><td>{t('maal.target')}</td><td className="n">{num(lot.targetPieces)}</td></tr>
            <tr><td>{t('lot.fabricMeters')}</td><td className="n">{num(lot.fabricMeters)}</td></tr>
            <tr><td>{t('lot.embVendor')}</td><td className="n">{lot.embVendor || '-'}</td></tr>
            <tr><td>{t('lot.receivedDate')}</td><td className="n">{fmtDate(lot.receivedDate)}</td></tr>
            {lot.notes ? <tr><td>{t('lot.notes')}</td><td className="n">{lot.notes}</td></tr> : null}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="small muted mb">{t('lot.tapStage')}</div>
        <ChainRows
          counters={lot.c}
          target={lot.targetPieces}
          onStage={(s) => setOpenStage(openStage === s ? null : s)}
        />
        {openStage ? (
          <StageDetail
            stage={openStage}
            entries={byStage[openStage] ?? []}
            staffName={(sid) => staffById[sid]?.name ?? '-'}
          />
        ) : null}
      </div>

      {hasSizes(lot) ? <SizeTable lot={lot} /> : null}

      <div className="row" style={{ gap: 8 }}>
        <Btn onClick={() => nav(`/entry?lot=${lot.id}`)}>{t('lot.doEntry')}</Btn>
        <Btn kind="ghost" onClick={() => nav(`/lot-form/${lot.id}`)}>{t('common.edit')}</Btn>
      </div>
      <div className="mt">
        <Btn
          kind="grey"
          onClick={() =>
            confirm.ask({
              text: lot.status === 'open' ? t('lot.confirmClose') : t('lot.confirmReopen'),
              onOk: async () => {
                await setLotStatus(lot.id, lot.status === 'open' ? 'closed' : 'open');
                await reloadLots();
                toast.ok(t('common.saved'));
              },
            })
          }
        >
          {lot.status === 'open' ? t('lot.closeLot') : t('lot.reopenLot')}
        </Btn>
      </div>

      <EmbSection
        lotId={lot.id}
        sent={lot.emb?.sent ?? 0}
        returned={lot.emb?.returned ?? 0}
        list={emb}
        uid={appUser!.uid}
        onDone={async () => {
          await Promise.all([load(), reloadLots()]);
        }}
      />

      <h2>{t('lot.allEntries')}</h2>
      {entries === null ? <Spinner /> : null}
      {entries && entries.length === 0 ? <Empty text={t('entry.noEntries')} /> : null}
      {entries && entries.length > 0 ? (
        <div className="card">
          {entries.map((e) => (
            <div key={e.id} className="item">
              <div className="grow">
                <strong>{stageLabel(t, e.stage)}</strong> &middot; {num(e.pieces)} {t('common.pcs')}
                <div className="small muted">
                  {fmtDate(e.date)}
                  {e.size ? ` \u00B7 ${e.size}` : ''}
                  {e.staffId ? ` \u00B7 ${staffById[e.staffId]?.name ?? ''}` : ''}
                </div>
              </div>
              <button className="btn danger ghost sm" onClick={() => onDeleteEntry(e)}>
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

/**
 * Size-wise table: kaun si size kitni kati, kitni sili, kitni press hui.
 * Yahi wo cheez hai jo register mein dekhna padta tha.
 */
function SizeTable({ lot }: { lot: Lot }) {
  const t = useT();
  const rows = sizeMatrix(lot);

  return (
    <>
      <h2>{t('size.wise')}</h2>
      <div className="card scrollx">
        <table className="tbl">
          <thead>
            <tr>
              <th>{t('size.title')}</th>
              <th className="n">{t('size.target')}</th>
              {STAGES.map((st) => (
                <th className="n" key={st}>{stageLabel(t, st)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ size, target, rows: r }) => (
              <tr key={size}>
                <td><strong>{size === 'Free' ? t('size.freeLong') : size}</strong></td>
                <td className="n">{num(target)}</td>
                {r.map((row) => (
                  <td
                    className="n"
                    key={row.stage}
                    style={{
                      color: row.pending === 0 && row.base > 0 ? 'var(--green)' : undefined,
                      fontWeight: row.pending === 0 && row.base > 0 ? 700 : undefined,
                    }}
                  >
                    {num(row.done)}
                    {row.pending > 0 ? (
                      <div className="small muted">{t('maal.pending', { n: num(row.pending) })}</div>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
            {STAGES.some((st) => untaggedPieces(lot, st) > 0) ? (
              <tr>
                <td className="muted">{t('size.untagged')}</td>
                <td className="n">-</td>
                {STAGES.map((st) => (
                  <td className="n muted" key={st}>{num(untaggedPieces(lot, st))}</td>
                ))}
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Ek stage ka detail: kisne kitne (zyada se kam) + tareekh wali list */
function StageDetail({
  stage, entries, staffName,
}: {
  stage: Stage;
  entries: WorkEntry[];
  staffName: (id: string) => string;
}) {
  const t = useT();

  /* Kisne kitne piece, aur kaun si size -- dono chahiye */
  const perPerson = useMemo(() => {
    const m = new Map<string, { pieces: number; sizes: Map<string, number> }>();
    for (const e of entries) {
      const key = e.staffId ?? '-';
      const cur = m.get(key) ?? { pieces: 0, sizes: new Map<string, number>() };
      cur.pieces += e.pieces;
      if (e.size) cur.sizes.set(e.size, (cur.sizes.get(e.size) ?? 0) + e.pieces);
      m.set(key, cur);
    }
    return [...m.entries()].sort((a, b) => b[1].pieces - a[1].pieces);
  }, [entries]);

  const dateWise = useMemo(
    () => [...entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [entries],
  );

  return (
    <div className="mt" style={{ background: '#f8fafb', borderRadius: 10, padding: 10 }}>
      <strong>{stageLabel(t, stage)} &middot; {t('lot.whoDidWhat')}</strong>
      {perPerson.length === 0 ? (
        <div className="muted small mt">{t('entry.noEntries')}</div>
      ) : (
        <table className="tbl">
          <tbody>
            {perPerson.map(([sid, v]) => (
              <tr key={sid}>
                <td>
                  {sid === '-' ? t('entry.nobody') : staffName(sid)}
                  {v.sizes.size ? (
                    <div className="small muted">
                      {[...v.sizes.entries()].map(([sz, n]) => `${sz} ${num(n)}`).join(', ')}
                    </div>
                  ) : null}
                </td>
                <td className="n">{num(v.pieces)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {dateWise.length ? (
        <>
          <strong className="small">{t('lot.dateWise')}</strong>
          <table className="tbl">
            <tbody>
              {dateWise.map((e) => (
                <tr key={e.id}>
                  <td className="nowrap">{fmtDate(e.date)}</td>
                  <td>
                    {e.staffId ? staffName(e.staffId) : t('entry.nobody')}
                    {e.size ? <span className="small muted"> &middot; {e.size}</span> : null}
                  </td>
                  <td className="n">{num(e.pieces)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </div>
  );
}

/** Kadhai (embroidery) ki problem: wapas bheje / theek ho ke aaye */
function EmbSection({
  lotId, sent, returned, list, uid, onDone,
}: {
  lotId: string;
  sent: number;
  returned: number;
  list: EmbIssue[] | null;
  uid: string;
  onDone: () => Promise<void>;
}) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const [kind, setKind] = useState<'sent' | 'returned'>('sent');
  const [date, setDate] = useState(todayIST());
  const [pieces, setPieces] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setErr(null);
    const n = Number(pieces);
    if (!Number.isInteger(n) || n <= 0) return setErr(t('err.positiveNumber'));
    if (isFuture(date)) return setErr(t('err.noFutureDate'));

    const commit = async () => {
      try {
        await addEmb({ lotId, kind, date, pieces: n, note: note.trim(), createdBy: uid });
        setPieces('');
        setNote('');
        toast.ok(t('common.saved'));
        await onDone();
      } catch (e) {
        toast.err(t(errKey(e)));
      }
    };

    // Bheje se zyada wapas aa rahe hain -> warning (checklist 14)
    if (kind === 'returned' && returned + n > sent) {
      confirm.ask({
        text: t('emb.moreThanSent', { sent: num(sent), returned: num(returned), add: num(n) }),
        okText: t('common.save'),
        onOk: commit,
      });
      return;
    }
    await commit();
  };

  return (
    <>
      <h2>{t('emb.title')}</h2>
      <div className="card">
        <div className="row between">
          <span>{t('emb.sent')}</span><strong>{num(sent)}</strong>
        </div>
        <div className="row between">
          <span>{t('emb.returned')}</span><strong>{num(returned)}</strong>
        </div>
        <div className="row between">
          <strong>{t('emb.pending')}</strong>
          <strong className={embPending({ sent, returned }) > 0 ? 'money neg' : 'money'}>
            {num(embPending({ sent, returned }))}
          </strong>
        </div>

        <div className="sep" />
        <div className="chips">
          <button className="chip" aria-pressed={kind === 'sent'} onClick={() => setKind('sent')}>
            {t('emb.addSent')}
          </button>
          <button className="chip" aria-pressed={kind === 'returned'} onClick={() => setKind('returned')}>
            {t('emb.addReturned')}
          </button>
        </div>
        <div className="mt">
          <Field label={t('common.date')}>
            <input type="date" value={date} max={todayIST()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={t('common.pieces')}>
            <NumInput value={pieces} onChange={setPieces} placeholder="0" max={100000} />
          </Field>
          {kind === 'sent' ? (
            <Field label={t('common.note')} hint={t('common.optional')}>
              <input value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          ) : null}
          {err ? <div className="err" style={{ marginBottom: 8 }}>{err}</div> : null}
          <Btn onClick={save}>{t('common.add')}</Btn>
        </div>

        {list && list.length > 0 ? (
          <>
            <div className="sep" />
            {list.map((x) => (
              <div key={x.id} className="item">
                <div className="grow">
                  <strong>{x.kind === 'sent' ? t('emb.sent') : t('emb.returned')}</strong> &middot;{' '}
                  {num(x.pieces)}
                  <div className="small muted">
                    {fmtDate(x.date)}{x.note ? ` \u00B7 ${x.note}` : ''}
                  </div>
                </div>
                <button
                  className="btn danger ghost sm"
                  onClick={() =>
                    confirm.ask({
                      text: t('emb.confirmDelete'),
                      danger: true,
                      okText: t('common.delete'),
                      onOk: async () => {
                        try {
                          await deleteEmb(x);
                          toast.ok(t('common.deleted'));
                          await onDone();
                        } catch (e) {
                          toast.err(t(errKey(e)));
                        }
                      },
                    })
                  }
                >
                  {t('common.delete')}
                </button>
              </div>
            ))}
          </>
        ) : null}
      </div>
      {confirm.node}
      {toast.node}
    </>
  );
}
