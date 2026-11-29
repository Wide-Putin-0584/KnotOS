import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Search, Users } from 'lucide-react'
import {
  Badge,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
  StatCard,
  statusTone,
} from '../../components/ui'
import { loadAgencySnapshot, type DashboardSnapshot } from '../dashboard/service'
import { formatDateIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'

export default function GlobalGuestsPage() {
  const [snap, setSnap] = useState<DashboardSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [weddingFilter, setWeddingFilter] = useState('all')
  const [rsvpFilter, setRsvpFilter] = useState('all')

  const reload = useCallback(async () => {
    try {
      setError('')
      setSnap(await loadAgencySnapshot())
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to load guest directory.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const weddingById = useMemo(
    () => new Map((snap?.weddings ?? []).map((w) => [w.id, w])),
    [snap?.weddings],
  )

  const filteredGuests = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (snap?.guests ?? []).filter((g) => {
      if (weddingFilter !== 'all' && g.wedding_id !== weddingFilter) return false
      if (rsvpFilter !== 'all' && g.rsvp !== rsvpFilter) return false
      if (!q) return true
      const couple = weddingById.get(g.wedding_id)?.couple_name ?? ''
      return (
        g.name.toLowerCase().includes(q) ||
        couple.toLowerCase().includes(q) ||
        (g.meal_preference ?? '').toLowerCase().includes(q)
      )
    })
  }, [snap?.guests, weddingFilter, rsvpFilter, query, weddingById])

  if (loading) return <LoadingSkeleton rows={5} label="Loading guests across weddings" />
  if (error || !snap) return <ErrorState message={error || 'Guest directory unavailable.'} onRetry={() => void reload()} />

  const pendingInvited = snap.guests
    .filter((g) => g.rsvp === 'pending')
    .reduce((s, g) => s + g.party_size, 0)
  const declinedInvited = snap.guests
    .filter((g) => g.rsvp === 'declined')
    .reduce((s, g) => s + g.party_size, 0)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Guest Operations"
        title="Guests & RSVP Directory"
        subtitle="Track household invitations across weddings and open any wedding workspace to add guests or issue RSVP links."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Invited"
          value={snap.metrics.totalGuestsInvited}
          subtext={`${snap.guests.length} households`}
          icon={<Users size={19} />}
        />
        <StatCard
          label="Confirmed Attending"
          value={snap.metrics.totalGuestsConfirmed}
          pill="Accepted"
          subtext="Verified party headcount"
        />
        <StatCard
          label="Pending Response"
          value={pendingInvited}
          subtext="Awaiting RSVP link response"
        />
        <StatCard
          label="Declined"
          value={declinedInvited}
          subtext="Confirmed unable to attend"
        />
      </div>

      {/* Wedding Guest Workspaces */}
      <Card className="space-y-4">
        <CardHeader
          title="Wedding Guest Lists"
          subtitle="Open a wedding's guest manager to add households, record RSVPs, or copy public invite links"
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {snap.weddings.map((w) => {
            const wGuests = snap.guests.filter((g) => g.wedding_id === w.id)
            const invited = wGuests.reduce((s, g) => s + g.party_size, 0)
            const confirmed = wGuests.reduce((s, g) => s + g.attending_count, 0)
            return (
              <Link
                key={w.id}
                to={`/weddings/${w.id}/guests`}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4 no-underline transition hover:border-[#6F4E37]/45 hover:bg-white"
              >
                <div className="min-w-0">
                  <div className="truncate font-editorial text-base font-semibold text-[#29211C]">
                    {w.couple_name}
                  </div>
                  <div className="text-xs text-[#615349]">
                    {formatDateIST(w.start_date)} · {invited} invited · {confirmed} confirmed
                  </div>
                </div>
                <ArrowUpRight size={16} className="shrink-0 text-[#6F4E37]" />
              </Link>
            )
          })}
        </div>
      </Card>

      {/* Cross-wedding Guest Search Table */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <CardHeader title="All Households" subtitle="Filter across weddings and RSVP states" />
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Search household">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-3 text-[#615349]" />
                <Input
                  type="search"
                  className="pl-8"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Guest, couple, meal…"
                />
              </div>
            </Field>
            <Field label="Wedding">
              <Select value={weddingFilter} onChange={(e) => setWeddingFilter(e.target.value)}>
                <option value="all">All weddings</option>
                {snap.weddings.map((w) => (
                  <option key={w.id} value={w.id}>{w.couple_name}</option>
                ))}
              </Select>
            </Field>
            <Field label="RSVP">
              <Select value={rsvpFilter} onChange={(e) => setRsvpFilter(e.target.value)}>
                <option value="all">All responses</option>
                <option value="pending">Pending</option>
                <option value="accepted">Accepted</option>
                <option value="declined">Declined</option>
              </Select>
            </Field>
          </div>
        </div>

        {filteredGuests.length === 0 ? (
          <EmptyState
            title="No households match"
            description="Adjust filters or open a wedding above to add guest parties."
          />
        ) : (
          <DataTable headers={['Household', 'Wedding', 'Classification', 'Attendance', 'RSVP', 'Manage']}>
            {filteredGuests.map((g) => {
              const w = weddingById.get(g.wedding_id)
              return (
                <tr key={g.id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3">
                    <div className="font-medium">{g.name}</div>
                    {g.meal_preference && (
                      <div className="text-xs text-[#615349]">{g.meal_preference}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">{w?.couple_name ?? 'Wedding'}</td>
                  <td className="px-4 py-3 text-xs capitalize text-[#615349]">
                    {g.side} · {g.category}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {g.attending_count} / {g.party_size}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(g.rsvp)}>{g.rsvp}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/weddings/${g.wedding_id}/guests`}
                      className="text-xs font-semibold text-[#6F4E37] no-underline hover:underline"
                    >
                      Manage →
                    </Link>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        )}
      </Card>
    </div>
  )
}
