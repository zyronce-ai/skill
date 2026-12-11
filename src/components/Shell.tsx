import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useT } from '../i18n';
import { LangToggle } from './ui';
import { useNetState } from '../lib/online';

function NetBadge() {
  const t = useT();
  const st = useNetState();
  if (st === 'online') return null;
  return (
    <span className={`netbadge ${st}`}>
      <span className="dot" />
      {st === 'offline' ? t('net.offline') : t('net.syncing')}
    </span>
  );
}

export function TopBar({
  title, sub, back,
}: { title: string; sub?: string; back?: boolean }) {
  const nav = useNavigate();
  return (
    <div className="topbar">
      {back ? (
        <button className="backbtn" onClick={() => nav(-1)} aria-label="back">&#8592;</button>
      ) : null}
      <h1>
        {title}
        {sub ? <span className="sub">{sub}</span> : null}
      </h1>
      <NetBadge />
      <LangToggle />
    </div>
  );
}

export function BottomNav() {
  const t = useT();
  const items = [
    { to: '/', icon: '\u{1F4E6}', label: t('nav.maal') },
    { to: '/entry', icon: '\u270D', label: t('nav.entry') },
    { to: '/report', icon: '\u{1F4CA}', label: t('nav.report') },
    { to: '/more', icon: '\u2630', label: t('nav.more') },
  ];
  return (
    <nav className="bottomnav">
      {items.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
          <span className="ico">{i.icon}</span>
          <span>{i.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export function Screen({
  title, sub, back, nav = true, children,
}: {
  title: string;
  sub?: string;
  back?: boolean;
  nav?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="app">
      <TopBar title={title} sub={sub} back={back} />
      <div className="content">{children}</div>
      {nav ? <BottomNav /> : null}
    </div>
  );
}
