import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { AccessRequestModal } from './AccessRequestModal';
import { Badge, Button, Modal } from './ui';
import {
  NAV_ITEMS,
  TIER_LABELS,
  hasApplicationOnFile,
  isProvincial,
  type ViewKey,
} from '../lib/rbac';
import { applyTheme, readTheme, type Theme } from '../lib/theme';
import type { Municipality, UserProfile } from '../types';

interface LayoutProps {
  profile: UserProfile;
  active: ViewKey;
  onNavigate: (view: ViewKey) => void;
  municipalities: Municipality[];
  onSignOut: () => void;
  /** Live pending-approval count shown next to Account Approvals. */
  pendingApprovals?: number;
  children: ReactNode;
}

export function Layout({
  profile,
  active,
  onNavigate,
  municipalities,
  onSignOut,
  pendingApprovals = 0,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [accessRequestOpen, setAccessRequestOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(readTheme);

  // The choice is saved in localStorage and re-applied by the shell.
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const items = NAV_ITEMS.filter((item) => item.visible(profile));
  const activeItem = items.find((item) => item.key === active) ?? items[0];
  const municipality = municipalities.find((m) => m.id === profile.municipality_id);
  const scopeLabel = isProvincial(profile)
    ? `Province-wide · ${municipalities.length || 14} municipalities`
    : municipality?.name ?? 'Municipality not assigned';
  const roleLabel = TIER_LABELS[profile.role_tier] ?? 'LGU Staff';
  const canRequestHigherAccess = profile.role_tier <= 3;
  // A filed request locks the action: the button opens the read-only review
  // instead of starting a duplicate application.
  const applicationOnFile = hasApplicationOnFile(profile);
  const applicationRejected = profile.approval_status === 'rejected';
  const initials =
    profile.full_name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'TR';

  const sidebar = (
    <div className="flex h-full flex-col bg-forest text-white">
      <div className="flex items-center gap-3 px-5 py-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold text-forest">
          <Icon name="pois" className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-base font-bold leading-tight">TuklasRizal</p>
          <p className="text-[11px] uppercase tracking-widest text-white/60">
            LGU Tourism Portal
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="ml-auto rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <Icon name="close" className="h-4 w-4" />
        </button>
      </div>

      <div className="mx-5 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-white/50">
          Access scope
        </p>
        <p className="mt-0.5 text-sm font-medium text-white">{scopeLabel}</p>
        <p className="mt-0.5 text-[11px] text-gold">{roleLabel}</p>
      </div>

      <nav className="mt-6 flex-1 space-y-1 overflow-y-auto px-3">
        {items.map((item) => {
          const selected = item.key === active;
          const showBadge = item.key === 'users' && pendingApprovals > 0;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onNavigate(item.key);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                selected
                  ? 'bg-gold text-forest shadow-sm'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
              aria-current={selected ? 'page' : undefined}
            >
              <Icon name={item.icon} className="h-5 w-5 shrink-0" />
              <span className="flex-1">{item.label}</span>
              {showBadge ? (
                <span
                  className={`inline-flex min-w-[1.35rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    selected ? 'bg-forest text-gold' : 'bg-gold text-forest'
                  }`}
                  aria-label={`${pendingApprovals} pending approval`}
                >
                  {pendingApprovals > 99 ? '99+' : pendingApprovals}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold text-xs font-bold text-forest">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{profile.full_name}</p>
            <p className="truncate text-[11px] text-white/60">{profile.email}</p>
          </div>
        </div>
        {canRequestHigherAccess ? (
          <button
            type="button"
            onClick={() => {
              setAccessRequestOpen(true);
              setMobileOpen(false);
            }}
            className="mt-3 flex w-full items-center gap-2 rounded-lg bg-white/5 px-2 py-2 text-xs font-semibold text-gold transition hover:bg-white/10"
          >
            <Icon name="shield" className="h-4 w-4" />
            {applicationOnFile
              ? 'Review Application'
              : applicationRejected
                ? 'Edit Application'
                : 'Request higher access'}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            setConfirmSignOut(true);
            setMobileOpen(false);
          }}
          className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs font-semibold text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <Icon name="logout" className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface dark:bg-slate-950">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 w-64 border-r border-white/10">{sidebar}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-forest/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            role="presentation"
          />
          <div className="absolute inset-y-0 left-0 w-[17rem] max-w-[85vw] shadow-2xl">
            {sidebar}
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-forest hover:bg-forest-soft dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
            >
              <Icon name="menu" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                TuklasRizal · Province of Rizal
              </p>
              <h2 className="truncate text-base font-bold text-forest sm:text-lg dark:text-slate-100">
                {activeItem?.label ?? 'Overview Dashboard'}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green" className="hidden sm:inline-flex">
              {roleLabel}
            </Badge>
            <Badge tone="gold" className="hidden md:inline-flex">
              {scopeLabel}
            </Badge>
            <span className="hidden text-xs text-slate-500 lg:inline dark:text-slate-400">
              {profile.is_approved ? 'Approved LGU account' : 'Pending approval'}
            </span>
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-forest hover:text-forest dark:border-slate-700 dark:text-slate-300 dark:hover:border-gold dark:hover:text-gold"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={theme === 'dark'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="h-4 w-4" />
              <span className="hidden xl:inline">
                {theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-3 py-5 sm:px-6 sm:py-6 lg:px-8">{children}</main>

        <footer className="border-t border-slate-200 bg-white px-4 py-4 text-center text-[11px] text-slate-500 sm:px-6 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          TuklasRizal — LGU Tourism Portal · Discover Culture, Arts &amp; Tourism in
          Rizal
        </footer>
      </div>

      <Modal
        open={confirmSignOut}
        title="Sign out of the portal?"
        onClose={() => setConfirmSignOut(false)}
        width="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmSignOut(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmSignOut(false);
                onSignOut();
              }}
            >
              <Icon name="logout" className="h-4 w-4" />
              Sign Out
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Are you sure you want to sign out of the TuklasRizal LGU Tourism Portal? Any
          unsaved draft will be discarded.
        </p>
      </Modal>

      <AccessRequestModal
        open={accessRequestOpen}
        onClose={() => setAccessRequestOpen(false)}
        profile={profile}
        municipalities={municipalities}
      />
    </div>
  );
}
