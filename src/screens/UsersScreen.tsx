import { useCallback, useEffect, useState } from 'react';
import { Screen } from '../components/Shell';
import { Badge, Btn, Empty, Field, Spinner, useConfirm, useToast } from '../components/ui';
import { useAuth } from '../auth/AuthProvider';
import {
  createSupervisor, listUsers, normUsername, resetSupervisorPassword,
  setLoginDisabled, usernameValid,
} from '../data/users';
import type { AppUser } from '../domain/types';
import { useT } from '../i18n';
import { errKey } from '../lib/errors';

export function UsersScreen() {
  const t = useT();
  const { appUser } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [users, setUsers] = useState<AppUser[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [newPwdFor, setNewPwdFor] = useState<AppUser | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await listUsers());
    } catch {
      setUsers([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const supervisors = (users ?? []).filter((u) => u.role === 'supervisor' && !u.disabled);
  const oldOnes = (users ?? []).filter((u) => u.role === 'supervisor' && u.disabled);

  return (
    <Screen title={t('users.title')} back>
      <div className="banner info">{t('users.onlyOneSup')}</div>

      <Btn onClick={() => setAdding(true)}>{t('users.new')}</Btn>

      {users === null ? <Spinner /> : null}
      {users && supervisors.length === 0 ? <Empty text={t('users.noUsers')} /> : null}

      {supervisors.map((u) => (
        <div className="card" key={u.uid}>
          <div className="row between">
            <div>
              <strong>{u.name}</strong>
              <div className="small muted">{u.username}</div>
            </div>
            <Badge kind="green">{t('role.supervisor')}</Badge>
          </div>
          <div className="row mt" style={{ gap: 8 }}>
            <Btn kind="ghost" size="sm" onClick={() => setNewPwdFor(u)}>
              {t('users.resetPassword')}
            </Btn>
            <Btn
              kind="danger-ghost"
              size="sm"
              onClick={() => {
                if (u.uid === appUser?.uid) {
                  toast.err(t('users.youCannotDisableSelf'));
                  return;
                }
                confirm.ask({
                  text: t('users.confirmDisable', { name: u.name }),
                  danger: true,
                  okText: t('users.disable'),
                  onOk: async () => {
                    try {
                      await setLoginDisabled(u.uid, true);
                      toast.ok(t('common.saved'));
                      await load();
                    } catch (e) {
                      toast.err(t(errKey(e)));
                    }
                  },
                });
              }}
            >
              {t('users.disable')}
            </Btn>
          </div>
        </div>
      ))}

      {oldOnes.length ? (
        <>
          <h2>{t('users.disabled')}</h2>
          <div className="card">
            {oldOnes.map((u) => (
              <div className="item" key={u.uid}>
                <div className="grow">
                  <strong>{u.name}</strong>
                  <div className="small muted">{u.username}</div>
                </div>
                <Btn
                  kind="ghost"
                  size="sm"
                  onClick={() =>
                    confirm.ask({
                      text: t('users.confirmEnable', { name: u.name }),
                      okText: t('users.enable'),
                      onOk: async () => {
                        try {
                          await setLoginDisabled(u.uid, false);
                          toast.ok(t('common.saved'));
                          await load();
                        } catch (e) {
                          toast.err(t(errKey(e)));
                        }
                      },
                    })
                  }
                >
                  {t('users.enable')}
                </Btn>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {adding ? (
        <CreateDialog
          onClose={() => setAdding(false)}
          onDone={async (msg) => {
            setAdding(false);
            await load();
            toast.ok(msg);
          }}
        />
      ) : null}

      {newPwdFor ? (
        <ResetDialog
          user={newPwdFor}
          onClose={() => setNewPwdFor(null)}
          onDone={async (msg) => {
            setNewPwdFor(null);
            await load();
            toast.ok(msg);
          }}
        />
      ) : null}

      {confirm.node}
      {toast.node}
    </Screen>
  );
}

function CreateDialog({
  onClose, onDone,
}: { onClose: () => void; onDone: (msg: string) => Promise<void> }) {
  const t = useT();
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [pwd, setPwd] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(null);
    if (!usernameValid(username)) return setErr(t('users.usernameHint'));
    if (!name.trim()) return setErr(t('staff.needName'));
    if (pwd.length < 6) return setErr(t('users.weakPassword'));
    setBusy(true);
    try {
      await createSupervisor(username, name, pwd);
      await onDone(t('users.created'));
    } catch (e) {
      const code = String((e as { code?: string })?.code ?? '');
      if (code.includes('duplicate-username') || code.includes('email-already-in-use')) {
        setErr(t('users.dupUsername'));
      } else if (code.includes('weak-password')) {
        setErr(t('users.weakPassword'));
      } else {
        setErr(t(errKey(e)));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{t('users.new')}</h3>
        <Field label={t('users.username')} hint={t('users.usernameHint')}>
          <input
            value={username}
            autoCapitalize="none"
            onChange={(e) => setUsername(normUsername(e.target.value))}
            autoFocus
          />
        </Field>
        <Field label={t('common.name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t('users.password')} hint={t('users.passwordHint')} error={err}>
          <input type="text" value={pwd} onChange={(e) => setPwd(e.target.value)} />
        </Field>
        <div className="acts">
          <Btn kind="grey" onClick={onClose}>{t('common.cancel')}</Btn>
          <Btn onClick={submit} disabled={busy}>{t('users.create')}</Btn>
        </div>
      </div>
    </div>
  );
}

function ResetDialog({
  user, onClose, onDone,
}: { user: AppUser; onClose: () => void; onDone: (msg: string) => Promise<void> }) {
  const t = useT();
  const [pwd, setPwd] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(null);
    if (pwd.length < 6) return setErr(t('users.weakPassword'));
    setBusy(true);
    try {
      await resetSupervisorPassword(user.username, pwd);
      await onDone(t('users.resetDone'));
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{t('users.confirmReset', { name: user.name })}</h3>
        <div className="banner info">{t('users.resetHint')}</div>
        <Field label={t('users.password')} hint={t('users.passwordHint')} error={err}>
          <input type="text" value={pwd} onChange={(e) => setPwd(e.target.value)} autoFocus />
        </Field>
        <div className="acts">
          <Btn kind="grey" onClick={onClose}>{t('common.cancel')}</Btn>
          <Btn onClick={submit} disabled={busy}>{t('users.resetPassword')}</Btn>
        </div>
      </div>
    </div>
  );
}
