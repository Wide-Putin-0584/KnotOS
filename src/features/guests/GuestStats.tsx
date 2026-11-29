import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users } from 'lucide-react'
import { AlertBanner, Button, Card, CardHeader, LoadingSkeleton } from '../../components/ui'
import { guestStats, listGuests } from './service'

export default function GuestStats({ weddingId }: { weddingId: string }) {
  const [stats, setStats] = useState<ReturnType<typeof guestStats> | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listGuests(weddingId)
      .then((rows) => {
        if (active) setStats(guestStats(rows))
      })
      .catch(() => {
        if (active) setError('Guest totals unavailable')
      })
    return () => {
      active = false
    }
  }, [weddingId])

  return (
    <Card className="space-y-4">
      <CardHeader
        title="Guest attendance"
        subtitle="Live household & seat count summary"
        action={
          <Link to={`/weddings/${weddingId}/guests`} className="no-underline">
            <Button variant="secondary" size="sm">
              <Users size={14} />
              Manage guests
            </Button>
          </Link>
        }
      />

      {error ? (
        <AlertBanner tone="danger">{error}</AlertBanner>
      ) : !stats ? (
        <LoadingSkeleton rows={2} label="Loading attendance" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-3.5 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#615349]">Invited</p>
            <p className="mt-1 text-xl font-bold text-[#29211C] tabular-nums">{stats.invited}</p>
          </div>
          <div className="rounded-xl border border-[#D6CBE8] bg-[#F4F1F9] px-3.5 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#615349]">Confirmed</p>
            <p className="mt-1 text-xl font-bold text-[#6F4E37] tabular-nums">{stats.confirmed}</p>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-3.5 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#615349]">Pending</p>
            <p className="mt-1 text-xl font-bold text-[#29211C] tabular-nums">{stats.pending}</p>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-3.5 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#615349]">Declined</p>
            <p className="mt-1 text-xl font-bold text-[#615349] tabular-nums">{stats.declined}</p>
          </div>
        </div>
      )}
    </Card>
  )
}
