import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Screen } from '../components/Shell';
import { ChainRows } from '../components/Chain';
import { DesignThumb } from '../components/DesignThumb';
import { Badge, Btn, Chips, Empty, Spinner } from '../components/ui';
import { useAppData } from '../data/AppData';
import { useAuth } from '../auth/AuthProvider';
import { getBackupMeta } from '../data/money';
import {
  bottleneck, combineCounters, embPending, hasSizes, isLotComplete,
  lotSizes, sizeStageRows, stageRows,
} from '../domain/chain';
import { CATEGORIES, type Category, type Lot } from '../domain/types';
import { useT } from '../i18n';
import { catLabel, stageLabel } from '../i18n/labels';
import { daysBetween, todayIST } from '../lib/tz';
import { num } from '../lib/money';

type StatusFilter = 'open' | 'closed' | 'all';

export function MaalScreen() {
  const t = useT();
  const nav = useNavigate();
  const { lots, designs, designById, loading, reloadLots } = useAppData();
  const { isAdmin } = useAuth();

  const [cat, setCat] = useState<Category | 'all'>('all');
  const [designId, setDesignId] = useState<string | 'all'>('all');
  const [status, setStatus] = useState<StatusFilter>('open');
  const [search, setSearch] = useState('');
  const [backupDays, setBackupDays] = useState<number | null | undefined>(undefined);

  // Backup reminder (sirf admin). Ek chhota doc read.
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    getBackupMeta()
      .then((m) => {
        if (!alive) return;
        if (!m?.lastBackupAt) setBackupDays(null);
        else {
          const d = new Date(m.lastBackupAt);
          setBackupDays(daysBetween(todayIST(d), todayIST()));
        }
      })
      .catch(() => setBackupDays(undefined));
    return () => {
      alive = false;
    };
  }, [isAdmin]);

  const designOptions = useMemo(
    () => designs.filter((d) => (cat === 'all' ? true : d.category === cat)),
    [designs, cat],
  );

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return lots.filter((l) => {
      if (cat !== 'all' && l.category !== cat) return false;
      if (designId !== 'all' && l.designId !== designId) return false;
      if (status !== 'all' && l.status !== status) return false;
      if (!s) return true;
      const d = designById[l.designId];
      return (
        l.lotNo.toLowerCase().includes(s) ||
        (l.designCode ?? '').toLowerCase().includes(s) ||
        (d?.name ?? '').toLowerCase().includes(s)
      );
    });
  }, [lots, cat, designId, status, search, designById]);

  // Ek design chuna aur uske kai lot hain -> upar combined total
  const combined = useMemo(() => {
    if (designId === 'all' || filtered.length < 2) return null;
    return combineCounters(filtered);
  }, [designId, filtered]);

  return (
    <Screen title={t('maal.title')}>
      {isAdmin && backupDays !== undefined ? (
        backupDays === null ? (
          <div className="banner">
            {t('maal.backupNever')}{' '}
            <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={() => nav('/backup')}>
              {t('maal.takeBackup')}
            </button>
          </div>
        ) : backupDays > 7 ? (
          <div className="banner">
            {t('maal.backupWarn', { n: backupDays })}{' '}
            <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={() => nav('/backup')}>
              {t('maal.takeBackup')}
            </button>
          </div>
        ) : null
      ) : null}

      <div className="card">
        <div className="field" style={{ marginBottom: 8 }}>
          <input
            type="search"
            placeholder={t('maal.searchHint')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <h3>{t('maal.category')}</h3>
        <Chips
          value={cat}
          onChange={(v) => {
            setCat(v);
            setDesignId('all');
          }}
          options={[
            { v: 'all' as const, label: t('common.all') },
            ...CATEGORIES.map((c) => ({ v: c, label: catLabel(t, c) })),
          ]}
        />

        <h3>{t('maal.design')}</h3>
        <div className="scrollx">
          <div className="row" style={{ paddingBottom: 4 }}>
            <button
              type="button"
              className="chip"
              aria-pressed={designId === 'all'}
              onClick={() => setDesignId('all')}
            >
              {t('common.all')}
            </button>
            {designOptions.map((d) => (
              <button
                key={d.id}
                type="button"
                className="chip"
                aria-pressed={designId === d.id}
                onClick={() => setDesignId(d.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <DesignThumb design={d} />
                <span>{d.code}</span>
              </button>
            ))}
          </div>
        </div>

        <h3>{t('maal.lotStatus')}</h3>
        <Chips
          value={status}
          onChange={setStatus}
          options={[
            { v: 'open' as const, label: t('maal.open') },
            { v: 'closed' as const, label: t('maal.closed') },
            { v: 'all' as const, label: t('common.all') },
          ]}
        />
      </div>

      {combined ? (
        <div className="card" style={{ background: '#e6f4f2' }}>
          <div className="row between">
            <strong>{t('maal.designTotal', { n: filtered.length })}</strong>
            <Badge>{designById[designId]?.code ?? ''}</Badge>
          </div>
          <ChainRows counters={combined.counters} target={combined.target} />
        </div>
      ) : null}

      {loading ? <Spinner /> : null}

      {!loading && filtered.length === 0 ? <Empty text={t('maal.noLots')} /> : null}

      {filtered.map((lot) => (
        <LotCard key={lot.id} lot={lot} onOpen={() => nav(`/lot/${lot.id}`)} />
      ))}

      {!loading ? (
        <Btn kind="grey" onClick={() => void reloadLots()}>{t('common.refresh')}</Btn>
      ) : null}
    </Screen>
  );
}

export function LotCard({ lot, onOpen }: { lot: Lot; onOpen: () => void }) {
  const t = useT();
  const { designById } = useAppData();
  const design = designById[lot.designId];
  const rows = stageRows(lot.c, lot.targetPieces);
  const stuck = bottleneck(rows);
  const complete = isLotComplete(rows);
  const emb = embPending(lot.emb);

  /* Jo stage atka hai, usme KAUN SI SIZE baaki hai -- ek nazar mein */
  const sizePending = useMemo(() => {
    if (!stuck || !hasSizes(lot)) return null;
    const parts = lotSizes(lot)
      .map((sz) => {
        const row = sizeStageRows(lot, sz).find((r) => r.stage === stuck)!;
        return row.pending > 0 ? `${sz === 'Free' ? 'Free' : sz} ${num(row.pending)}` : null;
      })
      .filter(Boolean);
    return parts.length ? parts.join(' \u00B7 ') : null;
  }, [lot, stuck]);

  return (
    <div
      className={`card ${complete ? 'flag-green' : 'flag-red'}`}
      onClick={onOpen}
      role="button"
    >
      <div className="row">
        <DesignThumb design={design} size="lg" />
        <div className="grow">
          <div className="row between">
            <strong style={{ fontSize: '1.05rem' }}>
              {lot.designCode} &nbsp;&middot;&nbsp; {t('lot.no')} {lot.lotNo}
            </strong>
          </div>
          <div className="small muted">
            {catLabel(t, lot.category)} &middot; {t('maal.target')} {num(lot.targetPieces)} &middot;{' '}
            {t('maal.fabric')} {num(lot.fabricMeters)}{t('maal.meters')}
          </div>
          <div className="row wrap" style={{ marginTop: 5, gap: 6 }}>
            {complete ? <Badge kind="green">{t('maal.complete')}</Badge> : null}
            {stuck ? <Badge kind="red">{t('maal.stuckHere', { stage: stageLabel(t, stuck) })}</Badge> : null}
            {emb > 0 ? <Badge kind="amber">{t('maal.embPending', { n: emb })}</Badge> : null}
            {lot.status === 'closed' ? <Badge kind="grey">{t('maal.closed')}</Badge> : null}
          </div>
        </div>
      </div>
      <ChainRows counters={lot.c} target={lot.targetPieces} />

      {sizePending ? (
        <div className="small muted" style={{ marginTop: 6 }}>
          {stageLabel(t, stuck!)} {t('size.left')}: {sizePending}
        </div>
      ) : null}
    </div>
  );
}
