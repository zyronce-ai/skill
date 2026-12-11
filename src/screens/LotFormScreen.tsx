import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Screen } from '../components/Shell';
import { Btn, Chips, Field, MoneyInput, NumInput, Spinner, useToast } from '../components/ui';
import { DesignThumb } from '../components/DesignThumb';
import { useAppData } from '../data/AppData';
import { DesignForm } from './DesignScreen';
import { useAuth } from '../auth/AuthProvider';
import { lotNoTaken, saveLot } from '../data/work';
import { CATEGORIES, type Category } from '../domain/types';
import { useT } from '../i18n';
import { catLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { isFuture, todayIST } from '../lib/tz';

export function LotFormScreen() {
  const t = useT();
  const nav = useNavigate();
  const { id } = useParams();
  const { designs, lots, reload, reloadLots, loading } = useAppData();
  const { isAdmin } = useAuth();
  const toast = useToast();

  const editing = lots.find((l) => l.id === id) ?? null;
  const hasEntries = editing
    ? Object.values(editing.c ?? {}).some((v) => (v ?? 0) > 0)
    : false;

  const [lotNo, setLotNo] = useState('');
  const [cat, setCat] = useState<Category>('kurta');
  const [designId, setDesignId] = useState('');
  const [embVendor, setEmbVendor] = useState('');
  const [fabric, setFabric] = useState('');
  const [target, setTarget] = useState('');
  const [received, setReceived] = useState(todayIST());
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* Lot banate-banate hi naya design jod sakein, bhara hua form na ude */
  const [addingDesign, setAddingDesign] = useState(false);

  useEffect(() => {
    if (!editing) return;
    setLotNo(editing.lotNo);
    setCat(editing.category);
    setDesignId(editing.designId);
    setEmbVendor(editing.embVendor ?? '');
    setFabric(String(editing.fabricMeters ?? ''));
    setTarget(String(editing.targetPieces ?? ''));
    setReceived(editing.receivedDate);
    setNotes(editing.notes ?? '');
  }, [editing]);

  const designOptions = useMemo(
    () => designs.filter((d) => d.category === cat && (d.active || d.id === designId)),
    [designs, cat, designId],
  );

  /** Kis category mein design hai hi nahi, ye pata hona chahiye */
  const usableDesigns = useMemo(() => designs.filter((d) => d.active), [designs]);

  /**
   * Naya lot kholte waqt wahi category chuno jisme design asli mein hain.
   * Warna "Kurta" default rehta tha aur Kurta mein design na hone par
   * neeche khali jagah dikhti thi -- aadmi atak jata tha.
   */
  useEffect(() => {
    if (editing || !usableDesigns.length) return;
    if (usableDesigns.some((d) => d.category === cat)) return;
    setCat(usableDesigns[0].category);
  }, [editing, usableDesigns, cat]);

  const selDesign = designs.find((d) => d.id === designId) ?? null;

  const submit = async () => {
    setErr(null);
    if (!lotNo.trim()) return setErr(t('lot.needLotNo'));
    if (!designId) return setErr(t('lot.needDesign'));
    const tp = Number(target);
    if (!Number.isInteger(tp) || tp <= 0) return setErr(t('err.positiveNumber'));
    if (isFuture(received)) return setErr(t('err.noFutureDate'));

    setBusy(true);
    try {
      if (await lotNoTaken(lotNo, editing?.id)) {
        setErr(t('lot.dupNo'));
        return;
      }
      const newId = await saveLot(editing?.id ?? null, {
        lotNo,
        designId,
        designCode: selDesign?.code ?? '',
        category: cat,
        embVendor,
        fabricMeters: Number(fabric) || 0,
        targetPieces: tp,
        receivedDate: received,
        notes,
        status: editing?.status ?? 'open',
      });
      await reloadLots();
      toast.ok(t('lot.saved'));
      nav(`/lot/${editing?.id ?? newId}`, { replace: true });
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };

  if (loading && id) return <Screen title={t('lot.edit')} back><Spinner /></Screen>;

  return (
    <Screen title={editing ? t('lot.edit') : t('lot.new')} back>
      <div className="card">
        <Field label={t('lot.no')}>
          <input value={lotNo} onChange={(e) => setLotNo(e.target.value)} />
        </Field>

        <h3>{t('design.category')}</h3>
        <Chips
          value={cat}
          onChange={(v) => {
            if (hasEntries) return;
            setCat(v);
            setDesignId('');
          }}
          options={CATEGORIES.map((c) => ({ v: c, label: catLabel(t, c) }))}
        />

        <h3>{t('lot.design')}</h3>
        {hasEntries ? <div className="banner">{t('lot.designLocked')}</div> : null}

        {/* Design chunne ki jagah KABHI khali nahi dikhni chahiye --
            saaf batao kya karna hai */}
        {usableDesigns.length === 0 ? (
          <div className="banner red">
            {t('lot.noDesignsAtAll')}
            <div className="mt">
              {isAdmin ? (
                <Btn kind="ghost" size="sm" onClick={() => setAddingDesign(true)}>
                  {t('lot.goMakeDesign')}
                </Btn>
              ) : (
                <span className="small">{t('lot.askOwnerDesign')}</span>
              )}
            </div>
          </div>
        ) : designOptions.length === 0 ? (
          <div className="banner">
            {t('lot.noDesignInCat', { cat: catLabel(t, cat) })}
            {isAdmin ? (
              <div className="mt">
                <Btn kind="ghost" size="sm" onClick={() => setAddingDesign(true)}>
                  {t('lot.goMakeDesign')}
                </Btn>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="scrollx">
          <div className="row" style={{ paddingBottom: 4 }}>
            {isAdmin && !hasEntries ? (
              <button
                type="button"
                className="chip"
                onClick={() => setAddingDesign(true)}
                style={{ flex: 'none' }}
              >
                + {t('design.new')}
              </button>
            ) : null}
            {designOptions.map((d) => (
              <button
                key={d.id}
                type="button"
                className="chip"
                aria-pressed={designId === d.id}
                disabled={hasEntries && d.id !== designId}
                onClick={() => setDesignId(d.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <DesignThumb design={d} />
                <span>{d.code}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt">
          <Field label={t('lot.embVendor')} hint={t('common.optional')}>
            <input value={embVendor} onChange={(e) => setEmbVendor(e.target.value)} />
          </Field>
          <Field label={t('lot.fabricMeters')}>
            <MoneyInput value={fabric} onChange={setFabric} placeholder="0" />
          </Field>
          <Field label={t('lot.targetPieces')}>
            <NumInput value={target} onChange={setTarget} placeholder="0" max={100000} />
          </Field>
          <Field label={t('lot.receivedDate')}>
            <input type="date" value={received} max={todayIST()} onChange={(e) => setReceived(e.target.value)} />
          </Field>
          <Field label={t('lot.notes')} hint={t('common.optional')} error={err}>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>

        <Btn onClick={submit} disabled={busy}>{busy ? t('common.loading') : t('common.save')}</Btn>
      </div>
      {addingDesign ? (
        <DesignForm
          design={null}
          rate={null}
          onClose={() => setAddingDesign(false)}
          onSaved={async (newId, newCat) => {
            setAddingDesign(false);
            await reload();
            // nayi design turant chun lo, aur uski category par aa jao
            setCat(newCat);
            setDesignId(newId);
            toast.ok(t('design.saved'));
          }}
        />
      ) : null}
      {toast.node}
    </Screen>
  );
}
