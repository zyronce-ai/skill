import { Link } from 'react-router-dom';
import { Screen } from '../components/Shell';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n';
import { useConfirm } from '../components/ui';
import { APP_VERSION } from '../firebase/config';

export function MoreScreen() {
  const t = useT();
  const { appUser, isAdmin, logout } = useAuth();
  const confirm = useConfirm();

  const adminItems = [
    { to: '/hisab', icon: '\u{1F4B0}', label: t('more.hisab') },
    { to: '/kharchi', icon: '\u{1F4B5}', label: t('more.kharchi') },
    { to: '/staff', icon: '\u{1F465}', label: t('more.staff') },
    { to: '/design', icon: '\u{1F457}', label: t('more.design') },
    { to: '/hazri', icon: '\u{1F4C5}', label: t('more.hazri') },
    { to: '/rates', icon: '\u2699', label: t('more.rates') },
    { to: '/users', icon: '\u{1F510}', label: t('more.users') },
    { to: '/backup', icon: '\u{1F4BE}', label: t('more.backup') },
    { to: '/password', icon: '\u{1F511}', label: t('more.password') },
  ];

  const supItems = [
    { to: '/hazri', icon: '\u{1F4C5}', label: t('more.hazri') },
    { to: '/password', icon: '\u{1F511}', label: t('more.password') },
  ];

  const items = isAdmin ? adminItems : supItems;

  return (
    <Screen title={t('more.title')}>
      <div className="card">
        <div className="small muted">{t('more.loggedInAs')}</div>
        <strong style={{ fontSize: '1.1rem' }}>{appUser?.name}</strong>
        <div className="small muted">
          {isAdmin ? t('role.admin') : t('role.supervisor')} &middot; {appUser?.username}
        </div>
      </div>

      <div className="card menu" style={{ padding: 0, overflow: 'hidden' }}>
        {items.map((i) => (
          <Link key={i.to} to={i.to}>
            <span className="ico">{i.icon}</span>
            <span className="grow">{i.label}</span>
            <span className="muted">&#8250;</span>
          </Link>
        ))}
        <button
          onClick={() =>
            confirm.ask({
              text: `${t('common.logout')}?`,
              danger: true,
              okText: t('common.logout'),
              onOk: () => logout(),
            })
          }
        >
          <span className="ico">&#9099;</span>
          <span className="grow">{t('common.logout')}</span>
        </button>
      </div>

      <div className="center small muted">
        {t('app.name')} &middot; v{APP_VERSION}
      </div>

      {confirm.node}
    </Screen>
  );
}
