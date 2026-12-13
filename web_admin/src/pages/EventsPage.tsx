import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { GalleryUpload } from '../components/GalleryUpload';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  LoadingPanel,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '../components/ui';
import { describeError, supabase } from '../lib/supabase';
import {
  canFeatureEvents,
  canReviewEvents,
  forcedEventStatus,
  isProvincial,
  municipalityScope,
} from '../lib/rbac';
import { fmtDate, fromDateTimeInput, toDateTimeInput } from '../lib/format';
import {
  validateDateRange,
  validateRizalCoordinates,
  validateUrl,
} from '../lib/validation';
import type { Lookups } from '../hooks/useLookups';
import type { EventRecord, EventStatus, UserProfile } from '../types';

interface EventsPageProps {
  profile: UserProfile;
  lookups: Lookups;
}

interface EventFormState {
  id: string | null;
  title: string;
  description: string;
  venue_name: string;
  how_to_get_there: string;
  municipality_id: string;
  barangay_id: string;
  category_id: string;
  start_date: string;
  end_date: string;
  latitude: string;
  longitude: string;
  image_url: string;
  status: EventStatus;
  is_featured: boolean;
  promotion_weight: string;
}

function buildEmptyForm(profile: UserProfile, lookups: Lookups): EventFormState {
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return {
    id: null,
    title: '',
    description: '',
    venue_name: '',
    how_to_get_there: '',
    municipality_id:
      profile.municipality_id ?? lookups.municipalities[0]?.id ?? '',
    barangay_id: profile.role_tier <= 1 ? profile.barangay_id ?? '' : '',
    category_id: '',
    start_date: toDateTimeInput(now.toISOString()),
    end_date: toDateTimeInput(tomorrow.toISOString()),
    latitude: '',
    longitude: '',
    image_url: '',
    status: forcedEventStatus(profile) ?? 'draft',
    is_featured: false,
    promotion_weight: '1.00',
  };
}

function statusTone(status: EventStatus): 'green' | 'gold' | 'red' {
  if (status === 'approved') return 'green';
  if (status === 'rejected') return 'red';
  return 'gold';
}

