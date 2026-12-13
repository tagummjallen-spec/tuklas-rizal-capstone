import { useState } from 'react';
import { AccessRequestModal } from '../components/AccessRequestModal';
import { Icon } from '../components/Icon';
import { Badge, Button, Card } from '../components/ui';
import { TIER_LABELS, isUnassigned } from '../lib/rbac';
import { fmtDateTime } from '../lib/format';
import type { Municipality, UserProfile } from '../types';

interface PendingApprovalPageProps {
  profile: UserProfile;
  municipalities: Municipality[];
  onSignOut: () => void;
}

/**
 * Gate shown to an account that cannot use the dashboard yet.
 *
 * Three states are distinguished so the applicant knows what to do:
 *  - unassigned: a general user account with no LGU role (tier 0),
 *  - rejected: the last application was denied and may be corrected,
 *  - pending: a request is waiting for a Level 4 decision.
 */
export default function PendingApprovalPage({
  profile,
  municipalities,
  onSignOut,
}: PendingApprovalPageProps) {
  const [requestOpen, setRequestOpen] = useState(false);
  const municipality = municipalities.find((item) => item.id === profile.municipality_id);
  const unassigned = isUnassigned(profile);
  const rejected = profile.approval_status === 'rejected';
  const pendingRequest = !rejected && typeof profile.requested_role_tier === 'number';
  const roleLabel =
    typeof profile.requested_role_tier === 'number'
      ? TIER_LABELS[profile.requested_role_tier] ?? TIER_LABELS[0]
      : unassigned
        ? TIER_LABELS[0]
        : TIER_LABELS[profile.role_tier] ?? 'LGU Staff';

  const headline = rejected
    ? 'Application not approved'
    : unassigned
      ? 'LGU access not yet assigned'
      : 'Pending Provincial Approval';

  const subline = rejected
    ? 'Your request was reviewed. Current access is unchanged.'
    : unassigned
      ? 'Your account is a general user account with no LGU role.'
      : 'Your LGU account is registered but not yet approved.';

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center justify-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-forest text-gold">
            <Icon name="pois" className="h-6 w-6" />
          </span>
          <div>
            <p className="text-lg font-bold text-forest">TuklasRizal</p>
            <p className="text-[10px] uppercase tracking-widest text-slate-400">
              LGU Tourism Portal
            </p>
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="bg-gold px-6 py-5">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-forest/10 p-2 text-forest">
                <Icon name={rejected ? 'close' : 'shield'} className="h-6 w-6" />
              </span>
              <div>
                <h1 className="text-lg font-bold text-forest">{headline}</h1>
                <p className="text-xs text-forest/70">{subline}</p>
              </div>
            </div>
          </div>

          <div className="space-y-5 px-6 py-6">
            {rejected ? (
              <p className="text-sm leading-relaxed text-slate-600">
                Hello, <strong>{profile.full_name}</strong>. Your last request for
                higher access was not approved. You can correct your details or
                attached documents and send it again. If you already hold Barangay
                access, that access stays active.
              </p>
            ) : (
              <p className="text-sm leading-relaxed text-slate-600">
                Thank you for registering, <strong>{profile.full_name}</strong>. The
                Governor / Provincial Tourism Office reviews LGU staff requests before
                portal access is enabled. You will be able to sign in to the
                dashboard as soon as your account is approved.
              </p>
            )}

            {rejected && profile.review_notes ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                <p className="text-[11px] font-semibold uppercase tracking-wider">
                  Reviewer note
                </p>
                <p className="mt-1 leading-relaxed">{profile.review_notes}</p>
              </div>
            ) : null}

            <dl className="grid gap-3 rounded-lg border border-slate-200 bg-surface/60 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Account
                </dt>
                <dd className="mt-0.5 text-slate-700">{profile.email}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Current access
                </dt>
                <dd className="mt-0.5 text-slate-700">
                  {unassigned ? 'Unassigned · general user' : roleLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Requested role
                </dt>
                <dd className="mt-0.5 text-slate-700">
                  {typeof profile.requested_role_tier === 'number'
                    ? roleLabel
                    : 'No request on file'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Municipality
                </dt>
                <dd className="mt-0.5 text-slate-700">
                  {municipality?.name ?? 'Not assigned'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Registered
                </dt>
                <dd className="mt-0.5 text-slate-700">
                  {fmtDateTime(profile.created_at)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Status
                </dt>
                <dd className="mt-1">
                  {rejected ? (
                    <Badge tone="red">Rejected</Badge>
                  ) : pendingRequest ? (
                    <Badge tone="gold">Under review</Badge>
                  ) : (
                    <Badge tone="gold">Pending approval</Badge>
                  )}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-slate-200 px-4 py-3 text-xs text-slate-500">
              Need urgent access? Contact the Provincial Tourism Office or email the
              Provincial Tourism Office with your registered address and LGU designation.
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={onSignOut}>
                <Icon name="logout" className="h-4 w-4" />
                Sign out
              </Button>
              <Button onClick={() => setRequestOpen(true)}>
                <Icon name="shield" className="h-4 w-4" />
                {rejected
                  ? 'Edit and resubmit application'
                  : pendingRequest
                    ? 'Review my application'
                    : 'Apply for LGU access'}
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <AccessRequestModal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        profile={profile}
        municipalities={municipalities}
      />
    </div>
  );
}
