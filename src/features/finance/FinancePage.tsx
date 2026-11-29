import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
  Receipt,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react'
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
  PageHeader,
  Select,
  StatCard,
  statusTone,
} from '../../components/ui'
import type { WeddingOutletContext } from '../../layouts/WeddingLayout'
import { listStaff } from '../crm/service'
import { listAllQuotes, listAwards, listSlots, listVendors } from '../vendors/service'
import { formatDateIST, formatDateTimeIST, fromDatetimeLocalIST, nowDatetimeLocalIST, todayIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR, paiseToRupeesInput, parseRupeesToPaise } from '../../lib/money'
import type {
  Award,
  Extra,
  Invoice,
  Milestone,
  Payment,
  PaymentKind,
  Quotation,
  Receivable,
  Staff,
  UUID,
  Vendor,
  VendorBalance,
  VendorSlot,
  WeddingFinancials,
  WorkLog,
} from '../../types/domain'
import {
  addWorkLog,
  approveInvoice,
  createExtra,
  decideExtra,
  getInvoicePdfUrl,
  getReconciliation,
  listExtras,
  listInvoices,
  listMilestones,
  listPayments,
  listWorkLogs,
  recordPayment,
  saveInvoice,
  uploadInvoicePdf,
} from './service'

export default function FinancePage() {
  const { weddingId } = useParams()
  const outlet = useOutletContext<WeddingOutletContext | undefined>()

  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [extras, setExtras] = useState<Extra[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [workLogs, setWorkLogs] = useState<WorkLog[]>([])
  const [awards, setAwards] = useState<Award[]>([])
  const [slots, setSlots] = useState<VendorSlot[]>([])
  const [quotes, setQuotes] = useState<Quotation[]>([])
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [staffList, setStaffList] = useState<Staff[]>([])
  const [vendorBalances, setVendorBalances] = useState<VendorBalance[]>([])
  const [receivables, setReceivables] = useState<Receivable[]>([])
  const [summary, setSummary] = useState<WeddingFinancials | null>(null)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionStatus, setActionStatus] = useState('')

  // Extra charge form
  const [exAwardId, setExAwardId] = useState('')
  const [exDesc, setExDesc] = useState('')
  const [exQty, setExQty] = useState('1')
  const [exCostInr, setExCostInr] = useState('')
  const [exChargeInr, setExChargeInr] = useState('')
  const [exDueOn, setExDueOn] = useState(() => todayIST())
  const [savingExtra, setSavingExtra] = useState(false)
  const [decidingExtraId, setDecidingExtraId] = useState<UUID | null>(null)

  // Invoice form
  const [invAwardId, setInvAwardId] = useState('')
  const [invNumber, setInvNumber] = useState('')
  const [invBaseInr, setInvBaseInr] = useState('')
  const [invExtraInr, setInvExtraInr] = useState('0')
  const [invDueOn, setInvDueOn] = useState(() => todayIST())
  const [invPdfPath, setInvPdfPath] = useState<string | null>(null)
  const [uploadingPdf, setUploadingPdf] = useState(false)
  const [savingInvoice, setSavingInvoice] = useState(false)
  const [approvingInvId, setApprovingInvId] = useState<UUID | null>(null)

  // Payment form with persistent idempotency key across retries
  const [payKind, setPayKind] = useState<PaymentKind>('client_milestone')
  const [payTargetId, setPayTargetId] = useState('')
  const [payAmountInr, setPayAmountInr] = useState('')
  const [payRef, setPayRef] = useState('')
  const [payPaidAtLocal, setPayPaidAtLocal] = useState(() => nowDatetimeLocalIST())
  const [payIdemKey, setPayIdemKey] = useState(() => crypto.randomUUID())
  const [recordingPay, setRecordingPay] = useState(false)

  // Work log form
  const [wlStaffId, setWlStaffId] = useState('')
  const [wlDate, setWlDate] = useState(() => todayIST())
  const [wlMinutes, setWlMinutes] = useState('120')
  const [wlRateInr, setWlRateInr] = useState('5000')
  const [wlDesc, setWlDesc] = useState('')
  const [savingWorkLog, setSavingWorkLog] = useState(false)

  const loadAll = useCallback(async () => {
    if (!weddingId) return
    try {
      setLoadError('')
      const [ms, pay, ex, inv, wl, aw, sl, qu, ve, st, rec] = await Promise.all([
        listMilestones(weddingId),
        listPayments(weddingId),
        listExtras(weddingId),
        listInvoices(weddingId),
        listWorkLogs(weddingId),
        listAwards(weddingId),
        listSlots(weddingId),
        listAllQuotes(weddingId),
        listVendors(),
        listStaff(),
        getReconciliation(weddingId),
      ])
      setMilestones(ms)
      setPayments(pay)
      setExtras(ex)
      setInvoices(inv)
      setWorkLogs(wl)
      setAwards(aw)
      setSlots(sl)
      setQuotes(qu)
      setVendors(ve)
      setStaffList(st)
      setVendorBalances(rec.vendors)
      setReceivables(rec.receivables)
      setSummary(rec.summary)

      if (!wlStaffId && st[0]) setWlStaffId(st[0].id)
      if (!invAwardId && aw[0]) {
        setInvAwardId(aw[0].id)
        setInvBaseInr(paiseToRupeesInput(aw[0].agreed_paise))
        setInvDueOn(aw[0].payment_due_on)
      }
    } catch (err) {
      setLoadError(err instanceof AppError ? err.message : 'Unable to load wedding finance.')
    } finally {
      setLoading(false)
    }
  }, [weddingId, wlStaffId, invAwardId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const slotById = useMemo(() => new Map(slots.map((s) => [s.id, s])), [slots])
  const quoteById = useMemo(() => new Map(quotes.map((q) => [q.id, q])), [quotes])
  const vendorById = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors])
  const staffById = useMemo(() => new Map(staffList.map((s) => [s.id, s.display_name])), [staffList])
  const invoiceByAward = useMemo(() => new Map(invoices.map((i) => [i.award_id, i])), [invoices])

  const awardLabel = useCallback(
    (awardId: UUID) => {
      const aw = awards.find((a) => a.id === awardId)
      if (!aw) return 'Vendor award'
      const slot = slotById.get(aw.slot_id)
      const q = quoteById.get(aw.quote_id)
      const v = q ? vendorById.get(q.vendor_id) : undefined
      return `${v?.name ?? 'Vendor'} · ${slot?.label ?? 'Slot'}`
    },
    [awards, slotById, quoteById, vendorById],
  )

  const weddingConfirmed =
    outlet?.wedding.status === 'confirmed' || outlet?.wedding.status === 'completed'

  // Available payment targets based on selected kind
  const targetOptions = useMemo(() => {
    if (payKind === 'client_milestone') {
      return milestones
        .filter((m) => m.kind !== 'booking')
        .map((m) => {
          const rec = receivables.find((r) => r.kind === 'client_milestone' && r.target_id === m.id)
          return {
            id: m.id,
            label: `${m.kind.toUpperCase()} milestone (Remaining: ${formatINR(rec?.outstanding_paise ?? m.amount_paise)})`,
            remaining: rec?.outstanding_paise ?? m.amount_paise,
          }
        })
    }
    if (payKind === 'client_extra') {
      return extras
        .filter((e) => e.status === 'approved' && e.quantity * e.unit_charge_paise > 0)
        .map((e) => {
          const rec = receivables.find((r) => r.kind === 'client_extra' && r.target_id === e.id)
          const remaining = rec?.outstanding_paise ?? e.quantity * e.unit_charge_paise
          return {
            id: e.id,
            label: `${e.description} (Remaining: ${formatINR(remaining)})`,
            remaining,
          }
        })
    }
    if (payKind === 'vendor_advance') {
      return vendorBalances
        .filter((vb) => vb.invoice_status !== 'approved')
        .map((vb) => ({
          id: vb.award_id,
          label: `${awardLabel(vb.award_id)} (Agreed cap left: ${formatINR(Math.max(0, vb.agreed_paise - vb.paid_paise))})`,
          remaining: Math.max(0, vb.agreed_paise - vb.paid_paise),
        }))
    }
    return vendorBalances
      .filter((vb) => vb.invoice_status === 'approved')
      .map((vb) => ({
        id: vb.award_id,
        label: `${awardLabel(vb.award_id)} (Settlement left: ${formatINR(Math.max(0, vb.outstanding_paise))})`,
        remaining: Math.max(0, vb.outstanding_paise),
      }))
  }, [payKind, milestones, extras, vendorBalances, receivables, awardLabel])

  useEffect(() => {
    if (!targetOptions.some((o) => o.id === payTargetId)) {
      setPayTargetId(targetOptions[0]?.id ?? '')
    }
  }, [targetOptions, payTargetId])

  async function handleCreateExtra(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      const qty = Number(exQty)
      if (!Number.isSafeInteger(qty) || qty <= 0) {
        throw new AppError('VALIDATION', 'Quantity must be a positive whole number.')
      }
      const unitCost = parseRupeesToPaise(exCostInr || '0')
      const unitCharge = parseRupeesToPaise(exChargeInr || '0')
      if (unitCost === 0 && unitCharge === 0) {
        throw new AppError('VALIDATION', 'Enter a positive vendor cost or client charge.')
      }
      setSavingExtra(true)
      await createExtra(weddingId, {
        award_id: exAwardId || null,
        description: exDesc.trim(),
        quantity: qty,
        unit_cost_paise: unitCost,
        unit_charge_paise: unitCharge,
        due_on: exDueOn,
      })
      setExDesc('')
      setExQty('1')
      setExCostInr('')
      setExChargeInr('')
      await loadAll()
      setActionStatus('Extra charge logged as pending.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to log extra.')
    } finally {
      setSavingExtra(false)
    }
  }

  async function handleDecideExtra(extraId: UUID, decision: 'approved' | 'rejected') {
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      setDecidingExtraId(extraId)
      await decideExtra(weddingId, extraId, decision)
      await loadAll()
      setActionStatus(`Extra ${decision}.`)
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to update extra status.')
    } finally {
      setDecidingExtraId(null)
    }
  }

  function loadAwardIntoInvoiceForm(vb: VendorBalance) {
    const existingInv = invoiceByAward.get(vb.award_id)
    setInvAwardId(vb.award_id)
    setInvNumber(existingInv?.invoice_number ?? '')
    setInvBaseInr(
      existingInv ? paiseToRupeesInput(existingInv.billed_base_paise) : paiseToRupeesInput(vb.agreed_paise),
    )
    setInvExtraInr(
      existingInv
        ? paiseToRupeesInput(existingInv.billed_extra_paise)
        : paiseToRupeesInput(vb.approved_extra_paise),
    )
    setInvDueOn(existingInv?.due_on ?? vb.due_on)
    setInvPdfPath(existingInv?.pdf_path ?? null)
    setActionError('')
  }

  async function handleInvoicePdfUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !weddingId) return
    setActionError('')
    try {
      setUploadingPdf(true)
      const path = await uploadInvoicePdf(weddingId, file)
      setInvPdfPath(path)
      setActionStatus(`Uploaded invoice PDF: ${file.name}`)
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Invoice PDF upload failed.')
    } finally {
      setUploadingPdf(false)
      e.target.value = ''
    }
  }

  async function handleSaveInvoice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      if (!invAwardId) throw new AppError('VALIDATION', 'Select a vendor award.')
      const billedBase = parseRupeesToPaise(invBaseInr || '0')
      const billedExtra = parseRupeesToPaise(invExtraInr || '0')
      if (billedBase + billedExtra <= 0) {
        throw new AppError('VALIDATION', 'Total billed invoice amount must be positive.')
      }
      setSavingInvoice(true)
      await saveInvoice(weddingId, {
        award_id: invAwardId,
        invoice_number: invNumber.trim(),
        billed_base_paise: billedBase,
        billed_extra_paise: billedExtra,
        due_on: invDueOn,
        pdf_path: invPdfPath,
      })
      await loadAll()
      setActionStatus('Draft invoice saved.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to save draft invoice.')
    } finally {
      setSavingInvoice(false)
    }
  }

  async function handleApproveInvoice(invoiceId: UUID) {
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      setApprovingInvId(invoiceId)
      await approveInvoice(weddingId, invoiceId)
      await loadAll()
      setActionStatus('Invoice approved and unlocked for vendor settlement.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to approve invoice.')
    } finally {
      setApprovingInvId(null)
    }
  }

  async function handleRecordPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      if (!payTargetId) throw new AppError('VALIDATION', 'Select a valid payment target.')
      const amountPaise = parseRupeesToPaise(payAmountInr)
      if (amountPaise <= 0) throw new AppError('VALIDATION', 'Enter a positive payment amount.')
      const ref = payRef.trim()
      if (!ref) throw new AppError('VALIDATION', 'Enter a unique bank/cash receipt reference.')
      const paidAt = fromDatetimeLocalIST(payPaidAtLocal)
      if (!paidAt) throw new AppError('VALIDATION', 'Enter a valid payment date and time.')

      setRecordingPay(true)
      const base = {
        amount_paise: amountPaise,
        reference: ref,
        idempotency_key: payIdemKey,
        paid_at: paidAt,
      }

      if (payKind === 'client_milestone') {
        await recordPayment(weddingId, { ...base, kind: 'client_milestone', milestone_id: payTargetId })
      } else if (payKind === 'client_extra') {
        await recordPayment(weddingId, { ...base, kind: 'client_extra', extra_id: payTargetId })
      } else {
        await recordPayment(weddingId, { ...base, kind: payKind, award_id: payTargetId })
      }

      setPayAmountInr('')
      setPayRef('')
      setPayPaidAtLocal(nowDatetimeLocalIST())
      setPayIdemKey(crypto.randomUUID())
      await loadAll()
      setActionStatus('Payment recorded in immutable ledger.')
    } catch (err) {
      // Keep payIdemKey and payPaidAtLocal stable for safe idempotent retry.
      setActionError(err instanceof AppError ? err.message : 'Payment rejected.')
    } finally {
      setRecordingPay(false)
    }
  }

  async function handleAddWorkLog(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId) return
    setActionError('')
    setActionStatus('')
    try {
      const minutes = Number(wlMinutes)
      if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 1440) {
        throw new AppError('VALIDATION', 'Minutes must be between 1 and 1440.')
      }
      const ratePaise = parseRupeesToPaise(wlRateInr || '0')
      setSavingWorkLog(true)
      await addWorkLog(weddingId, {
        staff_id: wlStaffId,
        work_date: wlDate,
        minutes,
        hourly_rate_paise: ratePaise,
        description: wlDesc.trim(),
      })
      setWlDesc('')
      await loadAll()
      setActionStatus('Staff work log recorded.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to save work log.')
    } finally {
      setSavingWorkLog(false)
    }
  }

  if (loading) {
    return <LoadingSkeleton rows={5} label="Loading wedding financial reconciliation" />
  }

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
    <div className="space-y-6">
      <PageHeader
        eyebrow="Wedding Reconciliation"
        title="Finance & Ledger"
        subtitle="Client milestones, approved extras, vendor invoices, immutable payment ledger, and wedding P&L."
        action={
          summary ? (
            <Badge tone={summary.finalized ? 'mocha' : 'lavender'}>
              {summary.finalized ? 'Finalized profit' : 'Projected profit'}
            </Badge>
          ) : undefined
        }
      />

      {!weddingConfirmed && (
        <AlertBanner tone="warning">
          Wedding is currently <strong className="uppercase">{outlet?.wedding.status}</strong>. Financial ledger
          entries, extras, and invoices activate after booking confirmation.{' '}
          <Link className="font-semibold text-[#6F4E37] underline" to={`/weddings/${weddingId}`}>
            Confirm wedding →
          </Link>
        </AlertBanner>
      )}

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Contract + Billable Extras"
            value={formatINR(summary.revenue_paise)}
            subtext={`Collected ${formatINR(summary.client_paid_paise)} · Receivable ${formatINR(summary.receivable_paise)}`}
            icon={<IndianRupee size={18} />}
          />
          <StatCard
            label="Committed Vendor Cost"
            value={formatINR(summary.vendor_cost_paise)}
            subtext={`Paid ${formatINR(summary.vendor_paid_paise)} · Payable ${formatINR(summary.vendor_outstanding_paise)}`}
            icon={<Wallet size={18} />}
          />
          <StatCard
            label="Internal Extras & Labour"
            value={formatINR(summary.internal_extra_cost_paise + summary.labour_cost_paise)}
            subtext={`Internal ${formatINR(summary.internal_extra_cost_paise)} · Labour ${formatINR(summary.labour_cost_paise)}`}
            icon={<Clock size={18} />}
          />
          <StatCard
            label={summary.finalized ? 'Finalized Profit' : 'Projected Profit'}
            tone={summary.profit_paise < 0 ? 'alert' : 'lavender'}
            value={
              <span className={summary.profit_paise < 0 ? 'text-[#A62626]' : 'text-[#29211C]'}>
                {formatINR(summary.profit_paise)}
              </span>
            }
            pill={summary.margin_pct !== null ? `${summary.margin_pct.toFixed(1)}%` : undefined}
            subtext={summary.finalized ? 'Locked finalized P&L' : 'Forecast including active awards'}
            icon={summary.profit_paise < 0 ? <TrendingDown size={18} /> : <TrendingUp size={18} />}
          />
        </div>
      )}

      {actionError && <AlertBanner tone="danger">{actionError}</AlertBanner>}
      {actionStatus && <AlertBanner tone="success">{actionStatus}</AlertBanner>}

      {/* Client Receivables & Milestones */}
      <Card className="space-y-4">
        <CardHeader
          title="Client Milestones & Receivables"
          subtitle="Booking deposit, mid-term advance, final installment, and approved client-billed extras."
        />
        {receivables.length === 0 ? (
          <EmptyState
            title="No client milestones yet"
            description="Confirm the wedding agreement to generate automatic milestone schedules."
          />
        ) : (
          <DataTable headers={['Item', 'Due date (IST)', 'Amount', 'Paid', 'Balance', 'Status']}>
            {receivables.map((rec) => (
              <tr key={`${rec.kind}-${rec.target_id}`} className="hover:bg-[#FAF9F7]">
                <td className="px-4 py-3 font-medium text-[#29211C]">{rec.label}</td>
                <td className="px-4 py-3 text-sm text-[#615349]">{formatDateIST(rec.due_on)}</td>
                <td className="px-4 py-3 tabular-nums">{formatINR(rec.amount_paise)}</td>
                <td className="px-4 py-3 font-medium text-[#6F4E37] tabular-nums">
                  {formatINR(rec.paid_paise)}
                </td>
                <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(rec.outstanding_paise)}</td>
                <td className="px-4 py-3">
                  <Badge tone={statusTone(rec.status)}>{rec.status}</Badge>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>

      {/* Vendor Reconciliation & Invoices */}
      <Card className="space-y-5">
        <CardHeader
          title="Vendor Reconciliation & Invoices"
          subtitle="Compare agreed quote baseline + approved extras against billed vendor invoices. Approval requires an exact match."
        />

        {vendorBalances.length === 0 ? (
          <EmptyState
            icon={<Receipt size={20} />}
            title="No awarded vendors yet"
            description="Select winning quotations inside the Vendors tab to unlock contract tracking and invoices."
            action={
              <Link to={`/weddings/${weddingId}/vendors`} className="no-underline">
                <Button variant="secondary" size="sm">
                  Go to Vendors →
                </Button>
              </Link>
            }
          />
        ) : (
          <DataTable
            headers={[
              'Vendor / Slot',
              'Agreed Base',
              'Approved Extras',
              'Expected Total',
              'Billed Invoice',
              'Discrepancy',
              'Paid',
              'Remaining Payable',
              'Invoice',
            ]}
          >
            {vendorBalances.map((vb) => {
              const inv = invoiceByAward.get(vb.award_id)
              const baseDiff = inv ? inv.billed_base_paise - vb.agreed_paise : 0
              const extraDiff = inv ? inv.billed_extra_paise - vb.approved_extra_paise : 0

              return (
                <tr key={vb.award_id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#29211C]">{awardLabel(vb.award_id)}</div>
                    <div className="mt-0.5 text-xs text-[#615349]">Due {formatDateIST(vb.due_on)}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{formatINR(vb.agreed_paise)}</td>
                  <td className="px-4 py-3 tabular-nums">{formatINR(vb.approved_extra_paise)}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(vb.expected_paise)}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {inv ? (
                      <div>
                        <div className="font-semibold">{formatINR(vb.billed_paise ?? 0)}</div>
                        <div className="mt-0.5 text-xs text-[#615349]">
                          #{inv.invoice_number} ({formatINR(inv.billed_base_paise)} +{' '}
                          {formatINR(inv.billed_extra_paise)})
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-[#615349]">Forecast only (missing)</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums">
                    {vb.discrepancy_paise === null ? (
                      '—'
                    ) : vb.discrepancy_paise === 0 ? (
                      <Badge tone="mocha">
                        <CheckCircle2 size={12} /> Matched
                      </Badge>
                    ) : (
                      <div className="space-y-0.5 font-medium text-[#A62626]">
                        <div className="inline-flex items-center gap-1">
                          <AlertTriangle size={13} /> {formatINR(vb.discrepancy_paise)}
                        </div>
                        {baseDiff !== 0 && <div>Base Δ {formatINR(baseDiff)}</div>}
                        {extraDiff !== 0 && <div>Extra Δ {formatINR(extraDiff)}</div>}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#6F4E37] tabular-nums">
                    {formatINR(vb.paid_paise)}
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(vb.outstanding_paise)}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className="mb-1.5">
                      <Badge tone={statusTone(vb.invoice_status)}>{vb.invoice_status}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {vb.invoice_status !== 'approved' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => loadAwardIntoInvoiceForm(vb)}
                        >
                          {inv ? 'Edit draft' : 'Add invoice'}
                        </Button>
                      )}
                      {inv && inv.status === 'draft' && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={approvingInvId === inv.id}
                          onClick={() => void handleApproveInvoice(inv.id)}
                        >
                          {approvingInvId === inv.id ? 'Approving…' : 'Approve'}
                        </Button>
                      )}
                      {inv?.pdf_path && (
                        <Button
                          variant="lavender"
                          size="sm"
                          aria-label={`Open invoice PDF for ${awardLabel(vb.award_id)}`}
                          onClick={async () => {
                            try {
                              const url = await getInvoicePdfUrl(weddingId!, inv.pdf_path!)
                              window.open(url, '_blank', 'noopener,noreferrer')
                            } catch (err) {
                              setActionError(err instanceof AppError ? err.message : 'Unable to open PDF.')
                            }
                          }}
                        >
                          <FileText size={13} />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        )}

        {weddingConfirmed && awards.length > 0 && (
          <form className="grid gap-4 border-t border-[#E5E4E2] pt-5 sm:grid-cols-3" onSubmit={handleSaveInvoice}>
            <div className="sm:col-span-3">
              <h3 className="font-editorial text-lg font-semibold text-[#29211C]">
                Save / Update Draft Vendor Invoice
              </h3>
            </div>

            <Field label="Vendor award *">
              <Select required value={invAwardId} onChange={(e) => setInvAwardId(e.target.value)}>
                {awards.map((a) => (
                  <option key={a.id} value={a.id}>
                    {awardLabel(a.id)}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Invoice number *">
              <Input
                required
                value={invNumber}
                onChange={(e) => setInvNumber(e.target.value)}
                placeholder="e.g. INV-HF-2027-01"
              />
            </Field>

            <Field label="Due date (IST) *">
              <Input required type="date" value={invDueOn} onChange={(e) => setInvDueOn(e.target.value)} />
            </Field>

            <Field label="Billed base (₹ INR) *">
              <Input
                required
                value={invBaseInr}
                onChange={(e) => setInvBaseInr(e.target.value)}
                placeholder="660000"
              />
            </Field>

            <Field label="Billed extras (₹ INR) *">
              <Input
                required
                value={invExtraInr}
                onChange={(e) => setInvExtraInr(e.target.value)}
                placeholder="99000"
              />
            </Field>

            <Field label="Invoice PDF (optional)">
              <div className="flex min-h-[40px] items-center rounded-[10px] border border-dashed border-[#E5E4E2] bg-[#FAF9F7] px-3 py-1.5 text-xs text-[#615349]">
                <Upload size={14} className="mr-2 shrink-0 text-[#6F4E37]" />
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={uploadingPdf}
                  onChange={(e) => void handleInvoicePdfUpload(e)}
                  className="w-full text-xs file:mr-2 file:rounded-md file:border-0 file:bg-[#E6E0F0] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-[#29211C]"
                />
              </div>
            </Field>

            <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
              <Button type="submit" disabled={savingInvoice || uploadingPdf}>
                {savingInvoice ? 'Saving draft…' : 'Save draft invoice'}
              </Button>
              {invPdfPath && <Badge tone="mocha">PDF attached</Badge>}
            </div>
          </form>
        )}
      </Card>

      {/* Extra Charges & Additional Guests */}
      <Card className="space-y-5">
        <CardHeader
          title="Additional Expenses & Extra Guest Charges"
          subtitle="Track extra plates or operational additions with independent vendor cost and client charge. Pending items are excluded until approved."
        />

        {extras.length > 0 && (
          <DataTable
            headers={[
              'Description',
              'Linked vendor',
              'Qty',
              'Vendor cost',
              'Client charge',
              'Due',
              'Status',
              'Action',
            ]}
          >
            {extras.map((ex) => (
              <tr key={ex.id} className="hover:bg-[#FAF9F7]">
                <td className="px-4 py-3 font-medium text-[#29211C]">{ex.description}</td>
                <td className="px-4 py-3 text-sm text-[#615349]">
                  {ex.award_id ? awardLabel(ex.award_id) : 'Internal agency cost'}
                </td>
                <td className="px-4 py-3 tabular-nums">{ex.quantity}</td>
                <td className="px-4 py-3 tabular-nums">{formatINR(ex.quantity * ex.unit_cost_paise)}</td>
                <td className="px-4 py-3 tabular-nums">{formatINR(ex.quantity * ex.unit_charge_paise)}</td>
                <td className="px-4 py-3 text-sm text-[#615349]">{formatDateIST(ex.due_on)}</td>
                <td className="px-4 py-3">
                  <Badge tone={statusTone(ex.status)}>{ex.status}</Badge>
                </td>
                <td className="px-4 py-3">
                  {ex.status === 'pending' ? (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={decidingExtraId === ex.id}
                        onClick={() => void handleDecideExtra(ex.id, 'approved')}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={decidingExtraId === ex.id}
                        onClick={() => void handleDecideExtra(ex.id, 'rejected')}
                      >
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-[#615349]">—</span>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}

        {weddingConfirmed && (
          <form className="grid gap-4 border-t border-[#E5E4E2] pt-5 sm:grid-cols-3" onSubmit={handleCreateExtra}>
            <div className="sm:col-span-3">
              <h3 className="font-editorial text-lg font-semibold text-[#29211C]">
                Add Extra Charge / Expense
              </h3>
            </div>

            <Field label="Description *" className="sm:col-span-2">
              <Input
                required
                value={exDesc}
                onChange={(e) => setExDesc(e.target.value)}
                placeholder="e.g. 60 additional banquet plates @ ₹1,650"
              />
            </Field>

            <Field label="Linked vendor (blank = internal)">
              <Select value={exAwardId} onChange={(e) => setExAwardId(e.target.value)}>
                <option value="">Internal operational expense</option>
                {awards.map((a) => (
                  <option key={a.id} value={a.id}>
                    {awardLabel(a.id)}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Quantity *">
              <Input
                required
                type="number"
                min={1}
                step={1}
                value={exQty}
                onChange={(e) => setExQty(e.target.value)}
              />
            </Field>

            <Field label="Unit vendor cost (₹ INR) *">
              <Input
                required
                value={exCostInr}
                onChange={(e) => setExCostInr(e.target.value)}
                placeholder="1650"
              />
            </Field>

            <Field label="Unit client charge (₹ INR) *">
              <Input
                required
                value={exChargeInr}
                onChange={(e) => setExChargeInr(e.target.value)}
                placeholder="1650"
              />
            </Field>

            <Field label="Due date (IST) *">
              <Input required type="date" value={exDueOn} onChange={(e) => setExDueOn(e.target.value)} />
            </Field>

            <div className="flex items-end sm:col-span-2">
              <Button type="submit" disabled={savingExtra}>
                {savingExtra ? 'Adding…' : 'Log pending extra'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Immutable Payment Ledger & Recording */}
      <div className="grid gap-6 lg:grid-cols-2">
        {weddingConfirmed && (
          <Card className="space-y-4">
            <CardHeader
              title="Record Payment (Immutable Ledger)"
              subtitle="Stable idempotency keys guard against accidental double-posting on retries."
            />
            <form className="grid gap-4" onSubmit={handleRecordPayment}>
              <Field label="Payment kind *">
                <Select value={payKind} onChange={(e) => setPayKind(e.target.value as PaymentKind)}>
                  <option value="client_milestone">Client milestone (advance / final)</option>
                  <option value="client_extra">Client approved extra</option>
                  <option value="vendor_advance">Vendor advance (before invoice approval)</option>
                  <option value="vendor_settlement">Vendor settlement (approved invoice)</option>
                </Select>
              </Field>

              <Field label="Target *">
                <Select required value={payTargetId} onChange={(e) => setPayTargetId(e.target.value)}>
                  {targetOptions.length === 0 && <option value="">No eligible target available</option>}
                  {targetOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Amount (₹ INR) *">
                  <Input
                    required
                    value={payAmountInr}
                    onChange={(e) => setPayAmountInr(e.target.value)}
                    placeholder="300000"
                  />
                </Field>

                <Field label="Paid at (IST) *">
                  <Input
                    required
                    type="datetime-local"
                    value={payPaidAtLocal}
                    onChange={(e) => setPayPaidAtLocal(e.target.value)}
                  />
                </Field>
              </div>

              <Field label="Receipt / UTR reference *">
                <Input
                  required
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="e.g. NEFT-VENDOR-ADV-01"
                />
              </Field>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="submit" disabled={recordingPay || targetOptions.length === 0}>
                  {recordingPay ? 'Recording…' : 'Record payment'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPayIdemKey(crypto.randomUUID())
                    setPayPaidAtLocal(nowDatetimeLocalIST())
                    setActionError('')
                  }}
                >
                  New attempt key
                </Button>
                <span className="font-mono text-xs text-[#615349]">Key: {payIdemKey.slice(0, 8)}…</span>
              </div>
            </form>
          </Card>
        )}

        <Card className={`space-y-4 ${weddingConfirmed ? '' : 'lg:col-span-2'}`}>
          <CardHeader
            title={`Payment Ledger (${payments.length})`}
            subtitle="Append-only financial history anchored to this wedding."
          />
          {payments.length === 0 ? (
            <EmptyState
              title="No payments recorded yet"
              description="Booking deposits, milestone receipts, and vendor disbursements appear here chronologically."
            />
          ) : (
            <DataTable headers={['Date (IST)', 'Kind', 'Reference', 'Amount']}>
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3 text-xs text-[#615349]">{formatDateTimeIST(p.paid_at)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={p.kind.startsWith('client') ? 'lavender' : 'mocha'}>
                      {p.kind.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#29211C]">{p.reference}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(p.amount_paise)}</td>
                </tr>
              ))}
            </DataTable>
          )}
        </Card>
      </div>

      {/* Staff Work Logs */}
      <Card className="space-y-5">
        <CardHeader
          title="Staff Work Logs & Internal Labour"
          subtitle="Track internal planner and production hours allocated to wedding profitability."
        />
        {workLogs.length > 0 && (
          <DataTable headers={['Date', 'Staff', 'Minutes', 'Hourly rate', 'Labour cost', 'Description']}>
            {workLogs.map((wl) => (
              <tr key={wl.id} className="hover:bg-[#FAF9F7]">
                <td className="px-4 py-3 text-sm text-[#615349]">{formatDateIST(wl.work_date)}</td>
                <td className="px-4 py-3 text-sm font-medium text-[#29211C]">
                  {staffById.get(wl.staff_id) ?? 'Staff'}
                </td>
                <td className="px-4 py-3 tabular-nums">{wl.minutes}m</td>
                <td className="px-4 py-3 tabular-nums">{formatINR(wl.hourly_rate_paise)}/hr</td>
                <td className="px-4 py-3 font-semibold tabular-nums">
                  {formatINR(Math.round((wl.minutes * wl.hourly_rate_paise) / 60))}
                </td>
                <td className="px-4 py-3 text-sm text-[#615349]">{wl.description}</td>
              </tr>
            ))}
          </DataTable>
        )}

        {weddingConfirmed && (
          <form className="grid gap-4 border-t border-[#E5E4E2] pt-5 sm:grid-cols-4" onSubmit={handleAddWorkLog}>
            <Field label="Staff *">
              <Select required value={wlStaffId} onChange={(e) => setWlStaffId(e.target.value)}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.display_name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Work date *">
              <Input required type="date" value={wlDate} onChange={(e) => setWlDate(e.target.value)} />
            </Field>
            <Field label="Minutes (1–1440) *">
              <Input
                required
                type="number"
                min={1}
                max={1440}
                value={wlMinutes}
                onChange={(e) => setWlMinutes(e.target.value)}
              />
            </Field>
            <Field label="Hourly rate (₹) *">
              <Input required value={wlRateInr} onChange={(e) => setWlRateInr(e.target.value)} />
            </Field>
            <Field label="Description *" className="sm:col-span-3">
              <Input
                required
                value={wlDesc}
                onChange={(e) => setWlDesc(e.target.value)}
                placeholder="On-site production & coordination"
              />
            </Field>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={savingWorkLog}>
                {savingWorkLog ? 'Logging…' : 'Add work log'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  )
}
