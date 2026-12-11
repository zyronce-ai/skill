import { useEffect, useRef, useState } from 'react';
import { Screen } from '../components/Shell';
import { clearPhotoCache, DesignThumb } from '../components/DesignThumb';
import { Badge, Btn, Chips, Empty, Field, Money, MoneyInput, Spinner, useToast } from '../components/ui';
import { useAppData } from '../data/AppData';
import { deleteDesignPhoto, designCodeTaken, getDesignPhoto, saveDesign, saveDesignPhoto } from '../data/work';
import { getDesignRates, setDesignRate } from '../data/money';
import { CATEGORIES, type Category, type Design, type RateDoc } from '../domain/types';
import { useT } from '../i18n';
import { catLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { compressPhoto, MAX_BYTES } from '../lib/image';
import { todayIST } from '../lib/tz';

export function DesignScreen() {
  const t = useT();
  const { designs, reload, loading } = useAppData();
  const toast = useToast();
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Design | null | 'new'>(null);
  const [rates, setRates] = useState<Record<string, RateDoc>>({});

  const loadRates = async () => {
    try {
      setRates(await getDesignRates());
    } catch {
      /* sirf admin */
    }
  };

  useEffect(() => {
    void loadRates();
  }, []);

  const list = designs.filter((d) => showInactive || d.active);

  return (
    <Screen title={t('design.title')} back>
      <div className="row between mb">
        <span className="muted small">{list.length}</span>
        <button className="btn sm ghost" onClick={() => setShowInactive((v) => !v)}>
          {showInactive ? t('common.active') : t('design.showInactive')}
        </button>
      </div>

      <Btn onClick={() => setEditing('new')}>{t('design.new')}</Btn>

      {loading ? <Spinner /> : null}
      {!loading && list.length === 0 ? <Empty text={t('design.noDesigns')} /> : null}

      {list.length > 0 ? (
        <div className="card mt">
          {list.map((d) => (
            <div key={d.id} className="item">
              <DesignThumb design={d} size="lg" />
              <div className="grow">
                <strong>{d.code}</strong>
                {!d.active ? <> <Badge kind="grey">{t('common.inactive')}</Badge></> : null}
                <div className="small muted">
                  {catLabel(t, d.category)}
                  {d.name ? ` \u00B7 ${d.name}` : ''}
                </div>
                <div className="small">
                  {t('design.silaiRate')}: <Money v={rates[d.id]?.current ?? 0} />
                </div>
              </div>
              <button className="btn sm ghost" onClick={() => setEditing(d)}>{t('common.edit')}</button>
            </div>
          ))}
        </div>
      ) : null}

      {editing ? (
        <DesignForm
          design={editing === 'new' ? null : editing}
          rate={editing === 'new' ? null : rates[editing.id] ?? null}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await Promise.all([reload(), loadRates()]);
            toast.ok(t('design.saved'));
          }}
        />
      ) : null}
      {toast.node}
    </Screen>
  );
}

