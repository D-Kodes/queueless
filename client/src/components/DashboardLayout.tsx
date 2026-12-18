import { NavLink, Navigate, Outlet, useNavigate } from 'react-router';
import { BarChart3, LayoutList, LogOut, QrCode, Users } from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../auth/AuthContext';
import { Logo, Spinner } from './ui';
import { getAccessToken } from '../lib/api';
import { useLiveInvalidate } from '../lib/socket';

export default function DashboardLayout() {
  const { user, business, ready, logout } = useAuth();
  const navigate = useNavigate();
  const token = getAccessToken();

  // Any queue change in this business refreshes dashboard data, on every open tab
  useLiveInvalidate(user && token ? { event: 'staff:subscribe', payload: token } : null, ['queue:changed'], [['queues'], ['queue']]);

  if (!ready) return <Spinner className="h-screen" />;
  if (!user) return <Navigate to="/login" replace />;

  const links = [
    { to: '/dashboard', label: 'Queues', icon: LayoutList, end: true },
    { to: '/dashboard/share', label: 'QR & links', icon: QrCode },
    ...(user.role === 'owner'
      ? [
          { to: '/dashboard/analytics', label: 'Analytics', icon: BarChart3 },
          { to: '/dashboard/team', label: 'Team', icon: Users },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-slate-200 bg-white md:fixed md:inset-y-0 md:w-60 md:border-r md:border-b-0">
        <div className="flex items-center justify-between px-5 py-4">
          <Logo />
        </div>
        <div className="px-5 pb-3 text-xs text-slate-500">
          <div className="truncate font-medium text-slate-800">{business?.name}</div>
          <div>
            {user.name} · <span className="capitalize">{user.role}</span>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap',
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100',
                )
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          ))}
          <button
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 md:mt-4"
          >
            <LogOut className="size-4" /> Log out
          </button>
        </nav>
      </aside>
      <main className="flex-1 p-4 md:ml-60 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
