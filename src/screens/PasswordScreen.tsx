import { useState } from 'react';
import { Screen } from '../components/Shell';
import { Btn, Field, useToast } from '../components/ui';
import { useAuth } from '../auth/AuthProvider';
import { changeOwnPassword } from '../data/users';
import { useT } from '../i18n';
import { pwdErrKey } from '../lib/errors';

export function PasswordScreen() {
  const t = useT();
  const { fbUser } = useAuth();
  const toast = useToast();
  const [old, setOld] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(null);
    if (p1.length < 6) return setErr(t('pwd.tooShort'));
    if (p1 !== p2) return setErr(t('pwd.mismatch'));
    if (!fbUser) return setErr(t('err.generic'));
    setBusy(true);
    try {
      await changeOwnPassword(fbUser, old, p1);
      setOld('');
      setP1('');
      setP2('');
      toast.ok(t('pwd.changed'));
    } catch (e) {
      setErr(t(pwdErrKey(e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('pwd.title')} back>
      <div className="card">
        <Field label={t('pwd.old')}>
          <input type="password" value={old} onChange={(e) => setOld(e.target.value)} />
        </Field>
        <Field label={t('pwd.new')}>
          <input type="password" value={p1} onChange={(e) => setP1(e.target.value)} />
        </Field>
        <Field label={t('pwd.again')} error={err}>
          <input type="password" value={p2} onChange={(e) => setP2(e.target.value)} />
        </Field>
        <Btn onClick={submit} disabled={busy}>{t('pwd.change')}</Btn>
      </div>
      {toast.node}
    </Screen>
  );
}
