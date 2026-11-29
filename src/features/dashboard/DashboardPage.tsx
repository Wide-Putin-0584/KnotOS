import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarHeart,
  CalendarRange,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  IndianRupee,
  MapPin,
  Users,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  StatCard,
  statusTone,
} from '../../components/ui'
import { buildSeasonCsv } from '../finance/service'
import { formatDateIST, todayIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR } from '../../lib/money'
import { loadAgencySnapshot, type DashboardSnapshot } from './service'

export default function DashboardPage() {
  const navigate = useNavigate()
  const [snap, setSnap] = useState<DashboardSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setError('')
      setSnap(await loadAgencySnapshot())
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to load dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  // Distinct per-wedding card photos mapped by couple name fragment or city.
  // Real high-resolution editorial photography (Unsplash License):
  // - Jaipur/Palace: Photo by Mufaddal Photowala on Unsplash
  // - Udaipur/Lakeside: Photo by Pranav Panchal on Unsplash
  // - Floral/Garden Mandap: Photo by Vidit Goswami on Unsplash
  const WEDDING_PHOTOS: Record<string, string> = {
    'aditi': '/assets/wedding-aditi-rohan.webp',
    'rohan': '/assets/wedding-aditi-rohan.webp',
    'meera': '/assets/wedding-meera-arjun.webp',
    'arjun': '/assets/wedding-meera-arjun.webp',
    'tara': '/assets/wedding-tara-kabir.webp',
    'kabir': '/assets/wedding-tara-kabir.webp',
    'jaipur': '/assets/wedding-aditi-rohan.webp',
    'udaipur': '/assets/wedding-meera-arjun.webp',
    'delhi': '/assets/wedding-tara-kabir.webp',
  }

  function weddingPhoto(coupleName: string, city?: string): string {
    const haystack = `${coupleName} ${city ?? ''}`.toLowerCase()
    for (const [key, photo] of Object.entries(WEDDING_PHOTOS)) {
      if (haystack.includes(key)) return photo
    }
    // Cycle through the three photos by couple name hash so each card looks different
    const hash = Array.from(coupleName).reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
    const photos = [
      '/assets/wedding-aditi-rohan.webp',
      '/assets/wedding-meera-arjun.webp',
      '/assets/wedding-tara-kabir.webp',
    ]
    return photos[hash % 3]
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton rows={3} label="Loading Seven Knot dashboard" />
        <LoadingSkeleton rows={4} label="Loading statistics" />
      </div>
    )
  }

  if (error || !snap) {
    return <ErrorState message={error || 'Dashboard unavailable.'} onRetry={() => void reload()} />
  }

  const featuredWedding =
    snap.upcomingWeddings.find((w) => w.status === 'confirmed') ??
    snap.upcomingWeddings[0] ??
    snap.weddings[0]

  const upcomingPreview = (
    snap.upcomingWeddings.length > 0 ? snap.upcomingWeddings : snap.weddings
  ).slice(0, 3)

  function handleDownloadReport() {
    if (!snap) return
    const csv = buildSeasonCsv(snap.seasonRows)
    const header = 'Seven Knot — Agency Season Financial Report\r\n'
    const blob = new Blob([header + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `seven-knot-report-${todayIST()}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const { metrics } = snap

  return (
    <div className="space-y-6">
      {/* SECTION A — HERO BANNER (Page 6 Reference Composition) */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E5E4E2] bg-gradient-to-r from-[#FAF9F7] via-[#F4F1F9]/80 to-[#FAF9F7] shadow-[0_2px_16px_rgba(41,33,28,0.05)]">
        <div className="grid items-stretch md:grid-cols-12">
          <div className="flex flex-col justify-center px-6 py-6 sm:px-9 sm:py-8 md:col-span-6 lg:col-span-7">
            {/* Brand label — DM Sans, medium, comfortable tracking */}
            <div className="font-sans text-[13px] font-medium tracking-[0.1em] text-[#6F4E37]">
              The Royal Knot
            </div>
            {/* Brand heading — Bodoni Moda, elegant title case */}
            <h1 className="font-editorial mt-1 text-[2.6rem] font-normal leading-tight text-[#6F4E37] sm:text-5xl">
              Seven Knot
            </h1>
            {/* Tagline — clean, single line */}
            <p className="mt-3 max-w-sm text-sm font-normal leading-relaxed text-[#615349]">
              Every detail. Every celebration. Beautifully organized.
            </p>
          </div>

          <div className="relative min-h-[160px] overflow-hidden md:col-span-6 lg:col-span-5">
            <img
              src="/assets/hero-floral-arch.jpg"
              alt="Seven Knot floral wedding ceremony arch"
              className="h-full max-h-[210px] w-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#F4F1F9] via-[#F4F1F9]/55 to-transparent max-md:hidden" />
          </div>
        </div>
      </section>

      {/* SECTION B — FOUR PRIMARY STATISTICS CARDS */}
      <section aria-label="Key agency statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Upcoming Weddings"
          value={metrics.upcomingWeddingsCount}
          pill={`${metrics.confirmedUpcomingCount} confirmed`}
          subtext={`${metrics.pipelineCount} active enquiries & proposals`}
          icon={<CalendarHeart size={19} />}
        />

        <StatCard
          label="Total Guests"
          value={metrics.totalGuestsInvited.toLocaleString('en-IN')}
          pill={`${metrics.totalGuestsConfirmed} confirmed`}
          subtext={`Across ${snap.guests.length} invited household parties`}
          icon={<Users size={19} />}
        />

        <StatCard
          label="Total Payments"
          value={formatINR(metrics.clientCashReceivedPaise)}
          pill="Received cash"
          subtext={`Contracted ${formatINR(metrics.contractedRevenuePaise)} · Due ${formatINR(metrics.clientReceivablePaise)}`}
          icon={<IndianRupee size={19} />}
        />

        <StatCard
          label="Total Expenses"
          value={formatINR(metrics.committedExpensesPaise)}
          pill="Committed"
          subtext={`Disbursed ${formatINR(metrics.vendorDisbursedPaise)} · Payable ${formatINR(metrics.vendorPayablePaise)}`}
          icon={<BarChart3 size={19} />}
        />
      </section>

      {/* SECTION C & D — UPCOMING WEDDINGS & QUICK ACTIONS */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Upcoming Weddings */}
        <Card className="space-y-4 lg:col-span-7">
          <CardHeader
            title="Upcoming Weddings"
            subtitle="Active client celebrations from your live pipeline"
            action={
              <Link
                to="/weddings"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6F4E37] no-underline hover:underline"
              >
                View all <ArrowRight size={13} />
              </Link>
            }
          />

          {upcomingPreview.length === 0 ? (
            <EmptyState
              icon={<CalendarRange size={20} />}
              title="No weddings scheduled yet"
              description="Create your first wedding enquiry to begin planning."
              action={
                <Button onClick={() => navigate('/weddings')}>Create enquiry</Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {upcomingPreview.map((w) => (
                <Link
                  key={w.id}
                  to={`/weddings/${w.id}`}
                  className="flex flex-col gap-3 rounded-2xl border border-[#E5E4E2] bg-[#FAF9F7] p-3.5 no-underline transition hover:border-[#6F4E37]/45 hover:bg-white sm:flex-row sm:items-center"
                >
                  <img
                    src={weddingPhoto(w.couple_name, w.city)}
                    alt={w.couple_name}
                    loading="lazy"
                    decoding="async"
                    className="h-24 w-full shrink-0 rounded-xl object-cover object-center sm:h-20 sm:w-36"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-editorial text-lg font-medium text-[#29211C]">
                        {w.couple_name}
                      </h3>
                      <Badge tone={statusTone(w.status)}>{w.status}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#615349]">
                      <span className="inline-flex items-center gap-1">
                        <CalendarHeart size={13} className="text-[#6F4E37]" />
                        {formatDateIST(w.start_date)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} className="text-[#6F4E37]" />
                        {w.venue ? `${w.venue}, ${w.city}` : w.city}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users size={13} className="text-[#6F4E37]" />
                        {w.guest_count} guests
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* Quick Actions */}
        <Card className="flex flex-col justify-between space-y-4 lg:col-span-5">
          <CardHeader
            title="Quick Actions"
            subtitle="Jump straight into daily wedding operations"
          />

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                navigate(featuredWedding ? `/weddings/${featuredWedding.id}/live` : '/weddings')
              }
              className="flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#D6CBE8] bg-[#E6E0F0]/75 px-3 py-4 text-center text-[#29211C] transition hover:bg-[#E6E0F0]"
            >
              <CalendarRange size={20} className="text-[#6F4E37]" />
              <span className="text-xs font-semibold sm:text-sm">Manage Events</span>
            </button>

            <button
              type="button"
              onClick={() =>
                navigate(featuredWedding ? `/weddings/${featuredWedding.id}/guests` : '/guests')
              }
              className="flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#D6CBE8] bg-[#E6E0F0]/75 px-3 py-4 text-center text-[#29211C] transition hover:bg-[#E6E0F0]"
            >
              <Users size={20} className="text-[#6F4E37]" />
              <span className="text-xs font-semibold sm:text-sm">View Guests</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/payments')}
              className="flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#D6CBE8] bg-[#E6E0F0]/75 px-3 py-4 text-center text-[#29211C] transition hover:bg-[#E6E0F0]"
            >
              <CreditCard size={20} className="text-[#6F4E37]" />
              <span className="text-xs font-semibold sm:text-sm">Track Payments</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadReport}
              className="flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#D6CBE8] bg-[#E6E0F0]/75 px-3 py-4 text-center text-[#29211C] transition hover:bg-[#E6E0F0]"
            >
              <Download size={20} className="text-[#6F4E37]" />
              <span className="text-xs font-semibold sm:text-sm">Download Reports</span>
            </button>
          </div>

          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-4 py-3 text-xs text-[#615349]">
            Season projected profit across {snap.seasonRows.length} confirmed weddings:{' '}
            <strong className="text-[#29211C] tabular-nums">
              {formatINR(metrics.projectedProfitPaise)}
            </strong>{' '}
            ·{' '}
            <Link to="/reports" className="font-semibold text-[#6F4E37] no-underline hover:underline">
              Open full analytics →
            </Link>
          </div>
        </Card>
      </section>

      {/* SECTION E — ADDITIONAL OPERATIONAL INSIGHTS */}
      <section className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <CardHeader
            title="Live Alerts & Planning Watchlist"
            subtitle="Overdue tasks, late vendor check-ins, and active incidents"
          />

          {snap.alerts.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4 text-sm text-[#615349]">
              <CheckCircle2 size={18} className="text-[#6F4E37]" />
              All active weddings are on schedule with zero open alerts.
            </div>
          ) : (
            <div className="space-y-2">
              {snap.alerts.slice(0, 6).map((alert) => (
                <Link
                  key={alert.id}
                  to={alert.to}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-3.5 py-2.5 no-underline transition hover:border-[#6F4E37]/40 hover:bg-white"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <AlertTriangle
                      size={16}
                      className={`mt-0.5 shrink-0 ${
                        alert.severity === 'danger' ? 'text-[#A62626]' : 'text-[#7A4B16]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#29211C]">
                        {alert.title}
                      </div>
                      <div className="truncate text-xs text-[#615349]">{alert.subtitle}</div>
                    </div>
                  </div>
                  <Badge tone={alert.severity === 'danger' ? 'danger' : 'warning'}>
                    {alert.kind.replace('_', ' ')}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <CardHeader
            title="Upcoming Dues & Season Profitability"
            subtitle="Client milestones and vendor payables due within 30 days"
            action={
              <Link
                to="/reports"
                className="text-xs font-semibold text-[#6F4E37] no-underline hover:underline"
              >
                Full P&amp;L →
              </Link>
            }
          />

          {snap.upcomingReceivables.length === 0 && snap.upcomingVendors.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4 text-sm text-[#615349]">
              <Clock size={18} className="text-[#6F4E37]" />
              No upcoming client or vendor dues within the next 30 days.
            </div>
          ) : (
            <div className="space-y-2">
              {snap.upcomingReceivables.slice(0, 3).map((rec) => (
                <Link
                  key={`rec-${rec.target_id}`}
                  to={`/weddings/${rec.wedding_id}/finance`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-3.5 py-2.5 no-underline hover:border-[#6F4E37]/40"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[#29211C]">
                      Client: {rec.label}
                    </div>
                    <div className="text-xs text-[#615349]">Due {formatDateIST(rec.due_on)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-[#29211C] tabular-nums">
                      {formatINR(rec.outstanding_paise)}
                    </div>
                    <Badge tone={statusTone(rec.status)}>{rec.status}</Badge>
                  </div>
                </Link>
              ))}

              {snap.upcomingVendors.slice(0, 3).map((vb) => (
                <Link
                  key={`ven-${vb.award_id}`}
                  to={`/weddings/${vb.wedding_id}/finance`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-3.5 py-2.5 no-underline hover:border-[#6F4E37]/40"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[#29211C]">
                      Vendor payable ({vb.invoice_status})
                    </div>
                    <div className="text-xs text-[#615349]">Due {formatDateIST(vb.due_on)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-[#29211C] tabular-nums">
                      {formatINR(vb.outstanding_paise)}
                    </div>
                    <Badge tone={statusTone(vb.invoice_status)}>{vb.invoice_status}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </section>
    </div>
  )
}
