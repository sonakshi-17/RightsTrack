import {
  BadgeDollarSign,
  ChartNoAxesCombined,
  Clapperboard,
  Handshake,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useLogout, type User } from '../auth/auth';
import { Brand } from './Brand';
import { ErrorNotice } from './States';

export const entries = [
  { path: '/', label: 'Dashboard', Icon: LayoutDashboard },
  { path: '/titles', label: 'Titles', Icon: Clapperboard },
  { path: '/rights', label: 'Rights', Icon: ShieldCheck },
  { path: '/rights-holders', label: 'Rights Holders', Icon: UsersRound },
  { path: '/licensees', label: 'Licensees', Icon: Handshake },
  { path: '/sales', label: 'Sales & Royalties', Icon: BadgeDollarSign },
  { path: '/report', label: 'Royalty Report', Icon: ChartNoAxesCombined },
];

export function Layout({ user }: { user: User }) {
  const logout = useLogout();
  return (
    <div className="app-layout">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <NavLink to="/" className="sidebar-brand" aria-label="RightsTrack home">
          <Brand />
        </NavLink>
        <nav aria-label="Main navigation">
          {entries.map(({ path, label, Icon }) => (
            <NavLink key={path} end={path === '/'} to={path}>
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="account">
            <span className="avatar" aria-hidden="true">
              {user.email.slice(0, 1).toUpperCase()}
            </span>
            <span className="account-text">
              <strong>{user.email}</strong>
              <small>{user.role === 'admin' ? 'Admin' : 'Viewer'}</small>
            </span>
          </div>
          <button
            type="button"
            className="button logout"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            <LogOut size={16} aria-hidden="true" />{' '}
            <span>{logout.isPending ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </header>
        <main id="main" className="content" tabIndex={-1}>
          <ErrorNotice error={logout.error} />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
