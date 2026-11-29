import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, RefreshCw } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  Select,
  StatCard,
  statusTone,
  Textarea,
} from '../../components/ui'
import type { WeddingOutletContext } from '../../layouts/WeddingLayout'
import { listStaff } from '../crm/service'
import {
  formatDateIST,
  formatDateTimeIST,
  fromDatetimeLocalIST,
  nowDatetimeLocalIST,
  toDatetimeLocalIST,
} from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR } from '../../lib/money'
import type {
  Award,
  Checkin,
  Incident,
  Quotation,
  Staff,
  TimelineEvent,
  UUID,
  Vendor,
  VendorSlot,
} from '../../types/domain'
import {
  checkInVendor,
  listAllQuotes,
  listAwards,
  listCheckins,
  listIncidents,
  listSlots,
  listTimeline,
  listVendors,
  saveIncident,
  saveTimeline,
  setExpectedArrival,
} from './service'

type PunctualityState =
  | { kind: 'arrived_on_time'; label: string }
  | { kind: 'arrived_late'; label: string }
  | { kind: 'arrived'; label: string }
  | { kind: 'late'; label: string }
  | { kind: 'expected'; label: string }
  | { kind: 'unscheduled'; label: string }

function getIstDateKey(isoDateTime: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(isoDateTime))
}

function getPunctuality(award: Award, checkin: Checkin | undefined, nowMs: number): PunctualityState {
  if (checkin) {
    if (!award.expected_arrival_at) return { kind: 'arrived', label: 'Arrived' }
    const diffMin = Math.round(
      (new Date(checkin.arrived_at).getTime() - new Date(award.expected_arrival_at).getTime()) / 60000,
    )
    if (diffMin <= 0) return { kind: 'arrived_on_time', label: 'Arrived on time' }
    return { kind: 'arrived_late', label: `Arrived late (+${diffMin}m)` }
  }
  if (!award.expected_arrival_at) return { kind: 'unscheduled', label: 'Unscheduled' }
  const diffMin = Math.round((nowMs - new Date(award.expected_arrival_at).getTime()) / 60000)
  if (diffMin > 0) return { kind: 'late', label: `LATE (+${diffMin}m overdue)` }
  return { kind: 'expected', label: 'Expected' }
}

