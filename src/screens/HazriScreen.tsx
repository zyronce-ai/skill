import { useCallback, useEffect, useMemo, useState } from 'react';
import { Screen } from '../components/Shell';
import { Badge, Btn, Chips, Empty, Field, Spinner, useConfirm, useToast } from '../components/ui';
import { Picker } from '../components/Picker';
import { useAppData } from '../data/AppData';
import { useAuth } from '../auth/AuthProvider';
import { attendanceByMonth, deleteLeave, listLocks, setLeave } from '../data/work';
import { leaveDaysOf } from '../domain/salary';
import { SALARIED_ROLES, type Attendance } from '../domain/types';
import { useT } from '../i18n';
import { roleLabel } from '../i18n/labels';
import { errKey } from '../lib/errors';
import { currentYM, fmtDate, isFuture, todayIST, ymOf } from '../lib/tz';

export function HazriScreen() {
  const t = useT();
  const { appUser } = useAuth();
  const { staff, staffById } = useAppData();
  const toast = useToast();
  const confirm = useConfirm();

  const [date, setDate] = useState(todayIST());
  const [staffId, setStaffId] = useState('');
  const [kind, setKind] = useState<'full' | 'half'>('full');
  const [ym, setYm] = useState(currentYM());
  const [list, setList] = useState<Attendance[] | null>(null);
  const [locked, setLocked] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);

  const salariedStaff = useMemo(
    () => staff.filter((s) => s.active && SALARIED_ROLES.includes(s.role)),
    [staff],
  );

  const load = useCallback(async () => {
    try {
      const [a, locks] = await Promise.all([attendanceByMonth(ym), listLocks(ym)]);
      setList(a);
      setLocked(new Set(locks));
    } catch {
      setList([]);
    }
  }, [ym]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setErr(null);
    if (!staffId) return setErr(t('advance.needStaff'));
    if (isFuture(date)) return setErr(t('err.noFutureDate'));
    if (locked.has(staffId) && ymOf(date) === ym) {
      return setErr(t('hazri.monthPaid', { name: staffById[staffId]?.name ?? '' }));
    }
    try {
      const updated = await setLeave(staffId, date, kind, appUser!.uid);
      toast.ok(updated ? t('hazri.alreadyThere') : t('hazri.saved'));
      if (ymOf(date) !== ym) setYm(ymOf(date));
      else await load();
    } catch (e) {
      setErr(t(errKey(e)));
    }
  };

  const perPerson = useMemo(() => {
    const m = new Map<string, Attendance[]>();
    for (const a of list ?? []) {
      const arr = m.get(a.staffId) ?? [];
      arr.push(a);
      m.set(a.staffId, arr);
    }
    return [...m.entries()].sort((a, b) =>
      (staffById[a[0]]?.name ?? '').localeCompare(staffById[b[0]]?.name ?? ''),
    );
  }, [list, staffById]);

  return (
    <Screen title={t('hazri.title')} back>
      <div className="banner info">{t('hazri.onlySalaried')}</div>

      {salariedStaff.length === 0 ? (
        <Empty text={t('hazri.noStaff')} />
      ) : (
        <div className="card">
          <Field label={t('common.date')}>
            <input type="date" value={date} max={todayIST()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={t('common.person')}>
            <Picker
              value={staffId}
              onChange={setStaffId}
              placeholder={t('entry.selectStaff')}
              title={t('common.person')}
              options={salariedStaff.map((s) => ({
                v: s.id, label: s.name, sub: roleLabel(t, s.role),
              }))}
            />
          </Field>
          <Chips
            value={kind}
            onChange={setKind}
            options={[
              { v: 'full' as const, label: t('hazri.full') },
              { v: 'half' as const, label: t('hazri.half') },
            ]}
          />
          {err ? <div className="err mt">{err}</div> : null}
          <div className="mt">
            <Btn onClick={save}>{t('hazri.markLeave')}</Btn>
          </div>
        </div>
      )}

      <h2>{t('hazri.monthList')}</h2>
      <div className="card">
        <Field label={t('common.month')}>
          <input type="month" value={ym} onChange={(e) => setYm(e.target.value || currentYM())} />
        </Field>
      </div>

      {list === null ? <Spinner /> : null}
      {list && list.length === 0 ? <Empty text={t('hazri.noLeave')} /> : null}

      {perPerson.map(([sid, items]) => (
        <div className="card" key={sid}>
          <div className="row between">
            <strong>{staffById[sid]?.name ?? sid}</strong>
            <span>
              {locked.has(sid) ? <Badge kind="green">{t('hisab.paid')}</Badge> : null}{' '}
              <Badge kind="amber">
                {t('hazri.totalLeave')}: {leaveDaysOf(items)} {t('common.days')}
              </Badge>
            </span>
          </div>
          {items
            .slice()
            .sort((a, b) => (a.date < b.date ? 1 : -1))
            .map((a) => (
              <div key={a.id} className="item">
                <div className="grow">
                  {fmtDate(a.date)} &middot;{' '}
                  {a.kind === 'half' ? t('hazri.half') : t('hazri.full')}
                </div>
                <button
                  className="btn danger ghost sm"
                  onClick={() => {
                    if (locked.has(a.staffId)) {
                      toast.err(t('hazri.monthPaid', { name: staffById[a.staffId]?.name ?? '' }));
                      return;
                    }
                    confirm.ask({
                      text: t('hazri.confirmDelete'),
                      danger: true,
                      okText: t('common.delete'),
                      onOk: async () => {
                        try {
                          await deleteLeave(a.id);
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
      ))}

      {confirm.node}
      {toast.node}
    </Screen>
  );
}
