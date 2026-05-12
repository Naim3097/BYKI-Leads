'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { AuthBoot, RequireStaff } from '@/components/auth-boot';
import { useAuthStore } from '@/stores/auth-store';
import { getBranch } from '@/lib/branches';

/* ─── Icons (inline, 16px, hairline) ────────────────── */
const I = {
  inbox: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M2 9V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4M2 9h3l1 2h4l1-2h3M2 9v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  chart: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M3 13V8m4 5V4m4 9v-3M2 14h12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
    </svg>
  ),
  users: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="6" cy="5.5" r="2.5" stroke="currentColor" strokeWidth="1.4"/>
      <path d="M2 13c0-2.2 1.8-4 4-4s4 1.8 4 4M11 8a2 2 0 1 0 0-4M14 13c0-1.7-1-3.1-2.5-3.7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
    </svg>
  ),
  signout: (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path d="M5.5 12H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h2.5M9 9.5 11.5 7M11.5 7 9 4.5M11.5 7H6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
};

interface NavItem { href: string; label: string; icon: React.ReactNode }

function NavLink({ item }: { item: NavItem }) {
  const path = usePathname();
  const active = path === item.href || (item.href !== '/dashboard' && path.startsWith(item.href));
  return (
    <Link
      href={item.href as `/${string}`}
      className={`group flex items-center gap-2.5 px-2.5 h-8 rounded-md text-[13px] font-medium transition-colors ${
        active
          ? 'text-[var(--fg-strong)] bg-[var(--bg-raised)] shadow-[var(--shadow-xs)] border border-[var(--border)]'
          : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-subtle)] border border-transparent'
      }`}
    >
      <span className={active ? 'text-[var(--accent)]' : 'text-[var(--fg-dim)] group-hover:text-[var(--fg-muted)]'}>
        {item.icon}
      </span>
      {item.label}
    </Link>
  );
}

function Sidebar() {
  const { staff, logout } = useAuthStore();
  if (!staff) return null;

  const branch = getBranch(staff.branchId as never);
  const initials = (staff.email ?? '?').slice(0, 2).toUpperCase();
  const roleLabel = staff.role === 'owner' ? 'Owner' : 'Branch';
  const scopeLabel = staff.role === 'owner' ? 'All branches' : (branch?.name ?? '—');

  const items: NavItem[] = [
    { href: '/dashboard',           label: 'Inbox',     icon: I.inbox },
    { href: '/dashboard/analytics', label: 'Analytics', icon: I.chart },
    ...(staff.role === 'owner'
      ? [{ href: '/dashboard/staff', label: 'Staff', icon: I.users }]
      : []),
  ];

  return (
    <aside className="hidden lg:flex flex-col w-[var(--sidebar-w)] shrink-0 border-r border-[var(--border)] bg-[var(--bg-sidebar)] sticky top-0 h-screen">
      {/* Brand */}
      <div className="h-12 flex items-center px-4 border-b border-[var(--border)]">
        <Link href="/dashboard" className="flex items-center gap-2">
          <Image src="/brand/byki-logo-nav.png" alt="BYKI" width={64} height={20} className="h-[18px] w-auto" priority />
          <span className="text-[10px] font-semibold text-[var(--fg-dim)] tracking-[0.12em] uppercase">Leads</span>
        </Link>
      </div>

      {/* Workspace context */}
      <div className="px-3 pt-4 pb-2">
        <div className="text-[10px] uppercase tracking-wider text-[var(--fg-dim)] font-semibold px-1.5 mb-1.5">
          Workspace
        </div>
        <div className="flex items-center gap-2 px-2 h-9 rounded-md bg-[var(--bg-raised)] border border-[var(--border)]">
          <div className="w-5 h-5 rounded bg-[var(--accent)] text-white flex items-center justify-center text-[10px] font-bold">B</div>
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-semibold text-[var(--fg-strong)] truncate leading-tight">BYKI Workshops</div>
            <div className="text-[10px] text-[var(--fg-muted)] truncate leading-tight">{scopeLabel}</div>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="px-2 pt-3 flex-1 space-y-0.5">
        <div className="text-[10px] uppercase tracking-wider text-[var(--fg-dim)] font-semibold px-3 pb-1.5">
          Pipeline
        </div>
        {items.map((it) => <NavLink key={it.href} item={it} />)}
      </nav>

      {/* User */}
      <div className="p-2 border-t border-[var(--border)]">
        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-md hover:bg-[var(--bg-subtle)] transition-colors">
          <div className="w-7 h-7 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center text-[11px] font-bold border border-[var(--border)] shrink-0">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-semibold text-[var(--fg-strong)] truncate leading-tight" title={staff.email ?? ''}>{staff.email}</div>
            <div className="text-[10px] text-[var(--fg-muted)] truncate leading-tight">{roleLabel}</div>
          </div>
          <button
            onClick={() => logout()}
            title="Sign out"
            className="shrink-0 p-1.5 rounded hover:bg-[var(--bg-raised)] text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors"
          >
            {I.signout}
          </button>
        </div>
      </div>
    </aside>
  );
}

/* Compact top header for narrow viewports (lg:hidden) */
function MobileBar() {
  const { staff, logout } = useAuthStore();
  const path = usePathname();
  if (!staff) return null;

  const items = [
    { href: '/dashboard',           label: 'Inbox' },
    { href: '/dashboard/analytics', label: 'Analytics' },
    ...(staff.role === 'owner' ? [{ href: '/dashboard/staff', label: 'Staff' }] : []),
  ];

  return (
    <header className="lg:hidden border-b border-[var(--border)] bg-[var(--bg-raised)] sticky top-0 z-40">
      <div className="px-4 h-12 flex items-center gap-3">
        <Link href="/dashboard" className="flex items-center gap-2">
          <Image src="/brand/byki-logo-nav.png" alt="BYKI" width={64} height={20} className="h-[18px] w-auto" priority />
          <span className="text-[10px] font-semibold text-[var(--fg-dim)] tracking-widest uppercase">Leads</span>
        </Link>
        <nav className="ml-auto flex items-center gap-1">
          {items.map((it) => {
            const active = path === it.href || (it.href !== '/dashboard' && path.startsWith(it.href));
            return (
              <Link
                key={it.href}
                href={it.href as `/${string}`}
                className={`px-2.5 h-7 inline-flex items-center rounded-md text-[12px] font-medium transition-colors ${
                  active
                    ? 'text-[var(--fg-strong)] bg-[var(--bg-subtle)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {it.label}
              </Link>
            );
          })}
          <button
            onClick={() => logout()}
            title="Sign out"
            className="ml-1 p-1.5 rounded text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-subtle)]"
          >
            {I.signout}
          </button>
        </nav>
      </div>
    </header>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthBoot>
      <RequireStaff>
        <div className="min-h-screen bg-[var(--bg)] flex">
          <Sidebar />
          <div className="flex-1 min-w-0 flex flex-col">
            <MobileBar />
            <main className="flex-1 min-w-0 animate-fade-up">{children}</main>
          </div>
        </div>
      </RequireStaff>
    </AuthBoot>
  );
}
