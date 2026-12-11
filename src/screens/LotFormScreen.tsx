import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Screen } from '../components/Shell';
import { Btn, Chips, Field, MoneyInput, NumInput, Spinner, useToast } from '../components/ui';
import { DesignThumb } from '../components/DesignThumb';
import { useAppData } from '../data/AppData';
import { DesignForm } from './DesignScreen';
import { useAuth } from '../auth/AuthProvider';
import { lotNoTaken, saveLot } from '../data/work';
import { CATEGORIES, SIZES, type Category, type Size, type SizeMap } from '../domain/types';
import { sizeTargetTotal } from '../domain/chain';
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
  /* Size-wise target: { S: '30', M: '50' ... } */
  const [sizeT, setSizeT] = useState<Record<string, string>>({});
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
    const st: Record<string, string> = {};
    for (const sz of SIZES) {
      const v = editing.sizeTargets?.[sz];
      if (v) st[sz] = String(v);
    }
    setSizeT(st);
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

  /** Size-wise target ko number mein badlo (sirf 0 se bade) */
  const sizeTargets = useMemo<SizeMap<number>>(() => {
    const out: SizeMap<number> = {};
    for (const sz of SIZES) {
      const n = Number(sizeT[sz] ?? '');
      if (Number.isFinite(n) && n > 0) out[sz] = Math.round(n);
    }
    return out;
  }, [sizeT]);

  const sizeSum = sizeTargetTotal(sizeTargets);
  /* Size bhar di to kul target wahi hai (do jagah number rakhne se galti hoti hai) */
  const effectiveTarget = sizeSum > 0 ? sizeSum : Number(target) || 0;

  const submit = async () => {
    setErr(null);
    if (!lotNo.trim()) return setErr(t('lot.needLotNo'));
    if (!designId) return setErr(t('lot.needDesign'));
    const tp = effectiveTarget;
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
        sizeTargets,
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
          <Field
            label={t('lot.targetPieces')}
            hint={sizeSum > 0 ? t('size.total') : undefined}
          >
            {sizeSum > 0 ? (
              <input className="num" value={sizeSum} readOnly />
            ) : (
              <NumInput value={target} onChange={setTarget} placeholder="0" max={100000} />
            )}
          </Field>

          {/* ---- Size ke hisab se target ---- */}
          <h3>{t('size.sizeWise')}</h3>
          <div className="hint" style={{ marginBottom: 6 }}>{t('size.hint')}</div>
          <div className="sizegrid">
            {SIZES.map((sz) => (
              <div className="sizecell" key={sz}>
                <label>{sz === 'Free' ? t('size.freeLong') : sz}</label>
                <input
                  inputMode="numeric"
                  value={sizeT[sz] ?? ''}
                  placeholder="0"
                  onChange={(e) =>
                    setSizeT((m) => ({
                      ...m,
                      [sz]: e.target.value.replace(/[^0-9]/g, '').slice(0, 6),
                    }))
                  }
                />
              </div>
            ))}
          </div>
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
