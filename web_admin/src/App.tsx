import { useCallback, useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { Alert, Button, Card, Spinner } from './components/ui';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useLookups } from './hooks/useLookups';
import { usePendingApprovals } from './hooks/usePendingApprovals';
import { isApprovedProfile, NAV_ITEMS, type ViewKey } from './lib/rbac';
import DashboardPage from './pages/DashboardPage';
import EventsPage from './pages/EventsPage';
import InquiriesPage from './pages/InquiriesPage';
import LoginPage from './pages/LoginPage';
import PendingApprovalPage from './pages/PendingApprovalPage';
import PoisPage from './pages/PoisPage';
import PromotePage from './pages/PromotePage';
import UserApprovalsPage from './pages/UserApprovalsPage';

/** Every view the shell can show, used to validate a deep link. */
const VIEW_KEYS: ViewKey[] = [
  'dashboard',
  'events',
  'pois',
  'inquiries',
  'promote',
  'users',
];

/**
 * Reads the active view from `?view=events`.
 *
 * A query parameter is used instead of a hash because Supabase sends OAuth
 * tokens back in the URL fragment; a hash route would collide with it.
 */
function readViewFromUrl(): ViewKey {
  try {
    const value = new URLSearchParams(window.location.search).get('view');
    if (value && (VIEW_KEYS as string[]).includes(value)) return value as ViewKey;
  } catch {
    // Malformed URL — fall through to the dashboard.
  }
  return 'dashboard';
}

/** Keeps the URL in step with the shell so a refresh restores the same view. */
function writeViewToUrl(view: ViewKey) {
  try {
    const url = new URL(window.location.href);
    const current = url.searchParams.get('view');
    if (current === view) return;
    // Leave a clean origin for the default view instead of adding `?view=`.
    if (view === 'dashboard' && current === null) return;
    url.searchParams.set('view', view);
    window.history.replaceState({ view }, '', url.toString());
  } catch {
    // History is unavailable (private mode). The view still works in memory.
  }
}

function Splash({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest text-gold">
        <Spinner className="h-6 w-6 border-white/30 border-t-gold" />
      </span>
      {label}
    </div>
  );
}

function Portal() {
  const { session, profile, loading, error, signOut, refreshProfile } = useAuth();
  const lookups = useLookups();
  const [view, setView] = useState<ViewKey>(readViewFromUrl);
  const [pendingRefresh, setPendingRefresh] = useState(0);
  const pendingApprovals = usePendingApprovals(
    Boolean(profile && profile.role_tier >= 4 && isApprovedProfile(profile)),
    `${view}-${pendingRefresh}`,
  );

  // Keep `?view=` in step with the shell, and answer the back/forward buttons.
  useEffect(() => {
    writeViewToUrl(view);
  }, [view]);

  useEffect(() => {
    const onPopState = () => setView(readViewFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((next: ViewKey) => {
    setView(next);
    writeViewToUrl(next);
  }, []);

  if (!session) {
    return (
      <LoginPage
        municipalities={lookups.municipalities}
        barangays={lookups.barangays}
      />
    );
  }

  if (loading) return <Splash label="Loading your LGU account…" />;

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface px-4 dark:bg-slate-950">
        <Card className="w-full max-w-lg p-6">
          <h1 className="text-lg font-bold text-forest dark:text-slate-100">
            Portal access error
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            We could not load your LGU profile from public.users.
          </p>
          <div className="mt-4">
            <Alert tone="error">{error}</Alert>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => void signOut()}>
              Sign out
            </Button>
            <Button onClick={() => void refreshProfile()}>Retry</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!profile) return <Splash label="Preparing your portal…" />;

  // Google and email sign-ins are gated the same way: role_tier + approval are
  // read from public.users after the OAuth redirect resolves. An unapproved
  // account, or an approved account with no LGU role (tier 0), lands on the
  // pending/request-access state instead of the dashboard.
  if (!isApprovedProfile(profile) || profile.role_tier < 1) {
    return (
      <PendingApprovalPage
        profile={profile}
        municipalities={lookups.municipalities}
        onSignOut={() => void signOut()}
      />
    );
  }

  const visibleViews = NAV_ITEMS.filter((item) => item.visible(profile)).map(
    (item) => item.key,
  );
  const activeView: ViewKey = visibleViews.includes(view) ? view : 'dashboard';

  return (
    <Layout
      profile={profile}
      active={activeView}
      onNavigate={navigate}
      municipalities={lookups.municipalities}
      onSignOut={() => void signOut()}
      pendingApprovals={pendingApprovals}
    >
      {activeView === 'dashboard' ? (
        <DashboardPage profile={profile} lookups={lookups} onNavigate={navigate} />
      ) : null}
      {activeView === 'events' ? (
        <EventsPage profile={profile} lookups={lookups} />
      ) : null}
      {activeView === 'pois' ? (
        <PoisPage profile={profile} lookups={lookups} />
      ) : null}
      {activeView === 'inquiries' ? (
        <InquiriesPage profile={profile} lookups={lookups} />
      ) : null}
      {activeView === 'promote' ? (
        <PromotePage profile={profile} lookups={lookups} />
      ) : null}
      {activeView === 'users' ? (
        <UserApprovalsPage
          profile={profile}
          lookups={lookups}
          onReviewed={() => setPendingRefresh((value) => value + 1)}
        />
      ) : null}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Portal />
    </AuthProvider>
  );
}