export default function LivePage() {
  const { weddingId } = useParams()
  const outlet = useOutletContext<WeddingOutletContext | undefined>()

  const [timeline, setTimeline] = useState<TimelineEvent[]>([])
  const [awards, setAwards] = useState<Award[]>([])
  const [slots, setSlots] = useState<VendorSlot[]>([])
  const [quotes, setQuotes] = useState<Quotation[]>([])
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [checkins, setCheckins] = useState<Checkin[]>([])
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [staffList, setStaffList] = useState<Staff[]>([])

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('')
  const [autoPoll, setAutoPoll] = useState(true)

  const [dayFilter, setDayFilter] = useState<string>('all')

  const [editingEventId, setEditingEventId] = useState<UUID | null>(null)
  const [evTitle, setEvTitle] = useState('')
  const [evLocation, setEvLocation] = useState('')
  const [evScheduledLocal, setEvScheduledLocal] = useState(() => nowDatetimeLocalIST())
  const [evOwnerId, setEvOwnerId] = useState('')
  const [evStatus, setEvStatus] = useState<TimelineEvent['status']>('planned')
  const [evActualLocal, setEvActualLocal] = useState('')
  const [evNotes, setEvNotes] = useState('')
  const [savingEvent, setSavingEvent] = useState(false)

  const [arrivalDrafts, setArrivalDrafts] = useState<Record<string, string>>({})
  const [busyAwardId, setBusyAwardId] = useState<UUID | null>(null)

  const [incidentFilter, setIncidentFilter] = useState<'active' | 'all' | 'resolved'>('all')
  const [editingIncidentId, setEditingIncidentId] = useState<UUID | null>(null)
  const [incAwardId, setIncAwardId] = useState<string>('')
  const [incTitle, setIncTitle] = useState('')
  const [incDetail, setIncDetail] = useState('')
  const [incPriority, setIncPriority] = useState<Incident['priority']>('high')
  const [incStatus, setIncStatus] = useState<Incident['status']>('open')
  const [incOwnerId, setIncOwnerId] = useState('')
  const [incResolution, setIncResolution] = useState('')
  const [savingIncident, setSavingIncident] = useState(false)

  const [actionError, setActionError] = useState('')
  const [actionStatus, setActionStatus] = useState('')

  const loadAll = useCallback(async () => {
    if (!weddingId) return
    try {
      setLoadError('')
      const [tl, aw, sl, qu, ve, ch, inc, st] = await Promise.all([
        listTimeline(weddingId),
        listAwards(weddingId),
        listSlots(weddingId),
        listAllQuotes(weddingId),
        listVendors(),
        listCheckins(weddingId),
        listIncidents(weddingId),
        listStaff(),
      ])
      setTimeline(tl)
      setAwards(aw)
      setSlots(sl)
      setQuotes(qu)
      setVendors(ve)
      setCheckins(ch)
      setIncidents(inc)
      setStaffList(st)
      setLastSyncedAt(new Date().toISOString())

      const defaultOwner = outlet?.wedding.planner_id || st[0]?.id || ''
      setEvOwnerId((prev) => prev || defaultOwner)
      setIncOwnerId((prev) => prev || defaultOwner)
      setArrivalDrafts((prev) => {
        const next = { ...prev }
        for (const a of aw) {
          if (next[a.id] === undefined) {
            next[a.id] = toDatetimeLocalIST(a.expected_arrival_at)
          }
        }
        return next
      })
    } catch (err) {
      setLoadError(err instanceof AppError ? err.message : 'Unable to load live operations.')
    } finally {
      setLoading(false)
    }
  }, [weddingId, outlet?.wedding.planner_id])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  useEffect(() => {
    if (!autoPoll) return
    const timer = window.setInterval(() => {
      void loadAll()
    }, 15000)
    return () => window.clearInterval(timer)
  }, [autoPoll, loadAll])

  const staffById = useMemo(() => new Map(staffList.map((s) => [s.id, s.display_name])), [staffList])
  const slotById = useMemo(() => new Map(slots.map((s) => [s.id, s])), [slots])
  const quoteById = useMemo(() => new Map(quotes.map((q) => [q.id, q])), [quotes])
  const vendorById = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors])
  const checkinByAward = useMemo(() => new Map(checkins.map((c) => [c.award_id, c])), [checkins])

  const nowMs = Date.now()

  const dayTabs = useMemo(
    () => Array.from(new Set(timeline.map((ev) => getIstDateKey(ev.scheduled_at)))).sort(),
    [timeline],
  )

  const filteredTimeline = useMemo(() => {
    if (dayFilter === 'all') return timeline
    return timeline.filter((ev) => getIstDateKey(ev.scheduled_at) === dayFilter)
  }, [timeline, dayFilter])

  const filteredIncidents = useMemo(
    () =>
      incidents.filter((inc) => {
        if (incidentFilter === 'active') return inc.status !== 'resolved'
        if (incidentFilter === 'resolved') return inc.status === 'resolved'
        return true
      }),
    [incidents, incidentFilter],
  )

  const lateCount = useMemo(
    () => awards.filter((a) => getPunctuality(a, checkinByAward.get(a.id), nowMs).kind === 'late').length,
    [awards, checkinByAward, nowMs],
  )

  const openIncidentCount = useMemo(
    () => incidents.filter((i) => i.status !== 'resolved').length,
    [incidents],
  )

  const weddingConfirmed =
    outlet?.wedding.status === 'confirmed' || outlet?.wedding.status === 'completed'

  function startEditEvent(ev: TimelineEvent) {
    setEditingEventId(ev.id)
    setEvTitle(ev.title)
    setEvLocation(ev.location)
    setEvScheduledLocal(toDatetimeLocalIST(ev.scheduled_at))
    setEvOwnerId(ev.owner_id)
    setEvStatus(ev.status)
    setEvActualLocal(toDatetimeLocalIST(ev.actual_at))
    setEvNotes(ev.notes)
    setActionError('')
  }

  function resetEventForm() {
    setEditingEventId(null)
    setEvTitle('')
    setEvLocation('')
    setEvScheduledLocal(nowDatetimeLocalIST())
    setEvStatus('planned')
    setEvActualLocal('')
    setEvNotes('')
  }

  async function handleSaveEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      const scheduledIso = fromDatetimeLocalIST(evScheduledLocal)
      if (!scheduledIso) throw new AppError('VALIDATION', 'Enter a valid scheduled IST date and time.')
      const actualIso = evActualLocal ? fromDatetimeLocalIST(evActualLocal) : null

      setSavingEvent(true)
      await saveTimeline(weddingId, {
        id: editingEventId ?? undefined,
        title: evTitle.trim(),
        location: evLocation.trim(),
        scheduled_at: scheduledIso,
        owner_id: evOwnerId,
        status: evStatus,
        actual_at: actualIso,
        notes: evNotes.trim(),
      })
      resetEventForm()
      await loadAll()
      setActionStatus('Schedule event saved.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to save schedule event.')
    } finally {
      setSavingEvent(false)
    }
  }

  async function handleQuickEventStatus(ev: TimelineEvent, status: TimelineEvent['status']) {
    if (!weddingId) return
    setActionError('')
    try {
      await saveTimeline(weddingId, {
        id: ev.id,
        title: ev.title,
        location: ev.location,
        scheduled_at: ev.scheduled_at,
        owner_id: ev.owner_id,
        status,
        actual_at: status === 'done' ? ev.actual_at || new Date().toISOString() : ev.actual_at,
        notes: ev.notes,
      })
      await loadAll()
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to update event status.')
    }
  }

  async function handleSaveExpectedArrival(awardId: UUID) {
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      const raw = arrivalDrafts[awardId] ?? ''
      const iso = raw ? fromDatetimeLocalIST(raw) : null
      setBusyAwardId(awardId)
      await setExpectedArrival(weddingId, awardId, iso)
      await loadAll()
      setActionStatus('Expected vendor arrival updated.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to update expected arrival.')
    } finally {
      setBusyAwardId(null)
    }
  }

  async function handleCheckIn(awardId: UUID) {
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      setBusyAwardId(awardId)
      await checkInVendor(weddingId, awardId)
      await loadAll()
      setActionStatus('Vendor check-in recorded.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to check in vendor.')
    } finally {
      setBusyAwardId(null)
    }
  }

  function startEditIncident(inc: Incident) {
    setEditingIncidentId(inc.id)
    setIncAwardId(inc.award_id ?? '')
    setIncTitle(inc.title)
    setIncDetail(inc.detail)
    setIncPriority(inc.priority)
    setIncStatus(inc.status)
    setIncOwnerId(inc.owner_id)
    setIncResolution(inc.resolution ?? '')
    setActionError('')
  }

  function resetIncidentForm() {
    setEditingIncidentId(null)
    setIncAwardId('')
    setIncTitle('')
    setIncDetail('')
    setIncPriority('high')
    setIncStatus('open')
    setIncResolution('')
  }

  async function handleSaveIncident(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      setSavingIncident(true)
      await saveIncident(weddingId, {
        id: editingIncidentId ?? undefined,
        award_id: incAwardId || null,
        title: incTitle.trim(),
        detail: incDetail.trim(),
        priority: incPriority,
        status: incStatus,
        owner_id: incOwnerId,
        resolved_at: incStatus === 'resolved' ? new Date().toISOString() : null,
        resolution: incResolution.trim() || null,
      })
      resetIncidentForm()
      await loadAll()
      setActionStatus('Incident saved.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to save incident.')
    } finally {
      setSavingIncident(false)
    }
  }

  if (loading) return <LoadingSkeleton rows={5} label="Loading live operations" />
  if (loadError) {
    return (
      <ErrorState
        message={loadError}
        onRetry={() => {
          setLoading(true)
          void loadAll()
        }}
      />
    )
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#29211C]">Live Event Command</h2>
          <p className="text-sm text-[#615349]">
            Multi-day run sheet, vendor arrival tracking, automatic late detection, and incident resolution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#615349]">
          <label className="inline-flex items-center gap-1.5 font-medium text-[#29211C]">
            <input
              type="checkbox"
              checked={autoPoll}
              onChange={(e) => setAutoPoll(e.target.checked)}
              className="h-4 w-4 accent-[#6F4E37]"
            />
            15s live refresh
          </label>
          <Button variant="secondary" size="sm" onClick={() => void loadAll()}>
            <RefreshCw size={13} /> Refresh
          </Button>
          {lastSyncedAt && <span>Synced {formatDateTimeIST(lastSyncedAt)}</span>}
        </div>
      </div>

      {!weddingConfirmed && (
        <AlertBanner tone="warning">
          Wedding is currently <strong>{outlet?.wedding.status}</strong>. You can draft the multi-day run sheet now;
          live vendor check-ins unlock once the wedding is confirmed.{' '}
          <Link to={`/weddings/${weddingId}`} className="font-semibold text-[#6F4E37] underline">
            Go to confirmation →
          </Link>
        </AlertBanner>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Schedule Events"
          value={timeline.length}
          subtext={`${timeline.filter((e) => e.status === 'done').length} done · ${timeline.filter((e) => e.status === 'delayed').length} delayed`}
        />
        <StatCard
          label="Vendor Arrivals"
          value={`${checkins.length} / ${awards.length}`}
          subtext="Checked in on site"
        />
        <StatCard
          label="Late Vendors"
          value={lateCount}
          tone={lateCount > 0 ? 'alert' : 'default'}
          subtext="Expected time passed without check-in"
        />
        <StatCard
          label="Open Incidents"
          value={openIncidentCount}
          tone={openIncidentCount > 0 ? 'lavender' : 'default'}
          subtext={`${incidents.length} total logged`}
        />
      </div>

      {actionError && <AlertBanner tone="danger">{actionError}</AlertBanner>}
      {actionStatus && <AlertBanner tone="success">{actionStatus}</AlertBanner>}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Multi-day Run Sheet */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardHeader title="Multi-Day Schedule" />
            {dayTabs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant={dayFilter === 'all' ? 'primary' : 'secondary'}
                  onClick={() => setDayFilter('all')}
                >
                  All days
                </Button>
                {dayTabs.map((day, i) => (
                  <Button
                    key={day}
                    size="sm"
                    variant={dayFilter === day ? 'primary' : 'secondary'}
                    onClick={() => setDayFilter(day)}
                  >
                    Day {i + 1} ({formatDateIST(day)})
                  </Button>
                ))}
              </div>
            )}
          </div>

          {filteredTimeline.length === 0 ? (
            <EmptyState
              title="No events scheduled yet"
              description="Add schedule events below to build the multi-day wedding run sheet."
            />
          ) : (
            <div className="divide-y divide-[#E5E4E2]">
              {filteredTimeline.map((ev) => {
                const isOverdue = ev.status === 'planned' && new Date(ev.scheduled_at).getTime() < nowMs
                return (
                  <div key={ev.id} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-[#615349]">
                          {formatDateTimeIST(ev.scheduled_at)} · {ev.location}
                        </div>
                        <div className="font-semibold text-[#29211C]">{ev.title}</div>
                        <div className="text-xs text-[#615349]">
                          Owner: {staffById.get(ev.owner_id) ?? 'Staff'}
                          {ev.actual_at ? ` · Actual: ${formatDateTimeIST(ev.actual_at)}` : ''}
                        </div>
                      </div>
                      <Badge tone={isOverdue ? 'danger' : statusTone(ev.status)}>
                        {isOverdue ? 'overdue' : ev.status}
                      </Badge>
                    </div>

                    {ev.notes && <p className="text-xs text-[#615349]">{ev.notes}</p>}

                    <div className="flex flex-wrap gap-1.5">
                      {ev.status !== 'running' && ev.status !== 'done' && (
                        <Button variant="lavender" size="sm" onClick={() => void handleQuickEventStatus(ev, 'running')}>
                          Start
                        </Button>
                      )}
                      {ev.status !== 'done' && (
                        <Button size="sm" onClick={() => void handleQuickEventStatus(ev, 'done')}>
                          Mark done
                        </Button>
                      )}
                      {ev.status !== 'delayed' && ev.status !== 'done' && (
                        <Button variant="danger" size="sm" onClick={() => void handleQuickEventStatus(ev, 'delayed')}>
                          Mark delayed
                        </Button>
                      )}
                      <Button variant="secondary" size="sm" onClick={() => startEditEvent(ev)}>
                        Edit
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <form className="grid gap-3 border-t border-[#E5E4E2] pt-4 sm:grid-cols-2" onSubmit={handleSaveEvent}>
            <div className="col-span-full flex items-center justify-between gap-2">
              <h3 className="font-editorial text-lg font-semibold">
                {editingEventId ? 'Edit schedule event' : 'Add schedule event'}
              </h3>
              {editingEventId && (
                <Button variant="ghost" size="sm" onClick={resetEventForm}>
                  Cancel edit
                </Button>
              )}
            </div>

            <Field label="Event title *">
              <Input
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="e.g. Baraat & DJ Soundcheck"
              />
            </Field>

            <Field label="Location / venue zone *">
              <Input
                required
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                placeholder="e.g. Amber Courtyard"
              />
            </Field>

            <Field label="Scheduled time (IST) *">
              <Input
                required
                type="datetime-local"
                value={evScheduledLocal}
                onChange={(e) => setEvScheduledLocal(e.target.value)}
              />
            </Field>

            <Field label="Responsible planner *">
              <Select required value={evOwnerId} onChange={(e) => setEvOwnerId(e.target.value)}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>{s.display_name}</option>
                ))}
              </Select>
            </Field>

            <Field label="Status">
              <Select
                value={evStatus}
                onChange={(e) => setEvStatus(e.target.value as TimelineEvent['status'])}
              >
                <option value="planned">Planned</option>
                <option value="running">Running</option>
                <option value="done">Done</option>
                <option value="delayed">Delayed</option>
              </Select>
            </Field>

            <Field label="Actual time (IST, optional)">
              <Input
                type="datetime-local"
                value={evActualLocal}
                onChange={(e) => setEvActualLocal(e.target.value)}
              />
            </Field>

            <Field label="Notes" className="sm:col-span-2">
              <Input
                value={evNotes}
                onChange={(e) => setEvNotes(e.target.value)}
                placeholder="Cues, technical requirements, standby notes…"
              />
            </Field>

            <div className="col-span-full">
              <Button type="submit" disabled={savingEvent}>
                {savingEvent ? 'Saving…' : editingEventId ? 'Update event' : 'Add event'}
              </Button>
            </div>
          </form>
        </Card>

        {/* Vendor Arrivals & Late Detection */}
        <Card className="space-y-4">
          <CardHeader title="Vendor Arrivals & Check-Ins" subtitle="Server-timestamped check-ins with automatic late detection" />

          {awards.length === 0 ? (
            <EmptyState
              title="No awarded vendors yet"
              description="Select a winning quotation in Vendors to track arrival punctuality here."
              action={
                <Link to={`/weddings/${weddingId}/vendors`} className="text-sm font-semibold text-[#6F4E37] no-underline hover:underline">
                  Open Vendor sourcing →
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-[#E5E4E2]">
              {awards.map((award) => {
                const slot = slotById.get(award.slot_id)
                const quote = quoteById.get(award.quote_id)
                const vendor = quote ? vendorById.get(quote.vendor_id) : undefined
                const checkin = checkinByAward.get(award.id)
                const punctuality = getPunctuality(award, checkin, nowMs)
                const isBusy = busyAwardId === award.id

                return (
                  <div key={award.id} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">
                          {slot?.label ?? 'Vendor slot'}
                        </div>
                        <div className="font-semibold text-[#29211C]">
                          {vendor?.name ?? 'Awarded vendor'} ·{' '}
                          <span className="font-normal text-sm tabular-nums">{formatINR(award.agreed_paise)}</span>
                        </div>
                        {vendor?.phone && <div className="text-xs text-[#615349]">{vendor.phone}</div>}
                      </div>

                      <Badge tone={statusTone(punctuality.kind)}>
                        {punctuality.kind === 'late' ? (
                          <AlertTriangle size={12} />
                        ) : punctuality.kind.startsWith('arrived') ? (
                          <CheckCircle2 size={12} />
                        ) : (
                          <Clock size={12} />
                        )}
                        {punctuality.label}
                      </Badge>
                    </div>

                    <div className="text-xs text-[#615349] space-y-0.5">
                      <div>Expected arrival: {formatDateTimeIST(award.expected_arrival_at)}</div>
                      {checkin && (
                        <div>
                          Checked in: {formatDateTimeIST(checkin.arrived_at)} by{' '}
                          {staffById.get(checkin.recorded_by) ?? 'Staff'}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-end gap-2 pt-1">
                      <Field label="Scheduled arrival (IST)" className="min-w-[200px]">
                        <Input
                          type="datetime-local"
                          disabled={isBusy}
                          value={arrivalDrafts[award.id] ?? ''}
                          onChange={(e) =>
                            setArrivalDrafts((prev) => ({ ...prev, [award.id]: e.target.value }))
                          }
                        />
                      </Field>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleSaveExpectedArrival(award.id)}
                      >
                        Set arrival time
                      </Button>

                      {!checkin && (
                        <Button
                          size="sm"
                          disabled={isBusy || !weddingConfirmed}
                          onClick={() => void handleCheckIn(award.id)}
                        >
                          {isBusy ? 'Checking in…' : 'Check in vendor'}
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Incident Board */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardHeader
            title="Incident Board"
            subtitle="Log live escalations with priority, owner, and resolution"
          />
          <div className="flex gap-1.5">
            {(['all', 'active', 'resolved'] as const).map((mode) => (
              <Button
                key={mode}
                size="sm"
                variant={incidentFilter === mode ? 'primary' : 'secondary'}
                onClick={() => setIncidentFilter(mode)}
              >
                {mode === 'all' ? 'All' : mode === 'active' ? 'Open / Active' : 'Resolved'}
              </Button>
            ))}
          </div>
        </div>

        {filteredIncidents.length === 0 ? (
          <EmptyState
            title="No incidents in this view"
            description="All operations are clear, or adjust your filter above."
          />
        ) : (
          <DataTable headers={['Priority', 'Incident', 'Vendor / Slot', 'Owner', 'Status & Resolution', 'Action']}>
            {filteredIncidents.map((inc) => {
              const award = inc.award_id ? awards.find((a) => a.id === inc.award_id) : undefined
              const slot = award ? slotById.get(award.slot_id) : undefined
              const quote = award ? quoteById.get(award.quote_id) : undefined
              const vendor = quote ? vendorById.get(quote.vendor_id) : undefined

              return (
                <tr key={inc.id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(inc.priority)}>{inc.priority}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#29211C]">{inc.title}</div>
                    <div className="text-xs text-[#615349]">{inc.detail}</div>
                    <div className="text-[11px] text-[#7D6E64]">{formatDateTimeIST(inc.created_at)}</div>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {vendor ? `${vendor.name} (${slot?.label ?? ''})` : 'General / Operations'}
                  </td>
                  <td className="px-4 py-3 text-sm">{staffById.get(inc.owner_id) ?? 'Staff'}</td>
                  <td className="px-4 py-3 text-sm">
                    <Badge tone={statusTone(inc.status)}>{inc.status.replace('_', ' ')}</Badge>
                    {inc.resolution && <div className="mt-1 text-xs text-[#615349]">{inc.resolution}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <Button variant="secondary" size="sm" onClick={() => startEditIncident(inc)}>
                      {inc.status === 'resolved' ? 'View / Edit' : 'Update / Resolve'}
                    </Button>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        )}

        <form className="grid gap-4 border-t border-[#E5E4E2] pt-4 sm:grid-cols-2" onSubmit={handleSaveIncident}>
          <div className="col-span-full flex items-center justify-between gap-2">
            <h3 className="font-editorial text-lg font-semibold">
              {editingIncidentId ? 'Update / resolve incident' : 'Report new incident'}
            </h3>
            {editingIncidentId && (
              <Button variant="ghost" size="sm" onClick={resetIncidentForm}>
                Cancel edit
              </Button>
            )}
          </div>

          <Field label="Incident title *">
            <Input
              required
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="e.g. DJ setup delayed at courtyard"
            />
          </Field>

          <Field label={`Linked awarded vendor (optional${editingIncidentId ? ', locked on edit' : ''})`}>
            <Select
              disabled={Boolean(editingIncidentId)}
              value={incAwardId}
              onChange={(e) => setIncAwardId(e.target.value)}
            >
              <option value="">General wedding operations</option>
              {awards.map((a) => {
                const slot = slotById.get(a.slot_id)
                const quote = quoteById.get(a.quote_id)
                const vendor = quote ? vendorById.get(quote.vendor_id) : undefined
                return (
                  <option key={a.id} value={a.id}>
                    {vendor?.name ?? 'Vendor'} — {slot?.label ?? 'Slot'}
                  </option>
                )
              })}
            </Select>
          </Field>

          <Field label="Priority *">
            <Select value={incPriority} onChange={(e) => setIncPriority(e.target.value as Incident['priority'])}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </Select>
          </Field>

          <Field label="Responsible planner *">
            <Select required value={incOwnerId} onChange={(e) => setIncOwnerId(e.target.value)}>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>{s.display_name}</option>
              ))}
            </Select>
          </Field>

          <Field label="Status *">
            <Select value={incStatus} onChange={(e) => setIncStatus(e.target.value as Incident['status'])}>
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
            </Select>
          </Field>

          <Field label="Detail *" className="sm:col-span-2">
            <Textarea
              required
              rows={2}
              value={incDetail}
              onChange={(e) => setIncDetail(e.target.value)}
              placeholder="Describe impact, location, and immediate escalation need…"
            />
          </Field>

          {incStatus === 'resolved' && (
            <Field label="Resolution summary *" className="sm:col-span-2">
              <Textarea
                required
                rows={2}
                value={incResolution}
                onChange={(e) => setIncResolution(e.target.value)}
                placeholder="How was the issue resolved and verified?"
              />
            </Field>
          )}

          <div className="col-span-full">
            <Button type="submit" disabled={savingIncident}>
              {savingIncident ? 'Saving…' : editingIncidentId ? 'Save incident update' : 'Log incident'}
            </Button>
          </div>
        </form>
      </Card>
    </section>
  )
}
