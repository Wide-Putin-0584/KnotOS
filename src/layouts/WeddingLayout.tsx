import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useParams } from 'react-router-dom'
import { ArrowLeft, Calendar, MapPin, Users } from 'lucide-react'
import { Badge, Card, ErrorState, LoadingSkeleton, statusTone, Tabs } from '../components/ui'
import { getWedding } from '../features/crm/service'
import { formatDateIST } from '../lib/dates'
import { AppError } from '../lib/errors'
import type { Wedding } from '../types/domain'

export interface WeddingOutletContext {
  wedding: Wedding
  reloadWedding: () => Promise<void>
}

export default function WeddingLayout() {
  const { weddingId } = useParams()
  const [wedding, setWedding] = useState<Wedding | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reloadWedding = useCallback(async () => {
    if (!weddingId) {
      setWedding(null)
      setError('Missing wedding identifier.')
      setLoading(false)
      return
    }
    try {
      setError('')
      const row = await getWedding(weddingId)
      setWedding(row)
    } catch (err) {
      setWedding(null)
      setError(err instanceof AppError ? err.message : 'Unable to load wedding.')
    } finally {
      setLoading(false)
    }
  }, [weddingId])

  useEffect(() => {
    setLoading(true)
    void reloadWedding()
  }, [reloadWedding])

  if (loading) {
    return <LoadingSkeleton rows={4} label="Loading wedding workspace" />
  }

  if (error || !wedding) {
    return (
      <div className="space-y-4">
        <ErrorState message={error || 'Wedding record could not be found.'} />
        <Link
          to="/weddings"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6F4E37] no-underline hover:underline"
        >
          <ArrowLeft size={15} /> Back to My Weddings
        </Link>
      </div>
    )
  }

  const tabs = [
    { to: '.', label: 'Overview', end: true },
    { to: 'agreement', label: 'Agreement' },
    { to: 'tasks', label: 'Planning Tasks' },
    { to: 'vendors', label: 'Vendors' },
    { to: 'live', label: 'Live Operations' },
    { to: 'guests', label: 'Guests' },
    { to: 'finance', label: 'Finance' },
  ]

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-white via-[#FAF9F7] to-[#F4F1F9]/60">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Link
              to="/weddings"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6F4E37] no-underline hover:underline"
            >
              <ArrowLeft size={13} /> My Weddings
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-editorial text-2xl font-semibold text-[#29211C] sm:text-3xl">
                {wedding.couple_name}
              </h1>
              <Badge tone={statusTone(wedding.status)}>{wedding.status}</Badge>
              <Badge tone="neutral">
                {wedding.package === 'full_service' ? 'Full service' : 'Day-of'}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-[#615349]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={14} className="text-[#6F4E37]" />
                {formatDateIST(wedding.start_date)} – {formatDateIST(wedding.end_date)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={14} className="text-[#6F4E37]" />
                {wedding.venue ? `${wedding.venue}, ${wedding.city}` : wedding.city}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users size={14} className="text-[#6F4E37]" />
                {wedding.guest_count} planned guests
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 border-t border-[#E5E4E2] pt-4">
          <Tabs items={tabs} ariaLabel="Wedding workspace modules" />
        </div>
      </Card>

      <Outlet context={{ wedding, reloadWedding } satisfies WeddingOutletContext} />
    </div>
  )
}
