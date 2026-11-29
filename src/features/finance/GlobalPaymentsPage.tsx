import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CreditCard, IndianRupee } from 'lucide-react'
import {
  Badge,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  StatCard,
  statusTone,
} from '../../components/ui'
import { loadAgencySnapshot, type DashboardSnapshot } from '../dashboard/service'
import { formatDateIST, formatDateTimeIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR } from '../../lib/money'

export default function GlobalPaymentsPage() {
  const [snap, setSnap] = useState<DashboardSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setError('')
      setSnap(await loadAgencySnapshot())
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to load payment records.')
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

  if (loading) return <LoadingSkeleton rows={5} label="Loading payment ledger" />
  if (error || !snap) return <ErrorState message={error || 'Payments unavailable.'} onRetry={() => void reload()} />

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Client Collections & Ledger"
        title="Payments & Milestones"
        subtitle="Monitor received client cash, outstanding milestones, and immutable payment ledger receipts."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Client Cash Received"
          value={formatINR(snap.metrics.clientCashReceivedPaise)}
          pill="Collected"
          subtext="Actual recorded client milestone & extra receipts"
          icon={<IndianRupee size={19} />}
        />
        <StatCard
          label="Client Receivable"
          value={formatINR(snap.metrics.clientReceivablePaise)}
          subtext={`Out of ${formatINR(snap.metrics.contractedRevenuePaise)} contracted`}
          icon={<CreditCard size={19} />}
        />
        <StatCard
          label="Vendor Disbursements"
          value={formatINR(snap.metrics.vendorDisbursedPaise)}
          subtext="Recorded vendor advances & settlements"
        />
      </div>

      {/* Upcoming & Overdue Client Milestones */}
      <Card className="space-y-4">
        <CardHeader
          title="Due & Overdue Client Receivables"
          subtitle="Milestones and approved extras due within 30 days (including overdue)"
        />
        {snap.upcomingReceivables.length === 0 ? (
          <EmptyState
            title="No due client receivables"
            description="All client milestones due within 30 days have been collected."
          />
        ) : (
          <DataTable headers={['Wedding', 'Milestone / Item', 'Due Date', 'Total', 'Paid', 'Outstanding', 'Status', 'Record']}>
            {snap.upcomingReceivables.map((rec) => {
              const w = weddingById.get(rec.wedding_id)
              return (
                <tr key={rec.target_id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3 font-medium">{w?.couple_name ?? rec.wedding_id.slice(0, 8)}</td>
                  <td className="px-4 py-3">{rec.label}</td>
                  <td className="px-4 py-3 text-xs">{formatDateIST(rec.due_on)}</td>
                  <td className="px-4 py-3 tabular-nums">{formatINR(rec.amount_paise)}</td>
                  <td className="px-4 py-3 tabular-nums">{formatINR(rec.paid_paise)}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(rec.outstanding_paise)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(rec.status)}>{rec.status}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/weddings/${rec.wedding_id}/finance`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#6F4E37] no-underline hover:underline"
                    >
                      Open ledger <ArrowUpRight size={13} />
                    </Link>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        )}
      </Card>

      {/* Immutable Ledger */}
      <Card className="space-y-4">
        <CardHeader
          title="Immutable Payment Ledger"
          subtitle="All recorded client receipts and vendor disbursements across weddings"
        />
        {snap.payments.length === 0 ? (
          <EmptyState
            title="No payments recorded yet"
            description="Payments recorded on wedding confirmation or inside wedding Finance appear here."
          />
        ) : (
          <DataTable headers={['Paid At (IST)', 'Wedding', 'Kind', 'Receipt Reference', 'Amount', 'Workspace']}>
            {snap.payments.map((p) => {
              const w = weddingById.get(p.wedding_id)
              return (
                <tr key={p.id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3 text-xs text-[#615349]">{formatDateTimeIST(p.paid_at)}</td>
                  <td className="px-4 py-3 font-medium">{w?.couple_name ?? 'Wedding'}</td>
                  <td className="px-4 py-3">
                    <Badge tone={p.kind.startsWith('client') ? 'mocha' : 'lavender'}>
                      {p.kind.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{p.reference}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(p.amount_paise)}</td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/weddings/${p.wedding_id}/finance`}
                      className="text-xs font-semibold text-[#6F4E37] no-underline hover:underline"
                    >
                      View →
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