export function DesignForm({
  design, rate, onClose, onSaved,
}: {
  design: Design | null;
  rate: RateDoc | null;
  onClose: () => void;
  /** Nayi/badli hui design ki id aur category wapas milti hai */
  onSaved: (id: string, category: Category) => Promise<void>;
}) {
  const t = useT();
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(design?.code ?? '');
  const [name, setName] = useState(design?.name ?? '');
  const [cat, setCat] = useState<Category>(design?.category ?? 'kurta');
  const [active, setActive] = useState(design?.active ?? true);
  const [silai, setSilai] = useState(rate?.current ? String(rate.current) : '');
  const [rateFrom, setRateFrom] = useState(todayIST());
  const [photo, setPhoto] = useState<{ b64: string; w: number; h: number; bytes: number } | null>(null);
  const [existingPhoto, setExistingPhoto] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (design?.hasPhoto) {
      getDesignPhoto(design.id).then((p) => setExistingPhoto(p?.b64 ?? null)).catch(() => undefined);
    }
  }, [design?.id, design?.hasPhoto]);

  const pick = async (file: File) => {
    setErr(null);
    setWorking(t('design.compressing'));
    try {
      const c = await compressPhoto(file);
      setPhoto(c);
      setRemovePhoto(false);
    } catch {
      setErr(t('design.photoTooBig'));
    } finally {
      setWorking(null);
    }
  };

  const submit = async () => {
    setErr(null);
    if (!code.trim()) return setErr(t('design.needCode'));
    setBusy(true);
    try {
      if (await designCodeTaken(code, design?.id)) {
        setErr(t('design.dupCode'));
        return;
      }
      const willHavePhoto = photo ? true : removePhoto ? false : Boolean(design?.hasPhoto);
      const id = await saveDesign(design?.id ?? null, {
        category: cat, code, name, active, hasPhoto: willHavePhoto,
      });

      if (photo) {
        await saveDesignPhoto(id, photo.b64, photo.w, photo.h);
        clearPhotoCache(id);
      } else if (removePhoto && design?.hasPhoto) {
        await deleteDesignPhoto(id);
        clearPhotoCache(id);
      }

      if (silai.trim() !== '') {
        const n = Number(silai);
        if (!Number.isFinite(n) || n < 0) {
          setErr(t('rate.needRate'));
          setBusy(false);
          return;
        }
        if (n !== (rate?.current ?? null)) await setDesignRate(id, n, rateFrom);
      }
      await onSaved(id, cat);
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const shownPhoto = photo?.b64 ?? (removePhoto ? null : existingPhoto);

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{design ? t('design.edit') : t('design.new')}</h3>

        <Field label={t('design.code')} hint={t('design.codeHint')}>
          <input value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        </Field>
        <Field label={t('design.fullName')} hint={t('common.optional')}>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>

        <h3>{t('design.category')}</h3>
        <Chips value={cat} onChange={setCat} options={CATEGORIES.map((c) => ({ v: c, label: catLabel(t, c) }))} />

        <h3 className="mt">{t('design.photo')}</h3>
        <div className="hint" style={{ marginBottom: 6 }}>{t('design.photoHelp')}</div>
        <div className="row">
          {shownPhoto ? (
            <img className="thumb lg" src={shownPhoto} alt={code} />
          ) : (
            <div className="thumb lg code" style={{ background: '#9aa3ad' }}>{code || '?'}</div>
          )}
          <div className="grow">
            {/* Camera wala input: `capture` se seedha camera khulta hai */}
            <input
              ref={camRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void pick(f);
                e.target.value = '';
              }}
            />
            {/* Gallery wala input: `capture` nahi, isliye gallery khulti hai */}
            <input
              ref={galRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void pick(f);
                e.target.value = '';
              }}
            />
            <div className="photobtns">
              <button className="btn sm ghost" onClick={() => camRef.current?.click()}>
                {'\u{1F4F7}'} {t('design.camera')}
              </button>
              <button className="btn sm ghost" onClick={() => galRef.current?.click()}>
                {'\u{1F5BC}'} {t('design.gallery')}
              </button>
            </div>
            {shownPhoto ? (
              <button
                className="btn sm danger ghost"
                style={{ marginTop: 6, width: '100%' }}
                onClick={() => {
                  setPhoto(null);
                  setRemovePhoto(true);
                }}
              >
                {t('design.removePhoto')}
              </button>
            ) : null}
            {working ? <div className="small muted">{working}</div> : null}
            {photo ? (
              <div className="small muted">
                {t('design.photoSize', { kb: Math.round(photo.bytes / 1024) })} / {Math.round(MAX_BYTES / 1024)} KB
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt">
          <Field label={t('design.silaiRate')}>
            <MoneyInput value={silai} onChange={setSilai} placeholder="0" />
          </Field>
          {silai !== (rate?.current ? String(rate.current) : '') ? (
            <Field label={t('rate.effectiveFrom')} hint={t('rate.effectiveHint')}>
              <input type="date" value={rateFrom} onChange={(e) => setRateFrom(e.target.value)} />
            </Field>
          ) : null}
          {rate?.history?.length ? (
            <div className="small muted">
              {t('rate.history')}: {rate.history.map((h) => `${h.rate} (${h.from})`).join(', ')}
            </div>
          ) : null}
        </div>

        <div className="chips mt">
          <button className="chip" aria-pressed={active} onClick={() => setActive(true)}>{t('common.active')}</button>
          <button className="chip" aria-pressed={!active} onClick={() => setActive(false)}>{t('common.inactive')}</button>
        </div>

        {err ? <div className="err mt">{err}</div> : null}
        <div className="acts">
          <Btn kind="grey" onClick={onClose}>{t('common.cancel')}</Btn>
          <Btn onClick={submit} disabled={busy || Boolean(working)}>{t('common.save')}</Btn>
        </div>
      </div>
    </div>
  );
}
