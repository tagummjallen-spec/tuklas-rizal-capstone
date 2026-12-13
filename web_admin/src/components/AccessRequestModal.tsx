import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Field, Input, Modal, Select, Spinner, Textarea } from './ui';
import { describeError, supabase } from '../lib/supabase';
import {
  MAX_VERIFICATION_BYTES,
  docFileName,
  uploadVerificationFile,
} from '../lib/verification';
import { accessLevelLabel, hasApplicationOnFile } from '../lib/rbac';
import {
  VERIFICATION_FORMATS,
  formatContactNumber,
  unsupportedFileMessage,
  validateContactNumber,
} from '../lib/validation';
import type { Municipality, UserProfile } from '../types';

interface AccessRequestModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  municipalities: Municipality[];
  onSubmitted?: () => void;
}

/** Draft storage key. One draft per applicant, kept for the browser session. */
const DRAFT_PREFIX = 'tuklas:access-request:';

interface RequestDraft {
  fullName: string;
  tier: string;
  municipalityId: string;
  department: string;
  position: string;
  contact: string;
  reason: string;
}

function draftKey(userId: string): string {
  return `${DRAFT_PREFIX}${userId}`;
}

function readDraft(userId: string): RequestDraft | null {
  try {
    const raw = window.sessionStorage.getItem(draftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RequestDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    return {
      fullName: text(parsed.fullName),
      tier: text(parsed.tier),
      municipalityId: text(parsed.municipalityId),
      department: text(parsed.department),
      position: text(parsed.position),
      contact: text(parsed.contact),
      reason: text(parsed.reason),
    };
  } catch {
    return null;
  }
}

function saveDraft(userId: string, draft: RequestDraft) {
  try {
    window.sessionStorage.setItem(draftKey(userId), JSON.stringify(draft));
  } catch {
    // Private mode or a full quota: the form still works, it just cannot persist.
  }
}

function clearDraft(userId: string) {
  try {
    window.sessionStorage.removeItem(draftKey(userId));
  } catch {
    // Ignore — nothing to clean up.
  }
}

/** Next tier an applicant may ask for, clamped to 2–4. */
function nextTier(profile: UserProfile): number {
  return Math.min(Math.max(profile.role_tier + 1, 2), 4);
}

/**
 * "Request Higher Access" / "Apply for LGU access" form for Tier 0–3 accounts.
 *
 * Uploads verification documents to the private `admin-verification-docs`
 * bucket and writes the request fields on `public.users`, where the Level 4
 * reviewer inspects them in Account Approvals.
 *
 * Text fields are saved to `sessionStorage` per user, so a browser refresh no
 * longer wipes the form. Attached files cannot be serialised, so a refresh
 * still asks the applicant to attach them again.
 */
export function AccessRequestModal({
  open,
  onClose,
  profile,
  municipalities,
  onSubmitted,
}: AccessRequestModalProps) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [tier, setTier] = useState(nextTier(profile));
  const [municipalityId, setMunicipalityId] = useState(profile.municipality_id ?? '');
  const [department, setDepartment] = useState(profile.department_office ?? '');
  const [position, setPosition] = useState(profile.official_position ?? '');
  const [contact, setContact] = useState(profile.contact_number ?? '');
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /** A filed request locks the form until a Level 4 reviewer decides. */
  const locked = hasApplicationOnFile(profile);
  const rejected = profile.approval_status === 'rejected';

  // Load the saved draft once per opening. This deliberately ignores identity
  // changes of `profile` so attaching a file (which reloads the profile row)
  // never resets what the applicant already typed.
  useEffect(() => {
    if (!open) {
      setHydrated(false);
      return;
    }
    if (hydrated) return;
    const draft = readDraft(profile.id);
    const draftTier = Number(draft?.tier ?? '');
    setFullName(draft?.fullName || profile.full_name);
    setTier(
      Number.isFinite(draftTier) && draftTier >= 2 && draftTier <= 4
        ? draftTier
        : nextTier(profile),
    );
    setMunicipalityId(draft?.municipalityId || profile.municipality_id || '');
    setDepartment(draft?.department || profile.department_office || '');
    setPosition(draft?.position || profile.official_position || '');
    setContact(draft?.contact || profile.contact_number || '');
    setReason(draft?.reason ?? '');
    setFiles([]);
    setError(null);
    setFieldErrors({});
    setDone(false);
    setBusy(false);
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hydrated]);

  // Persist the typed values on every change.
  useEffect(() => {
    if (!open || !hydrated || done) return;
    saveDraft(profile.id, {
      fullName,
      tier: String(tier),
      municipalityId,
      department,
      position,
      contact,
      reason,
    });
  }, [
    open,
    hydrated,
    done,
    profile.id,
    fullName,
    tier,
    municipalityId,
    department,
    position,
    contact,
    reason,
  ]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setError(null);
    const next = [...files];
    for (const file of Array.from(list)) {
      if (file.size === 0) {
        setError(`${file.name} is empty. Choose a different file.`);
        continue;
      }
      if (file.size > MAX_VERIFICATION_BYTES) {
        setError(`${file.name} is larger than 10 MB.`);
        continue;
      }
      if (!/\.(jpe?g|png|webp|pdf)$/i.test(file.name)) {
        setError(unsupportedFileMessage(file.name, VERIFICATION_FORMATS));
        continue;
      }
      const allowedMime = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', ''];
      if (file.type && !allowedMime.includes(file.type)) {
        setError(unsupportedFileMessage(file.name, VERIFICATION_FORMATS));
        continue;
      }
      if (next.length >= 3) {
        setError('Attach at most 3 verification documents.');
        break;
      }
      if (!next.some((item) => item.name === file.name && item.size === file.size)) {
        next.push(file);
      }
    }
    setFiles(next);
  };

  const submit = async () => {
    if (busy || locked) return;
    setError(null);

    const problems: Record<string, string> = {};
    if (fullName.trim().split(/\s+/).filter(Boolean).length < 2) {
      problems.fullName = 'Enter your full legal name (first and last name).';
    }
    if (!municipalityId) {
      problems.municipalityId = 'Select the municipality you represent.';
    }
    if (department.trim().length < 3) {
      problems.department = 'Enter your department or office name.';
    }
    if (position.trim().length < 2) {
      problems.position = 'Enter your official position or designation.';
    }
    const contactProblem = validateContactNumber(contact);
    if (contactProblem) problems.contact = contactProblem;
    if (reason.trim().length < 20) {
      problems.reason = 'Please write at least 20 characters of justification.';
    }
    if (files.length === 0) {
      problems.files = 'Attach at least one verification document (LGU ID or endorsement).';
    }

    setFieldErrors(problems);
    const problemCount = Object.keys(problems).length;
    if (problemCount > 0) {
      setError(
        problemCount === 1
          ? 'One required field needs attention. Check the red boxes below.'
          : `${problemCount} required fields need attention. Check the red boxes below.`,
      );
      return;
    }
    setFieldErrors({});
    setBusy(true);
    try {
      const paths: string[] = [];
      for (const file of files) {
        paths.push(await uploadVerificationFile(file, profile.id));
      }
      const municipality =
        municipalities.find((item) => item.id === municipalityId)?.name ?? municipalityId;

      const { error: updateError } = await supabase
        .from('users')
        .update({
          full_name: fullName.trim(),
          requested_role_tier: tier,
          requested_municipality: municipality,
          department_office: department.trim(),
          official_position: position.trim(),
          contact_number: contact.trim(),
          request_reason: reason.trim(),
          verification_doc_urls: paths,
          approval_status: 'pending',
          requested_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (updateError) throw new Error(describeError(updateError));

      // The request now lives in the database; the local draft is obsolete.
      clearDraft(profile.id);
      setFiles([]);
      setDone(true);
      onSubmitted?.();
    } catch (submitError) {
      setError(describeError(submitError));
    } finally {
      setBusy(false);
    }
  };

  const requestedDocs = (profile.verification_doc_urls ?? []).filter(
    (path): path is string => typeof path === 'string' && path.length > 0,
  );

  return (
    <Modal
      open={open}
      title={locked ? 'Review your access application' : 'Request higher access'}
      subtitle={`${profile.full_name} · currently ${accessLevelLabel(profile.role_tier)}`}
      onClose={busy ? () => undefined : onClose}
      width="max-w-2xl"
      footer={
        done || locked ? (
          <Button onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={busy}>
              {busy ? <Spinner className="h-4 w-4 border-white/40 border-t-white" /> : null}
              {busy ? 'Submitting…' : rejected ? 'Resubmit request' : 'Submit request'}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="space-y-3">
          <Alert tone="success" title="Request submitted">
            The Governor / Provincial Tourism Office will inspect your documents and
            verify your endorsement. Your access level stays unchanged until a
            decision is recorded.
          </Alert>
          <p className="text-sm text-slate-500">
            You can keep using the portal with your current permissions. If a
            reviewer rejects the request, you can correct it and resubmit.
          </p>
        </div>
      ) : locked ? (
        <div className="space-y-4">
          <Alert tone="info" title="Application under review">
            You already have a request on file. A Level 4 reviewer will inspect it
            in Account Approvals. Wait for the decision before you send a
            new one.
          </Alert>
          <dl className="grid gap-3 rounded-lg border border-slate-200 bg-surface/60 p-4 text-sm sm:grid-cols-2">
            <Info
              label="Requested access"
              value={accessLevelLabel(profile.requested_role_tier ?? nextTier(profile))}
            />
            <Info label="Municipality" value={profile.requested_municipality} />
            <Info label="Department / office" value={profile.department_office} />
            <Info label="Official position" value={profile.official_position} />
            <Info label="Contact number" value={profile.contact_number} />
            <Info
              label="Requested at"
              value={
                profile.requested_at
                  ? new Date(profile.requested_at).toLocaleString('en-PH')
                  : null
              }
            />
            <Info label="Justification" value={profile.request_reason} />
            <Info
              label="Documents"
              value={
                requestedDocs.length > 0
                  ? requestedDocs.map((path) => docFileName(path)).join(', ')
                  : 'None uploaded'
              }
            />
          </dl>
        </div>
      ) : (
        <div className="space-y-4">
          {error ? <Alert tone="error">{error}</Alert> : null}
          {rejected ? (
            <Alert tone="info" title="Correct your previous application">
              {profile.review_notes
                ? `Reviewer note: ${profile.review_notes}`
                : 'Update the details or documents that were not accepted, then send the request again.'}
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full legal name" required error={fieldErrors.fullName}>
              <Input
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value);
                  setFieldErrors((current) => ({ ...current, fullName: '' }));
                }}
                placeholder="Juan Dela Cruz"
              />
            </Field>
            <Field label="Requested role tier" required>
              <Select
                value={String(tier)}
                onChange={(event) => setTier(Number(event.target.value))}
              >
                {[2, 3, 4].map((value) => (
                  <option key={value} value={value}>
                    {accessLevelLabel(value)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Assigned municipality" required error={fieldErrors.municipalityId}>
              <Select
                value={municipalityId}
                onChange={(event) => {
                  setMunicipalityId(event.target.value);
                  setFieldErrors((current) => ({ ...current, municipalityId: '' }));
                }}
              >
                <option value="">Select municipality</option>
                {municipalities.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Department / office name"
              required
              error={fieldErrors.department}
            >
              <Input
                value={department}
                onChange={(event) => {
                  setDepartment(event.target.value);
                  setFieldErrors((current) => ({ ...current, department: '' }));
                }}
                placeholder="Municipal Tourism Office"
              />
            </Field>
            <Field
              label="Official position / designation"
              required
              error={fieldErrors.position}
            >
              <Input
                value={position}
                onChange={(event) => {
                  setPosition(event.target.value);
                  setFieldErrors((current) => ({ ...current, position: '' }));
                }}
                placeholder="Tourism Officer II"
              />
            </Field>
            <Field
              label="Government / LGU contact number"
              required
              error={fieldErrors.contact}
              hint="11 digits at most, shown as 0987 654 3210."
            >
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={13}
                value={contact}
                onChange={(event) => {
                  setContact(formatContactNumber(event.target.value));
                  setFieldErrors((current) => ({ ...current, contact: '' }));
                }}
                placeholder="0987 654 3210"
              />
            </Field>
          </div>

          <Field
            label="Justification / purpose"
            required
            error={fieldErrors.reason}
            hint="Explain your role in municipal tourism and what you will manage in TuklasRizal."
          >
            <Textarea
              rows={4}
              maxLength={500}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setFieldErrors((current) => ({ ...current, reason: '' }));
              }}
              placeholder="I manage the municipal tourism calendar and will publish official events and advisories…"
            />
          </Field>

          <div>
            <p className="field-label">Verification documents</p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf,image/*,application/pdf"
              multiple
              className="hidden"
              onChange={(event) => {
                addFiles(event.target.files);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={files.length >= 3}
              >
                Attach document
              </Button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {VERIFICATION_FORMATS} · up to 10 MB each · max 3
              </span>
            </div>
            {fieldErrors.files ? (
              <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
                {fieldErrors.files}
              </p>
            ) : null}
            {files.length === 0 ? (
              <p
                className={`mt-2 text-xs ${
                  fieldErrors.files
                    ? 'text-slate-500 dark:text-slate-400'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                At least one document (Official LGU ID, endorsement letter or
                authorization memo) is required. A browser refresh keeps your typed
                fields but clears attached files, so attach them again.
              </p>
            ) : (
              <ul className="mt-2 space-y-1">
                {files.map((file, index) => (
                  <li
                    key={`${file.name}-${index}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span className="truncate text-slate-600">{docFileName(file.name)}</span>
                    <button
                      type="button"
                      className="font-semibold text-red-600 hover:text-red-700"
                      onClick={() =>
                        setFiles((current) => current.filter((_, i) => i !== index))
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Alert tone="info">
            Documents are stored in a private bucket. Only you and the Level 4
            Provincial Tourism Office can open them. Your typed answers are kept in this
            browser tab, so a refresh does not clear them.
          </Alert>
        </div>
      )}
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="sm:col-span-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-slate-700">{value || '—'}</dd>
    </div>
  );
}
