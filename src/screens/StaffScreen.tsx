import { useEffect, useState } from 'react';
import { Screen } from '../components/Shell';
import { Badge, Btn, Chips, Empty, Field, MoneyInput, Money, Spinner, useToast } from '../components/ui';
import { useAppData } from '../data/AppData';
import { getSalaries, setSalary } from '../data/money';
import { saveStaff } from '../data/work';
import { PIECE_ROLES, SALARIED_ROLES, type SalaryDoc, type Staff, type StaffRole } from '../domain/types';
import { useT } from '../i18n';
import { roleLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { fmtDate, todayIST } from '../lib/tz';

const ALL_ROLES: StaffRole[] = [...PIECE_ROLES, ...SALARIED_ROLES];

export function StaffScreen() {
  const t = useT();
  const { staff, reload, loading } = useAppData();
  const toast = useToast();
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Staff | null | 'new'>(null);
  const [salaries, setSalaries] = useState<Record<string, SalaryDoc>>({});

  const loadSalaries = async () => {
    try {
      setSalaries(await getSalaries());
    } catch {
      /* admin hi aata hai yahan */
    }
  };

  useEffect(() => {
    void loadSalaries();
  }, []);

  const list = staff.filter((s) => showInactive || s.active);

  return (
    <Screen title={t('staff.title')} back>
      <div className="row between mb">
        <span className="muted small">{t('staff.count', { n: list.length })}</span>
        <button className="btn sm ghost" onClick={() => setShowInactive((v) => !v)}>
          {showInactive ? t('common.active') : t('staff.showInactive')}
        </button>
      </div>

      <Btn onClick={() => setEditing('new')}>{t('staff.new')}</Btn>
      <div className="small muted mt mb">{t('staff.neverDeleted')}</div>

      {loading ? <Spinner /> : null}
      {!loading && list.length === 0 ? <Empty text={t('staff.noStaff')} /> : null}

      {list.length > 0 ? (
        <div className="card">
          {list.map((s) => (
            <div key={s.id} className="item">
              <div className="grow">
                <strong>{s.name}</strong>
                {!s.active ? <> <Badge kind="grey">{t('common.inactive')}</Badge></> : null}
                <div className="small muted">
                  {roleLabel(t, s.role)}
                  {s.phone ? ` \u00B7 ${s.phone}` : ''}
                  {SALARIED_ROLES.includes(s.role) && salaries[s.id]?.current ? (
                    <> &middot; <Money v={salaries[s.id].current} /></>
                  ) : null}
                </div>
              </div>
              <button className="btn sm ghost" onClick={() => setEditing(s)}>{t('common.edit')}</button>
            </div>
          ))}
        </div>
      ) : null}

      {editing ? (
        <StaffForm
          staff={editing === 'new' ? null : editing}
          salary={editing === 'new' ? null : salaries[editing.id]?.current ?? null}
          onClose={() => setEditing(null)}
          onSaved={async (msg) => {
            setEditing(null);
            await Promise.all([reload(), loadSalaries()]);
            toast.ok(msg);
          }}
        />
      ) : null}
      {toast.node}
    </Screen>
  );
}

function StaffForm({
  staff, salary, onClose, onSaved,
}: {
  staff: Staff | null;
  salary: number | null;
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
}) {
  const t = useT();
  const [name, setName] = useState(staff?.name ?? '');
  const [phone, setPhone] = useState(staff?.phone ?? '');
  const [role, setRole] = useState<StaffRole>(staff?.role ?? 'karigar');
  const [active, setActive] = useState(staff?.active ?? true);
  const [joined, setJoined] = useState(staff?.joinedDate ?? todayIST());
  const [sal, setSal] = useState(salary ? String(salary) : '');
  const [salFrom, setSalFrom] = useState(todayIST());
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const salaried = SALARIED_ROLES.includes(role);

  const submit = async () => {
    setErr(null);
    if (!name.trim()) return setErr(t('staff.needName'));
    setBusy(true);
    try {
      const id = await saveStaff(staff?.id ?? null, {
        name, phone, role, active, joinedDate: joined,
      });
      if (salaried && sal.trim() !== '') {
        const n = Number(sal);
        if (!Number.isFinite(n) || n < 0) {
          setErr(t('err.positiveNumber'));
          setBusy(false);
          return;
        }
        if (n !== salary) await setSalary(id, Math.round(n), salFrom);
      }
      await onSaved(t('staff.saved'));
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{staff ? t('staff.edit') : t('staff.new')}</h3>
        <Field label={t('common.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label={t('common.phone')} hint={t('common.optional')}>
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>

        <h3>{t('common.role')}</h3>
        <Chips value={role} onChange={setRole} options={ALL_ROLES.map((r) => ({ v: r, label: roleLabel(t, r) }))} />

        {salaried ? (
          <div className="mt">
            <Field label={t('staff.salary')} hint={t('staff.salaryHint')}>
              <MoneyInput value={sal} onChange={setSal} placeholder="0" />
            </Field>
            {sal !== (salary ? String(salary) : '') ? (
              <Field label={t('rate.effectiveFrom')} hint={t('rate.effectiveHint')}>
                <input type="date" value={salFrom} onChange={(e) => setSalFrom(e.target.value)} />
              </Field>
            ) : null}
          </div>
        ) : null}

        <Field label={t('staff.joinedDate')}>
          <input type="date" value={joined} max={todayIST()} onChange={(e) => setJoined(e.target.value)} />
        </Field>

        <div className="chips">
          <button className="chip" aria-pressed={active} onClick={() => setActive(true)}>{t('common.active')}</button>
          <button className="chip" aria-pressed={!active} onClick={() => setActive(false)}>{t('common.inactive')}</button>
        </div>
        <div className="hint">{t('staff.activeHint')}</div>

        {staff ? <div className="small muted mt">{t('staff.joinedDate')}: {fmtDate(staff.joinedDate)}</div> : null}
        {err ? <div className="err mt">{err}</div> : null}

        <div className="acts">
          <Btn kind="grey" onClick={onClose}>{t('common.cancel')}</Btn>
          <Btn onClick={submit} disabled={busy}>{t('common.save')}</Btn>
        </div>
      </div>
    </div>
  );
}