export default function EventsPage({ profile, lookups }: EventsPageProps) {
  const provincial = isProvincial(profile);
  const reviewer = canReviewEvents(profile);
  const canFeature = canFeatureEvents(profile);
  const scope = municipalityScope(profile);

  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [query, setQuery] = useState('');

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<EventFormState>(() =>
    buildEmptyForm(profile, lookups),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fail = (field: keyof EventFormState | 'coordinates', message: string) => {
    setFieldErrors({ [field]: message });
    setFormError(message);
  };

  const filters = useMemo(() => {
    const value: Record<string, string> = {};
    if (scope) value.municipality_id = scope;
    return value;
  }, [scope]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: loadError } = await supabase
        .from('events')
        .select('*')
        .match(filters)
        .order('start_date', { ascending: true });

      if (loadError) setError(describeError(loadError));
      setEvents((data ?? []) as EventRecord[]);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const municipalityName = (id: string) =>
    lookups.municipalities.find((municipality) => municipality.id === id)?.name ??
    'Unassigned';
  const categoryName = (id: string | null) =>
    lookups.categories.find((category) => category.id === id)?.name ?? 'General';
  const barangayName = (id: string | null) =>
    lookups.barangays.find((barangay) => barangay.id === id)?.name ?? 'Municipality-wide';

  /** Status filter plus a free-text search over title, venue and place names. */
  const visibleEvents = events.filter((event) => {
    if (statusFilter !== 'all' && event.status !== statusFilter) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return [
      event.title,
      event.venue_name ?? '',
      municipalityName(event.municipality_id),
      barangayName(event.barangay_id),
      categoryName(event.category_id),
    ]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });

  const formBarangays = lookups.barangays.filter(
    (barangay) => barangay.municipality_id === form.municipality_id,
  );

  const openCreate = () => {
    setForm(buildEmptyForm(profile, lookups));
    setFormError(null);
    setFieldErrors({});
    setOpen(true);
  };

  const openEdit = (event: EventRecord) => {
    setForm({
      id: event.id,
      title: event.title,
      description: event.description ?? '',
      venue_name: event.venue_name ?? '',
      how_to_get_there: event.how_to_get_there ?? '',
      municipality_id: event.municipality_id,
      barangay_id: event.barangay_id ?? '',
      category_id: event.category_id ?? '',
      start_date: toDateTimeInput(event.start_date),
      end_date: toDateTimeInput(event.end_date),
      latitude: event.latitude === null ? '' : String(event.latitude),
      longitude: event.longitude === null ? '' : String(event.longitude),
      image_url: event.image_url ?? '',
      status: event.status,
      is_featured: event.is_featured,
      promotion_weight: String(event.promotion_weight ?? 1),
    });
    setFormError(null);
    setFieldErrors({});
    setOpen(true);
  };

  const save = async () => {
    setFormError(null);
    setFieldErrors({});
    setActionError(null);
    setActionSuccess(null);

    if (!form.title.trim()) return fail('title', 'Event title is required.');
    if (!form.municipality_id) return fail('municipality_id', 'Select a municipality.');
    if (!form.category_id) return fail('category_id', 'Select a category.');
    if (!form.start_date || !form.end_date) {
      return fail('start_date', 'Start and end date/time are required.');
    }

    const start = fromDateTimeInput(form.start_date);
    const end = fromDateTimeInput(form.end_date);
    if (!start || !end) return fail('start_date', 'Invalid date/time value.');
    const rangeError = validateDateRange(start, end);
    if (rangeError) return fail('end_date', rangeError);

    const latRaw = form.latitude.trim();
    const lngRaw = form.longitude.trim();
    const latitude = latRaw === '' ? null : Number(latRaw);
    const longitude = lngRaw === '' ? null : Number(lngRaw);
    if (latRaw !== '' && !Number.isFinite(latitude)) {
      return fail('latitude', 'Latitude must be a valid number.');
    }
    if (lngRaw !== '' && !Number.isFinite(longitude)) {
      return fail('longitude', 'Longitude must be a valid number.');
    }
    const coordsError = validateRizalCoordinates(latitude, longitude);
    if (coordsError) return fail('coordinates', coordsError);

    const urlError = validateUrl(form.image_url);
    if (urlError) return fail('image_url', urlError);

    const weightRaw = form.promotion_weight.trim();
    const promotionWeight = Number(weightRaw);
    if (
      weightRaw === '' ||
      !Number.isFinite(promotionWeight) ||
      promotionWeight < 0.5 ||
      promotionWeight > 2
    ) {
      return fail('promotion_weight', 'Promotion weight must be between 0.5 and 2.0.');
    }

    const payload = {
      municipality_id: form.municipality_id,
      barangay_id: form.barangay_id || null,
      category_id: form.category_id,
      title: form.title.trim(),
      description: form.description.trim() || null,
      venue_name: form.venue_name.trim() || null,
      how_to_get_there: form.how_to_get_there.trim() || null,
      start_date: start,
      end_date: end,
      latitude,
      longitude,
      image_url: form.image_url || null,
      status: forcedEventStatus(profile) ?? form.status,
      is_featured: form.is_featured,
      promotion_weight: promotionWeight,
    };

    setSaving(true);
    try {
      const { error: saveError } = form.id
        ? await supabase.from('events').update(payload).eq('id', form.id)
        : await supabase.from('events').insert(payload);

      if (saveError) {
        setFormError(describeError(saveError));
        return;
      }
      setOpen(false);
      setActionSuccess(form.id ? 'Event updated successfully.' : 'Event created successfully.');
      await load();
    } catch (caught) {
      setFormError(describeError(caught));
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (event: EventRecord, status: EventStatus) => {
    if (!reviewer) return;
    setActionError(null);
    setActionSuccess(null);
    setBusy(true);
    try {
      const { error: updateError } = await supabase
        .from('events')
        .update({ status })
        .eq('id', event.id);
      if (updateError) {
        setActionError(describeError(updateError));
        return;
      }
      setActionSuccess(
        status === 'approved'
          ? 'Event approved successfully.'
          : 'Event rejected successfully.',
      );
      await load();
    } catch (caught) {
      setActionError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const toggleFeatured = async (event: EventRecord) => {
    if (!canFeature) return;
    setActionError(null);
    setActionSuccess(null);
    setBusy(true);
    try {
      const { error: updateError } = await supabase
        .from('events')
        .update({ is_featured: !event.is_featured })
        .eq('id', event.id);
      if (updateError) {
        setActionError(describeError(updateError));
        return;
      }
      setActionSuccess(
        event.is_featured
          ? 'Event removed from featured successfully.'
          : 'Event marked as featured successfully.',
      );
      await load();
    } catch (caught) {
      setActionError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  /** Edit / approve / reject / feature buttons, shared by table and cards. */
  const eventActions = (event: EventRecord) => {
    const editable = reviewer || event.status === 'draft';
    return (
      <div className="flex flex-wrap justify-end gap-1.5">
        {editable ? (
          <Button
            variant="ghost"
            className="px-2 py-1 text-xs"
            onClick={() => openEdit(event)}
          >
            <Icon name="edit" className="h-3.5 w-3.5" />
            Edit
          </Button>
        ) : null}
        {reviewer && event.status !== 'approved' ? (
          <Button
            variant="outline"
            className="px-2 py-1 text-xs"
            disabled={busy}
            onClick={() => void setStatus(event, 'approved')}
          >
            <Icon name="check" className="h-3.5 w-3.5" />
            Approve
          </Button>
        ) : null}
        {reviewer && event.status !== 'rejected' ? (
          <Button
            variant="danger"
            className="px-2 py-1 text-xs"
            disabled={busy}
            onClick={() => void setStatus(event, 'rejected')}
          >
            <Icon name="close" className="h-3.5 w-3.5" />
            Reject
          </Button>
        ) : null}
        {canFeature ? (
          <Button
            variant="ghost"
            className="px-2 py-1 text-xs"
            disabled={busy}
            onClick={() => void toggleFeatured(event)}
          >
            {event.is_featured ? 'Unfeature' : 'Feature'}
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        title="Events Management"
        subtitle={
          reviewer
            ? 'Create cultural, festival and civic events, then approve or reject submissions.'
            : 'Barangay Officials create draft events; the Municipal Tourism Coordinator approves and publishes them.'
        }
        actions={
          <Button onClick={openCreate}>
            <Icon name="plus" className="h-4 w-4" />
            Create event
          </Button>
        }
      />

      {!reviewer ? (
        <div className="mb-4">
          <Alert tone="info">
            Tier 1 accounts create <strong>draft</strong> events only. A Tourism
            Coordinator (Tier 2) reviews and approves them before they appear in the
            TuklasRizal mobile app.
          </Alert>
        </div>
      ) : null}
      {actionError ? (
        <div className="mb-4">
          <Alert tone="error">{actionError}</Alert>
        </div>
      ) : null}
      {actionSuccess ? (
        <div className="mb-4">
          <Alert tone="success">{actionSuccess}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          {(['all', 'draft', 'approved', 'rejected'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold uppercase tracking-wide transition ${
                statusFilter === value
                  ? 'bg-forest text-white'
                  : 'bg-surface text-slate-500 hover:text-forest'
              }`}
            >
              {value === 'all' ? `All (${events.length})` : value}
            </button>
          ))}
          <div className="relative w-full sm:ml-auto sm:w-72">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500 dark:text-slate-400">
              <Icon name="search" className="h-4 w-4" />
            </span>
            <Input
              type="search"
              className="pl-9"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search title, venue or municipality"
              aria-label="Search events by title, venue or municipality"
            />
          </div>
          <span className="w-full text-xs text-slate-500 sm:w-auto dark:text-slate-400">
            {provincial ? 'Province-wide' : municipalityName(scope ?? '')} ·{' '}
            {visibleEvents.length} shown
          </span>
        </div>

        {loading ? (
          <LoadingPanel label="Loading events…" />
        ) : visibleEvents.length === 0 ? (
          <EmptyState
            title="No events in this view"
            description="Create an event, or change the status filter or search words."
            action={
              <Button variant="outline" onClick={openCreate}>
                Create event
              </Button>
            }
          />
        ) : (
          <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3">Municipality / Barangay</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleEvents.map((event) => {
                  return (
                    <tr key={event.id} className="align-top hover:bg-surface/60">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2">
                          {event.is_featured ? (
                            <span className="mt-0.5 text-gold" title="Featured">
                              <Icon name="promote" className="h-4 w-4" />
                            </span>
                          ) : null}
                          <div>
                            <p className="font-semibold text-slate-800">{event.title}</p>
                            <p className="text-[11px] text-slate-400">
                              {event.venue_name ?? 'Venue to be announced'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <p>{municipalityName(event.municipality_id)}</p>
                        <p className="text-[11px] text-slate-400">
                          {barangayName(event.barangay_id)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {categoryName(event.category_id)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <p>{fmtDate(event.start_date)}</p>
                        <p className="text-[11px] text-slate-400">
                          to {fmtDate(event.end_date)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(event.status)}>{event.status}</Badge>
                      </td>
                      <td className="px-4 py-3">{eventActions(event)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Small screens get cards instead of a squeezed table. */}
          <ul className="divide-y divide-slate-100 lg:hidden">
            {visibleEvents.map((event) => (
              <li key={event.id} className="space-y-3 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-slate-800">
                      {event.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {event.venue_name ?? 'Venue to be announced'}
                    </p>
                  </div>
                  <Badge tone={statusTone(event.status)}>{event.status}</Badge>
                </div>
                <dl className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <dt className="uppercase tracking-wide text-slate-500">
                      Municipality
                    </dt>
                    <dd className="text-slate-700">
                      {municipalityName(event.municipality_id)}
                    </dd>
                  </div>
                  <div>
                    <dt className="uppercase tracking-wide text-slate-500">Category</dt>
                    <dd className="text-slate-700">{categoryName(event.category_id)}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="uppercase tracking-wide text-slate-500">Schedule</dt>
                    <dd className="text-slate-700">
                      {fmtDate(event.start_date)} – {fmtDate(event.end_date)}
                    </dd>
                  </div>
                </dl>
                {eventActions(event)}
              </li>
            ))}
          </ul>
          </>
        )}
      </Card>

      <Modal
        open={open}
        title={form.id ? 'Edit Event' : 'Create Event'}
        subtitle={
          forcedEventStatus(profile)
            ? 'Saved as a draft for Tourism Coordinator approval.'
            : 'Publish cultural, festival and civic events across your municipality.'
        }
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? 'Saving…' : form.id ? 'Save changes' : 'Create event'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <Alert tone="error">{formError}</Alert> : null}

          <Field label="Event title" required error={fieldErrors.title}>
            <Input
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Higantes Festival Grand Parade"
            />
          </Field>

          <Field label="Description">
            <Textarea
              rows={3}
              value={form.description}
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
              placeholder="Annual celebration honoring San Clemente…"
            />
          </Field>

          <GalleryUpload
            folder="events"
            label="Event photo"
            value={form.image_url || null}
            onChange={(url) => setForm({ ...form, image_url: url ?? '' })}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Municipality" required error={fieldErrors.municipality_id}>
              <Select
                value={form.municipality_id}
                disabled={!provincial}
                onChange={(event) =>
                  setForm({
                    ...form,
                    municipality_id: event.target.value,
                    barangay_id: '',
                  })
                }
              >
                <option value="">Select municipality</option>
                {lookups.municipalities.map((municipality) => (
                  <option key={municipality.id} value={municipality.id}>
                    {municipality.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Barangay" hint={provincial ? 'Optional' : 'Optional scope'}>
              <Select
                value={form.barangay_id}
                disabled={profile.role_tier <= 1}
                onChange={(event) =>
                  setForm({ ...form, barangay_id: event.target.value })
                }
              >
                <option value="">Municipality-wide</option>
                {formBarangays.map((barangay) => (
                  <option key={barangay.id} value={barangay.id}>
                    {barangay.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Category" required error={fieldErrors.category_id}>
              <Select
                value={form.category_id}
                onChange={(event) =>
                  setForm({ ...form, category_id: event.target.value })
                }
              >
                <option value="">Uncategorised</option>
                {lookups.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Venue">
              <Input
                value={form.venue_name}
                onChange={(event) =>
                  setForm({ ...form, venue_name: event.target.value })
                }
                placeholder="Angono Municipal Plaza"
              />
            </Field>

            <Field label="Start date & time" required error={fieldErrors.start_date}>
              <Input
                type="datetime-local"
                value={form.start_date}
                onChange={(event) =>
                  setForm({ ...form, start_date: event.target.value })
                }
              />
            </Field>

            <Field label="End date & time" required error={fieldErrors.end_date}>
              <Input
                type="datetime-local"
                value={form.end_date}
                onChange={(event) =>
                  setForm({ ...form, end_date: event.target.value })
                }
              />
            </Field>

            <Field
              label="Latitude"
              hint="Optional, e.g. 14.5266"
              error={fieldErrors.latitude ?? fieldErrors.coordinates}
            >
              <Input
                inputMode="decimal"
                value={form.latitude}
                onChange={(event) =>
                  setForm({ ...form, latitude: event.target.value })
                }
              />
            </Field>

            <Field
              label="Longitude"
              hint="Optional, e.g. 121.1536"
              error={fieldErrors.longitude ?? fieldErrors.coordinates}
            >
              <Input
                inputMode="decimal"
                value={form.longitude}
                onChange={(event) =>
                  setForm({ ...form, longitude: event.target.value })
                }
              />
            </Field>

            <Field
              label="Promotion weight"
              hint="Used by “Promote Towns and Events” (0.5 – 2.0)."
              error={fieldErrors.promotion_weight}
            >
              <Input
                type="number"
                min="0.5"
                max="2"
                step="0.05"
                value={form.promotion_weight}
                onChange={(event) =>
                  setForm({ ...form, promotion_weight: event.target.value })
                }
              />
            </Field>

            <Field
              label="Status"
              hint={
                reviewer
                  ? 'Approved events appear in the mobile app.'
                  : 'Tier 1 submissions are always drafts.'
              }
            >
              <Select
                value={forcedEventStatus(profile) ?? form.status}
                disabled={Boolean(forcedEventStatus(profile))}
                onChange={(event) =>
                  setForm({ ...form, status: event.target.value as EventStatus })
                }
              >
                <option value="draft">Draft</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </Select>
            </Field>
          </div>

          <Field label="How to Get There" hint="Commute or driving instructions for tourists.">
            <Textarea
              rows={3}
              value={form.how_to_get_there}
              onChange={(event) =>
                setForm({ ...form, how_to_get_there: event.target.value })
              }
              placeholder="Ride a jeepney or UV Express bound for Angono from Shaw Blvd or Cubao…"
            />
          </Field>

          {canFeature ? (
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-forest focus:ring-forest"
                checked={form.is_featured}
                onChange={(event) =>
                  setForm({ ...form, is_featured: event.target.checked })
                }
              />
              Feature this event in the mobile app
            </label>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
