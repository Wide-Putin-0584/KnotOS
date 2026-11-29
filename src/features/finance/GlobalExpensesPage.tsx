import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ReceiptText } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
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
import { decideExtra } from './service'
import { formatDateIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR } from '../../lib/money'

export default function GlobalExpensesPage() {
  const [snap, setSnap] = useState<DashboardSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')
  const [actionMsg, setActionMsg] = useState('')

  const reload = useCallback(async () => {
    try {
      setError('')
      setSnap(await loadAgencySnapshot())
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to load expenses and invoices.')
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

  async function handleExtraDecision(weddingId: string, extraId: string, decision: 'approved' | 'rejected') {
    setActionError('')
    setActionMsg('')
    try {
      setBusyId(extraId)
      await decideExtra(weddingId, extraId, decision)
      await reload()
      setActionMsg(`Extra charge ${decision}.`)
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to update extra.')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <LoadingSkeleton rows={5} label="Loading expenses and vendor invoices" />
  if (error || !snap) return <ErrorState message={error || 'Expenses unavailable.'} onRetry={() => void reload()} />

  const pendingExtrasCount = snap.extras.filter((e) => e.status === 'pending').length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Vendor Payables & Extras"
        title="Expenses & Vendor Invoices"
        subtitle="Review committed vendor expenses, pending extra cost approvals, and vendor invoice status across weddings."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Committed Expenses"
          value={formatINR(snap.metrics.committedExpensesPaise)}
          pill="Committed"
          subtext="Vendor awards + approved extras + labour"
          icon={<ReceiptText size={19} />}
        />
        <StatCard
          label="Vendor Disbursed"
          value={formatINR(snap.metrics.vendorDisbursedPaise)}
          subtext={`Remaining payable: ${formatINR(snap.metrics.vendorPayablePaise)}`}
        />
        <StatCard
          label="Pending Approvals"
          value={pendingExtrasCount}
          tone={pendingExtrasCount > 0 ? 'lavender' : 'default'}
          subtext="Extra charges awaiting decision"
        />
      </div>

      {actionError && <AlertBanner tone="danger">{actionError}</AlertBanner>}
      {actionMsg && <AlertBanner tone="success">{actionMsg}</AlertBanner>}

      {/* Extra Charges & Operational Expenses */}
      <Card className="space-y-4">
        <CardHeader
          title="Additional Expenses & Extra Guest Charges"
          subtitle="Approve or reject pending extras before final invoice approval"
        />
        {snap.extras.length === 0 ? (
          <EmptyState
            title="No extra charges logged"
            description="Log additional plates or operational expenses inside any confirmed wedding's Finance tab."
          />
        ) : (
          <DataTable headers={['Wedding', 'Description', 'Qty', 'Vendor Cost', 'Client Charge', 'Due', 'Status', 'Action']}>
            {snap.extras.map((ex) => {
              const w = weddingById.get(ex.wedding_id)
              return (
                <tr key={ex.id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/weddings/${ex.wedding_id}/finance`} className="text-[#29211C] no-underline hover:underline">
                      {w?.couple_name ?? 'Wedding'}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{ex.description}</td>
                  <td className="px-4 py-3 tabular-nums">{ex.quantity}</td>
                  <td className="px-4 py-3 tabular-nums">{formatINR(ex.quantity * ex.unit_cost_paise)}</td>
                  <td className="px-4 py-3 tabular-nums">{formatINR(ex.quantity * ex.unit_charge_paise)}</td>
                  <td className="px-4 py-3 text-xs">{formatDateIST(ex.due_on)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(ex.status)}>{ex.status}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    {ex.status === 'pending' ? (
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          disabled={busyId === ex.id}
                          onClick={() => void handleExtraDecision(ex.wedding_id, ex.id, 'approved')}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busyId === ex.id}
                          onClick={() => void handleExtraDecision(ex.wedding_id, ex.id, 'rejected')}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <Link
                        to={`/weddings/${ex.wedding_id}/finance`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#6F4E37] no-underline hover:underline"
                      >
                        Reconcile <ArrowUpRight size={13} />
                      </Link>
                    )}
                  </td>
                </tr>
              )
            })}
          </DataTable>
        )}
      </Card>

      {/* Vendor Invoices & Forecast Payables */}
      <Card className="space-y-4">
        <CardHeader
          title="Vendor Invoices"
          subtitle="Draft and approved vendor bills across confirmed weddings"
        />
        {snap.invoices.length === 0 ? (
          <EmptyState
            title="No vendor invoices recorded"
            description="Save draft vendor invoices inside a wedding's Finance reconciliation screen."
          />
        ) : (
          <DataTable headers={['Wedding', 'Invoice #', 'Base Billed', 'Extras Billed', 'Total Billed', 'Due Date', 'Status', 'Open']}>
            {snap.invoices.map((inv) => {
              const w = weddingById.get(inv.wedding_id)
              return (
                <tr key={inv.id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3 font-medium">{w?.couple_name ?? 'Wedding'}</td>
                  <td className="px-4 py-3 font-mono text-xs">{inv.invoice_number}</td>
                  <td className="px-4 py-3 tabular-nums">{formatINR(inv.billed_base_paise)}</td>
                  <td className="px-4 py-3 tabular-nums">{formatINR(inv.billed_extra_paise)}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">
                    {formatINR(inv.billed_base_paise + inv.billed_extra_paise)}
                  </td>
                  <td className="px-4 py-3 text-xs">{formatDateIST(inv.due_on)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/weddings/${inv.wedding_id}/finance`}
                      className="text-xs font-semibold text-[#6F4E37] no-underline hover:underline"
                    >
                      Open →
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
