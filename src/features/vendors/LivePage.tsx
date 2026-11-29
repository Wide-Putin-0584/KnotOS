import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, RefreshCw } from 'lucide-react'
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
    if (!award.expected_arrival_at) {
      return { kind: 'arrived', label: 'Arrived' }
    }
    const diffMin = Math.round(
      (new Date(checkin.arrived_at).getTime() - new Date(award.expected_arrival_at).getTime()) / 60000,
    )
    if (diffMin <= 0) {
      return { kind: 'arrived_on_time', label: 'Arrived on time' }
    }
    return { kind: 'arrived_late', label: `Arrived late (+${diffMin}m)` }
  }

  if (!award.expected_arrival_at) {
    return { kind: 'unscheduled', label: 'Unscheduled' }
  }

  const diffMin = Math.round((nowMs - new Date(award.expected_arrival_at).getTime()) / 60000)
  if (diffMin > 0) {
    return { kind: 'late', label: `LATE (+${diffMin}m overdue)` }
  }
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

  // Day filter
  const [dayFilter, setDayFilter] = useState<string>('all')

  // Timeline event form state
  const [editingEventId, setEditingEventId] = useState<UUID | null>(null)
  const [evTitle, setEvTitle] = useState('')
  const [evLocation, setEvLocation] = useState('')
  const [evScheduledLocal, setEvScheduledLocal] = useState(() => nowDatetimeLocalIST())
  const [evOwnerId, setEvOwnerId] = useState('')
  const [evStatus, setEvStatus] = useState<TimelineEvent['status']>('planned')
  const [evActualLocal, setEvActualLocal] = useState('')
  const [evNotes, setEvNotes] = useState('')
  const [savingEvent, setSavingEvent] = useState(false)

  // Expected arrival editor map
  const [arrivalDrafts, setArrivalDrafts] = useState<Record<string, string>>({})
  const [busyAwardId, setBusyAwardId] = useState<UUID | null>(null)

  // Incident form & filter state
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

  // 15-second live polling per ARCHITECTURE.md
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

  const dayTabs = useMemo(() => {
    const keys = Array.from(new Set(timeline.map((ev) => getIstDateKey(ev.scheduled_at)))).sort()
    return keys
  }, [timeline])

  const filteredTimeline = useMemo(() => {
    if (dayFilter === 'all') return timeline
    return timeline.filter((ev) => getIstDateKey(ev.scheduled_at) === dayFilter)
  }, [timeline, dayFilter])

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (incidentFilter === 'active') return inc.status !== 'resolved'
      if (incidentFilter === 'resolved') return inc.status === 'resolved'
      return true
    })
  }, [incidents, incidentFilter])

  const lateCount = useMemo(
    () =>
      awards.filter((a) => {
        const p = getPunctuality(a, checkinByAward.get(a.id), nowMs)
        return p.kind === 'late'
      }).length,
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

  if (loading) {
    return (
      <section className="card">
        <p>Loading live wedding operations…</p>
      </section>
    )
  }

  if (loadError) {
    return (
      <section className="card space-y-3">
        <p role="alert" className="text-red-700">{loadError}</p>
        <button type="button" onClick={() => { setLoading(true); void loadAll() }}>
          Retry
        </button>
      </section>
    )
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>Live event operations</h1>
          <p className="text-sm opacity-75">
            Multi-day run sheet, vendor arrival tracking, automatic late detection, and incident resolution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={autoPoll}
              onChange={(e) => setAutoPoll(e.target.checked)}
            />
            15s live refresh
          </label>
          <button type="button" onClick={() => void loadAll()} className="inline-flex items-center gap-1.5">
            <RefreshCw size={14} /> Refresh
          </button>
          {lastSyncedAt && (
            <span className="opacity-70">Synced {formatDateTimeIST(lastSyncedAt)}</span>
          )}
        </div>
      </header>

      {!weddingConfirmed && (
        <div role="status" className="card border-amber-600/30 bg-amber-50/70 text-sm">
          Wedding is currently <strong>{outlet?.wedding.status}</strong>. You can draft the multi-day run sheet now;
          live vendor check-ins unlock once the wedding is confirmed.{' '}
          <Link to={`/weddings/${weddingId}`}>Go to confirmation →</Link>
        </div>
      )}

      {/* Live KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card">
          <div className="text-xs uppercase opacity-70">Schedule events</div>
          <div className="mt-1 text-2xl font-semibold">{timeline.length}</div>
          <p className="text-xs opacity-75">
            {timeline.filter((e) => e.status === 'done').length} done ·{' '}
            {timeline.filter((e) => e.status === 'delayed').length} delayed
          </p>
        </div>
        <div className="card">
          <div className="text-xs uppercase opacity-70">Vendor arrivals</div>
          <div className="mt-1 text-2xl font-semibold">
            {checkins.length} / {awards.length}
          </div>
          <p className="text-xs opacity-75">Checked in on site</p>
        </div>
        <div className={`card ${lateCount > 0 ? 'border-red-700/40 bg-red-50/60' : ''}`}>
          <div className="text-xs uppercase opacity-70">Late vendors</div>
          <div className={`mt-1 text-2xl font-semibold ${lateCount > 0 ? 'text-red-800' : ''}`}>
            {lateCount}
          </div>
          <p className="text-xs opacity-75">Expected time passed without check-in</p>
        </div>
        <div className={`card ${openIncidentCount > 0 ? 'border-amber-700/40 bg-amber-50/60' : ''}`}>
          <div className="text-xs uppercase opacity-70">Open incidents</div>
          <div className="mt-1 text-2xl font-semibold">{openIncidentCount}</div>
          <p className="text-xs opacity-75">{incidents.length} total logged</p>
        </div>
      </div>

      {actionError && <p role="alert" className="card border-red-700/30 bg-red-50 text-sm text-red-800">{actionError}</p>}
      {actionStatus && <p role="status" className="card border-emerald-700/30 bg-emerald-50 text-sm text-emerald-900">{actionStatus}</p>}

      {/* Multi-day timeline + Vendor Arrivals */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Multi-day Run Sheet */}
        <article className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Multi-day schedule</h2>
            {dayTabs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setDayFilter('all')}
                  className={dayFilter === 'all' ? '' : 'opacity-70'}
                >
                  All days
                </button>
                {dayTabs.map((day, i) => (
                  <button
                    type="button"
                    key={day}
                    onClick={() => setDayFilter(day)}
                    className={dayFilter === day ? '' : 'opacity-70'}
                  >
                    Day {i + 1} ({formatDateIST(day)})
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredTimeline.length === 0 ? (
            <p className="text-sm opacity-75">No events scheduled yet. Add events below.</p>
          ) : (
            <div className="divide-y">
              {filteredTimeline.map((ev) => {
                const isOverdue =
                  ev.status === 'planned' && new Date(ev.scheduled_at).getTime() < nowMs
                return (
                  <div key={ev.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs opacity-75">
                          {formatDateTimeIST(ev.scheduled_at)} · {ev.location}
                        </div>
                        <div className="font-semibold">{ev.title}</div>
                        <div className="text-xs opacity-80">
                          Owner: {staffById.get(ev.owner_id) ?? 'Staff'}
                          {ev.actual_at ? ` · Actual: ${formatDateTimeIST(ev.actual_at)}` : ''}
                        </div>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium uppercase ${
                          ev.status === 'done'
                            ? 'bg-emerald-100 text-emerald-900'
                            : ev.status === 'running'
                              ? 'bg-sky-100 text-sky-900'
                              : ev.status === 'delayed' || isOverdue
                                ? 'bg-red-100 text-red-900'
                                : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {isOverdue ? 'overdue' : ev.status}
                      </span>
                    </div>

                    {ev.notes && <p className="text-xs opacity-80">{ev.notes}</p>}

                    <div className="flex flex-wrap gap-2 text-xs">
                      {ev.status !== 'running' && ev.status !== 'done' && (
                        <button type="button" onClick={() => void handleQuickEventStatus(ev, 'running')}>
                          Start
                        </button>
                      )}
                      {ev.status !== 'done' && (
                        <button type="button" onClick={() => void handleQuickEventStatus(ev, 'done')}>
                          Mark done
                        </button>
                      )}
                      {ev.status !== 'delayed' && ev.status !== 'done' && (
                        <button type="button" onClick={() => void handleQuickEventStatus(ev, 'delayed')}>
                          Mark delayed
                        </button>
                      )}
                      <button type="button" onClick={() => startEditEvent(ev)}>
                        Edit
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Add / Edit Timeline Event */}
          <form className="grid gap-3 border-t pt-4 sm:grid-cols-2" onSubmit={handleSaveEvent}>
            <div className="col-span-full flex items-center justify-between gap-2">
              <h3 className="text-base">{editingEventId ? 'Edit schedule event' : 'Add schedule event'}</h3>
              {editingEventId && (
                <button type="button" onClick={resetEventForm}>Cancel edit</button>
              )}
            </div>

            <label>
              Event title *
              <input
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="e.g. Baraat & DJ Soundcheck"
              />
            </label>

            <label>
              Location / venue zone *
              <input
                required
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                placeholder="e.g. Amber Courtyard"
              />
            </label>

            <label>
              Scheduled time (IST) *
              <input
                required
                type="datetime-local"
                value={evScheduledLocal}
                onChange={(e) => setEvScheduledLocal(e.target.value)}
              />
            </label>

            <label>
              Responsible planner *
              <select required value={evOwnerId} onChange={(e) => setEvOwnerId(e.target.value)}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>{s.display_name}</option>
                ))}
              </select>
            </label>

            <label>
              Status
              <select
                value={evStatus}
                onChange={(e) => setEvStatus(e.target.value as TimelineEvent['status'])}
              >
                <option value="planned">Planned</option>
                <option value="running">Running</option>
                <option value="done">Done</option>
                <option value="delayed">Delayed</option>
              </select>
            </label>

            <label>
              Actual time (IST, optional)
              <input
                type="datetime-local"
                value={evActualLocal}
                onChange={(e) => setEvActualLocal(e.target.value)}
              />
            </label>

            <label className="sm:col-span-2">
              Notes
              <input
                value={evNotes}
                onChange={(e) => setEvNotes(e.target.value)}
                placeholder="Cues, technical requirements, standby notes…"
              />
            </label>

            <div className="col-span-full">
              <button type="submit" disabled={savingEvent}>
                {savingEvent ? 'Saving…' : editingEventId ? 'Update event' : 'Add event'}
              </button>
            </div>
          </form>
        </article>

        {/* Vendor Arrivals & Late Detection */}
        <article className="card space-y-4">
          <h2>Vendor arrivals & check-ins</h2>

          {awards.length === 0 ? (
            <p className="text-sm opacity-75">
              No awarded vendors yet. Select a winning quotation in{' '}
              <Link to={`/weddings/${weddingId}/vendors`}>Vendor sourcing →</Link>
            </p>
          ) : (
            <div className="divide-y">
              {awards.map((award) => {
                const slot = slotById.get(award.slot_id)
                const quote = quoteById.get(award.quote_id)
                const vendor = quote ? vendorById.get(quote.vendor_id) : undefined
                const checkin = checkinByAward.get(award.id)
                const punctuality = getPunctuality(award, checkin, nowMs)
                const isBusy = busyAwardId === award.id

                return (
                  <div key={award.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs uppercase opacity-70">{slot?.label ?? 'Vendor slot'}</div>
                        <div className="font-semibold">
                          {vendor?.name ?? 'Awarded vendor'} ·{' '}
                          <span className="font-normal text-sm">{formatINR(award.agreed_paise)}</span>
                        </div>
                        {vendor?.phone && <div className="text-xs opacity-75">{vendor.phone}</div>}
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${
                          punctuality.kind === 'arrived_on_time' || punctuality.kind === 'arrived'
                            ? 'bg-emerald-100 text-emerald-900'
                            : punctuality.kind === 'arrived_late'
                              ? 'bg-amber-100 text-amber-900'
                              : punctuality.kind === 'late'
                                ? 'bg-red-100 text-red-900'
                                : punctuality.kind === 'expected'
                                  ? 'bg-sky-100 text-sky-900'
                                  : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {punctuality.kind === 'late' ? <AlertTriangle size={12} /> : punctuality.kind.startsWith('arrived') ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                        {punctuality.label}
                      </span>
                    </div>

                    <div className="text-xs opacity-80 space-y-0.5">
                      <div>Expected arrival: {formatDateTimeIST(award.expected_arrival_at)}</div>
                      {checkin && (
                        <div>
                          Checked in: {formatDateTimeIST(checkin.arrived_at)} by{' '}
                          {staffById.get(checkin.recorded_by) ?? 'Staff'}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-end gap-2 pt-1">
                      <label className="text-xs">
                        Scheduled arrival (IST)
                        <input
                          type="datetime-local"
                          disabled={isBusy}
                          value={arrivalDrafts[award.id] ?? ''}
                          onChange={(e) =>
                            setArrivalDrafts((prev) => ({ ...prev, [award.id]: e.target.value }))
                          }
                        />
                      </label>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveExpectedArrival(award.id)}
                      >
                        Set arrival time
                      </button>

                      {!checkin && (
                        <button
                          type="button"
                          disabled={isBusy || !weddingConfirmed}
                          onClick={() => void handleCheckIn(award.id)}
                        >
                          {isBusy ? 'Checking in…' : 'Check in vendor'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </article>
      </div>

      {/* Incident Reporting & Resolution */}
      <article className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Incident board</h2>
            <p className="text-xs opacity-75">Log live escalations with priority, owner, and resolution.</p>
          </div>
          <div className="flex gap-2 text-xs">
            {(['all', 'active', 'resolved'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setIncidentFilter(mode)}
                className={incidentFilter === mode ? '' : 'opacity-70'}
              >
                {mode === 'all' ? 'All' : mode === 'active' ? 'Open / Active' : 'Resolved'}
              </button>
            ))}
          </div>
        </div>

        {filteredIncidents.length === 0 ? (
          <p className="text-sm opacity-75">No incidents in this view.</p>
        ) : (
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Priority</th>
                  <th>Incident</th>
                  <th>Vendor / Slot</th>
                  <th>Owner</th>
                  <th>Status & resolution</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredIncidents.map((inc) => {
                  const award = inc.award_id ? awards.find((a) => a.id === inc.award_id) : undefined
                  const slot = award ? slotById.get(award.slot_id) : undefined
                  const quote = award ? quoteById.get(award.quote_id) : undefined
                  const vendor = quote ? vendorById.get(quote.vendor_id) : undefined

                  return (
                    <tr key={inc.id}>
                      <td>
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-medium uppercase ${
                            inc.priority === 'critical'
                              ? 'bg-red-100 text-red-900'
                              : inc.priority === 'high'
                                ? 'bg-amber-100 text-amber-900'
                                : inc.priority === 'medium'
                                  ? 'bg-sky-100 text-sky-900'
                                  : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {inc.priority}
                        </span>
                      </td>
                      <td>
                        <div className="font-medium">{inc.title}</div>
                        <div className="text-xs opacity-80">{inc.detail}</div>
                        <div className="text-[11px] opacity-60">{formatDateTimeIST(inc.created_at)}</div>
                      </td>
                      <td className="text-sm">
                        {vendor ? `${vendor.name} (${slot?.label ?? ''})` : 'General / Operations'}
                      </td>
                      <td className="text-sm">{staffById.get(inc.owner_id) ?? 'Staff'}</td>
                      <td className="text-sm">
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-medium uppercase ${
                            inc.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-900'
                              : inc.status === 'in_progress'
                                ? 'bg-sky-100 text-sky-900'
                                : 'bg-red-100 text-red-900'
                          }`}
                        >
                          {inc.status.replace('_', ' ')}
                        </span>
                        {inc.resolution && (
                          <div className="mt-1 text-xs opacity-85">{inc.resolution}</div>
                        )}
                      </td>
                      <td>
                        <button type="button" onClick={() => startEditIncident(inc)}>
                          {inc.status === 'resolved' ? 'View / Edit' : 'Update / Resolve'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <form className="grid gap-4 border-t pt-4 sm:grid-cols-2" onSubmit={handleSaveIncident}>
          <div className="col-span-full flex items-center justify-between gap-2">
            <h3>{editingIncidentId ? 'Update / resolve incident' : 'Report new incident'}</h3>
            {editingIncidentId && (
              <button type="button" onClick={resetIncidentForm}>Cancel edit</button>
            )}
          </div>

          <label>
            Incident title *
            <input
              required
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="e.g. DJ setup delayed at courtyard"
            />
          </label>

          <label>
            Linked awarded vendor (optional{editingIncidentId ? ', locked on edit' : ''})
            <select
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
            </select>
          </label>

          <label>
            Priority *
            <select
              value={incPriority}
              onChange={(e) => setIncPriority(e.target.value as Incident['priority'])}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </label>

          <label>
            Responsible planner *
            <select required value={incOwnerId} onChange={(e) => setIncOwnerId(e.target.value)}>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>{s.display_name}</option>
              ))}
            </select>
          </label>

          <label>
            Status *
            <select
              value={incStatus}
              onChange={(e) => setIncStatus(e.target.value as Incident['status'])}
            >
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </label>

          <label className="sm:col-span-2">
            Detail *
            <textarea
              required
              rows={2}
              value={incDetail}
              onChange={(e) => setIncDetail(e.target.value)}
              placeholder="Describe impact, location, and immediate escalation need…"
            />
          </label>

          {incStatus === 'resolved' && (
            <label className="sm:col-span-2">
              Resolution summary *
              <textarea
                required
                rows={2}
                value={incResolution}
                onChange={(e) => setIncResolution(e.target.value)}
                placeholder="How was the issue resolved and verified?"
              />
            </label>
          )}

          <div className="col-span-full">
            <button type="submit" disabled={savingIncident}>
              {savingIncident ? 'Saving…' : editingIncidentId ? 'Save incident update' : 'Log incident'}
            </button>
          </div>
        </form>
      </article>
    </section>
  )
}
