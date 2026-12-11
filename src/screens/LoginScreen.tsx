import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n';
import { loginErrKey } from '../lib/errors';
import { Btn, Field, LangToggle } from '../components/ui';
import { isConfigured } from '../firebase/app';

export function LoginScreen() {
  const t = useT();
  const { login, reason, clearReason } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shownError = err ?? (reason ? t(reason) : null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    clearReason();
    if (!isConfigured) {
      setErr(t('login.notConfigured'));
      return;
    }
    if (!username.trim() || !password) {
      setErr(t('err.required'));
      return;
    }
    setBusy(true);
    try {
      await login(username, password);
    } catch (e2) {
      setErr(t(loginErrKey(e2)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app">
      <div className="topbar">
        <h1>{t('app.name')}</h1>
        <LangToggle />
      </div>
      <div className="login">
        <div className="logo">&#9986;</div>
        <h2 className="center">{t('login.title')}</h2>
        <form onSubmit={submit}>
          <Field label={t('login.username')}>
            <input
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label={t('login.password')}>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {shownError ? <div className="banner red">{shownError}</div> : null}
          <Btn type="submit" disabled={busy}>
            {busy ? t('common.loading') : t('login.button')}
          </Btn>
        </form>
      </div>
    </div>
  );
}
