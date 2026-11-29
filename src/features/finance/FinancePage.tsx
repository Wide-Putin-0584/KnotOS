import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, FileText, Upload } from 'lucide-react'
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
    return (
      <section className="card">
        <p>Loading wedding financial reconciliation…</p>
      </section>
    )
  }

  if (loadError) {
    return (
      <section className="card space-y-3">
        <p role="alert" className="text-red-700">{loadError}</p>
        <button type="button" onClick={() => { setLoading(true); void loadAll() }}>Retry</button>
      </section>
    )
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>Wedding finance & reconciliation</h1>
          <p className="text-sm opacity-75">
            Client milestones, approved extras, vendor invoices, immutable payment ledger, and wedding P&amp;L.
          </p>
        </div>
        {summary && (
          <span
            className={`rounded px-3 py-1 text-xs font-semibold uppercase ${
              summary.finalized ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
            }`}
          >
            {summary.finalized ? 'Finalized profit' : 'Projected profit'}
          </span>
        )}
      </header>

      {!weddingConfirmed && (
        <div role="status" className="card border-amber-600/30 bg-amber-50/70 text-sm">
          Wedding is currently <strong>{outlet?.wedding.status}</strong>. Financial ledger entries, extras, and
          invoices activate after booking confirmation. <Link to={`/weddings/${weddingId}`}>Confirm wedding →</Link>
        </div>
      )}

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card">
            <div className="text-xs uppercase opacity-70">Contract + billable extras</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(summary.revenue_paise)}</div>
            <p className="text-xs opacity-75">
              Collected {formatINR(summary.client_paid_paise)} · Receivable {formatINR(summary.receivable_paise)}
            </p>
          </div>
          <div className="card">
            <div className="text-xs uppercase opacity-70">Committed vendor cost</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(summary.vendor_cost_paise)}</div>
            <p className="text-xs opacity-75">
              Paid {formatINR(summary.vendor_paid_paise)} · Payable {formatINR(summary.vendor_outstanding_paise)}
            </p>
          </div>
          <div className="card">
            <div className="text-xs uppercase opacity-70">Internal extras &amp; labour</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">
              {formatINR(summary.internal_extra_cost_paise + summary.labour_cost_paise)}
            </div>
            <p className="text-xs opacity-75">
              Internal {formatINR(summary.internal_extra_cost_paise)} · Labour {formatINR(summary.labour_cost_paise)}
            </p>
          </div>
          <div className={`card ${summary.profit_paise < 0 ? 'border-red-700/40 bg-red-50/60' : ''}`}>
            <div className="text-xs uppercase opacity-70">
              {summary.finalized ? 'Finalized profit' : 'Projected profit'}
            </div>
            <div className={`mt-1 text-2xl font-semibold tabular-nums ${summary.profit_paise < 0 ? 'text-red-800' : ''}`}>
              {formatINR(summary.profit_paise)}
            </div>
            <p className="text-xs opacity-75">
              Margin: {summary.margin_pct !== null ? `${summary.margin_pct.toFixed(1)}%` : '—'}
            </p>
          </div>
        </div>
      )}

      {actionError && <p role="alert" className="card border-red-700/30 bg-red-50 text-sm text-red-800">{actionError}</p>}
      {actionStatus && <p role="status" className="card border-emerald-700/30 bg-emerald-50 text-sm text-emerald-900">{actionStatus}</p>}

      {/* Client Receivables & Milestones */}
      <article className="card space-y-3 overflow-x-auto">
        <h2>Client milestones &amp; receivables</h2>
        {receivables.length === 0 ? (
          <p className="text-sm opacity-75">No client milestones or billable extras generated yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Due date (IST)</th>
                <th>Amount</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {receivables.map((rec) => (
                <tr key={`${rec.kind}-${rec.target_id}`}>
                  <td className="font-medium">{rec.label}</td>
                  <td className="text-sm">{formatDateIST(rec.due_on)}</td>
                  <td className="tabular-nums">{formatINR(rec.amount_paise)}</td>
                  <td className="tabular-nums text-emerald-800">{formatINR(rec.paid_paise)}</td>
                  <td className="tabular-nums font-semibold">{formatINR(rec.outstanding_paise)}</td>
                  <td>
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium uppercase ${
                        rec.status === 'paid'
                          ? 'bg-emerald-100 text-emerald-900'
                          : rec.status === 'overdue'
                            ? 'bg-red-100 text-red-900'
                            : rec.status === 'partial'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </article>

      {/* Vendor Reconciliation & Invoices */}
      <article className="card space-y-4">
        <div>
          <h2>Vendor reconciliation &amp; invoices</h2>
          <p className="text-xs opacity-75">
            Compare agreed quote baseline + approved extras against billed vendor invoices. Approval requires an exact
            match.
          </p>
        </div>

        {vendorBalances.length === 0 ? (
          <p className="text-sm opacity-75">
            No awarded vendors yet. Select winning quotations in <Link to={`/weddings/${weddingId}/vendors`}>Vendors →</Link>
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Vendor / Slot</th>
                  <th>Agreed Base</th>
                  <th>Approved Extras</th>
                  <th>Expected Total</th>
                  <th>Billed Invoice</th>
                  <th>Discrepancy</th>
                  <th>Paid</th>
                  <th>Remaining Payable</th>
                  <th>Invoice</th>
                </tr>
              </thead>
              <tbody>
                {vendorBalances.map((vb) => {
                  const inv = invoiceByAward.get(vb.award_id)
                  const baseDiff = inv ? inv.billed_base_paise - vb.agreed_paise : 0
                  const extraDiff = inv ? inv.billed_extra_paise - vb.approved_extra_paise : 0

                  return (
                    <tr key={vb.award_id}>
                      <td>
                        <div className="font-medium">{awardLabel(vb.award_id)}</div>
                        <div className="text-xs opacity-75">Due {formatDateIST(vb.due_on)}</div>
                      </td>
                      <td className="tabular-nums">{formatINR(vb.agreed_paise)}</td>
                      <td className="tabular-nums">{formatINR(vb.approved_extra_paise)}</td>
                      <td className="tabular-nums font-semibold">{formatINR(vb.expected_paise)}</td>
                      <td className="tabular-nums">
                        {inv ? (
                          <div>
                            <div className="font-semibold">{formatINR(vb.billed_paise ?? 0)}</div>
                            <div className="text-xs opacity-75">
                              #{inv.invoice_number} ({formatINR(inv.billed_base_paise)} + {formatINR(inv.billed_extra_paise)})
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs opacity-65">Forecast only (missing)</span>
                        )}
                      </td>
                      <td className="tabular-nums text-xs">
                        {vb.discrepancy_paise === null ? (
                          '—'
                        ) : vb.discrepancy_paise === 0 ? (
                          <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                            <CheckCircle2 size={13} /> Matched
                          </span>
                        ) : (
                          <div className="text-red-800 font-medium">
                            <div className="inline-flex items-center gap-1">
                              <AlertTriangle size={13} /> {formatINR(vb.discrepancy_paise)}
                            </div>
                            {baseDiff !== 0 && <div>Base Δ {formatINR(baseDiff)}</div>}
                            {extraDiff !== 0 && <div>Extra Δ {formatINR(extraDiff)}</div>}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums text-emerald-800">{formatINR(vb.paid_paise)}</td>
                      <td className="tabular-nums font-semibold">{formatINR(vb.outstanding_paise)}</td>
                      <td className="space-y-1 text-xs">
                        <div className="capitalize font-medium">{vb.invoice_status}</div>
                        <div className="flex flex-wrap gap-1.5">
                          {vb.invoice_status !== 'approved' && (
                            <button type="button" onClick={() => loadAwardIntoInvoiceForm(vb)}>
                              {inv ? 'Edit draft' : 'Add invoice'}
                            </button>
                          )}
                          {inv && inv.status === 'draft' && (
                            <button
                              type="button"
                              disabled={approvingInvId === inv.id}
                              onClick={() => void handleApproveInvoice(inv.id)}
                            >
                              {approvingInvId === inv.id ? 'Approving…' : 'Approve'}
                            </button>
                          )}
                          {inv?.pdf_path && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const url = await getInvoicePdfUrl(weddingId!, inv.pdf_path!)
                                  window.open(url, '_blank', 'noopener,noreferrer')
                                } catch (err) {
                                  setActionError(err instanceof AppError ? err.message : 'Unable to open PDF.')
                                }
                              }}
                            >
                              <FileText size={12} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {weddingConfirmed && awards.length > 0 && (
          <form className="grid gap-4 border-t pt-4 sm:grid-cols-3" onSubmit={handleSaveInvoice}>
            <h3 className="col-span-full">Save / update draft vendor invoice</h3>

            <label>
              Vendor award *
              <select required value={invAwardId} onChange={(e) => setInvAwardId(e.target.value)}>
                {awards.map((a) => (
                  <option key={a.id} value={a.id}>{awardLabel(a.id)}</option>
                ))}
              </select>
            </label>

            <label>
              Invoice number *
              <input
                required
                value={invNumber}
                onChange={(e) => setInvNumber(e.target.value)}
                placeholder="e.g. INV-HF-2027-01"
              />
            </label>

            <label>
              Due date (IST) *
              <input required type="date" value={invDueOn} onChange={(e) => setInvDueOn(e.target.value)} />
            </label>

            <label>
              Billed base (₹ INR) *
              <input required value={invBaseInr} onChange={(e) => setInvBaseInr(e.target.value)} placeholder="660000" />
            </label>

            <label>
              Billed extras (₹ INR) *
              <input required value={invExtraInr} onChange={(e) => setInvExtraInr(e.target.value)} placeholder="99000" />
            </label>

            <label className="flex flex-col justify-end text-xs">
              <span className="inline-flex items-center gap-1"><Upload size={13} /> Invoice PDF (optional)</span>
              <input type="file" accept="application/pdf" disabled={uploadingPdf} onChange={(e) => void handleInvoicePdfUpload(e)} />
            </label>

            <div className="col-span-full flex flex-wrap items-center gap-3">
              <button type="submit" disabled={savingInvoice || uploadingPdf}>
                {savingInvoice ? 'Saving draft…' : 'Save draft invoice'}
              </button>
              {invPdfPath && <span className="text-xs text-emerald-800">PDF attached</span>}
            </div>
          </form>
        )}
      </article>

      {/* Extra Charges & Additional Guests */}
      <article className="card space-y-4">
        <div>
          <h2>Additional expenses &amp; extra guest charges</h2>
          <p className="text-xs opacity-75">
            Track extra plates or operational additions with independent vendor cost and client charge. Pending items are
            excluded until approved.
          </p>
        </div>

        {extras.length > 0 && (
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Linked vendor</th>
                  <th>Qty</th>
                  <th>Vendor cost</th>
                  <th>Client charge</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {extras.map((ex) => (
                  <tr key={ex.id}>
                    <td className="font-medium">{ex.description}</td>
                    <td className="text-sm">{ex.award_id ? awardLabel(ex.award_id) : 'Internal agency cost'}</td>
                    <td className="tabular-nums">{ex.quantity}</td>
                    <td className="tabular-nums">{formatINR(ex.quantity * ex.unit_cost_paise)}</td>
                    <td className="tabular-nums">{formatINR(ex.quantity * ex.unit_charge_paise)}</td>
                    <td className="text-sm">{formatDateIST(ex.due_on)}</td>
                    <td>
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium uppercase ${
                          ex.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-900'
                            : ex.status === 'rejected'
                              ? 'bg-red-100 text-red-900'
                              : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {ex.status}
                      </span>
                    </td>
                    <td className="flex flex-wrap gap-1.5">
                      {ex.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={decidingExtraId === ex.id}
                            onClick={() => void handleDecideExtra(ex.id, 'approved')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={decidingExtraId === ex.id}
                            onClick={() => void handleDecideExtra(ex.id, 'rejected')}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {weddingConfirmed && (
          <form className="grid gap-4 border-t pt-4 sm:grid-cols-3" onSubmit={handleCreateExtra}>
            <h3 className="col-span-full">Add extra charge / expense</h3>

            <label className="sm:col-span-2">
              Description *
              <input
                required
                value={exDesc}
                onChange={(e) => setExDesc(e.target.value)}
                placeholder="e.g. 60 additional banquet plates @ ₹1,650"
              />
            </label>

            <label>
              Linked vendor (blank = internal)
              <select value={exAwardId} onChange={(e) => setExAwardId(e.target.value)}>
                <option value="">Internal operational expense</option>
                {awards.map((a) => (
                  <option key={a.id} value={a.id}>{awardLabel(a.id)}</option>
                ))}
              </select>
            </label>

            <label>
              Quantity *
              <input required type="number" min={1} step={1} value={exQty} onChange={(e) => setExQty(e.target.value)} />
            </label>

            <label>
              Unit vendor cost (₹ INR) *
              <input required value={exCostInr} onChange={(e) => setExCostInr(e.target.value)} placeholder="1650" />
            </label>

            <label>
              Unit client charge (₹ INR) *
              <input required value={exChargeInr} onChange={(e) => setExChargeInr(e.target.value)} placeholder="1650" />
            </label>

            <label>
              Due date (IST) *
              <input required type="date" value={exDueOn} onChange={(e) => setExDueOn(e.target.value)} />
            </label>

            <div className="col-span-full">
              <button type="submit" disabled={savingExtra}>
                {savingExtra ? 'Adding…' : 'Log pending extra'}
              </button>
            </div>
          </form>
        )}
      </article>

      {/* Immutable Payment Ledger & Recording */}
      <div className="grid gap-6 lg:grid-cols-2">
        {weddingConfirmed && (
          <form className="card grid gap-4" onSubmit={handleRecordPayment}>
            <h2>Record payment (immutable ledger)</h2>

            <label>
              Payment kind *
              <select value={payKind} onChange={(e) => setPayKind(e.target.value as PaymentKind)}>
                <option value="client_milestone">Client milestone (advance / final)</option>
                <option value="client_extra">Client approved extra</option>
                <option value="vendor_advance">Vendor advance (before invoice approval)</option>
                <option value="vendor_settlement">Vendor settlement (approved invoice)</option>
              </select>
            </label>

            <label>
              Target *
              <select required value={payTargetId} onChange={(e) => setPayTargetId(e.target.value)}>
                {targetOptions.length === 0 && <option value="">No eligible target available</option>}
                {targetOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
            </label>

            <label>
              Amount (₹ INR) *
              <input required value={payAmountInr} onChange={(e) => setPayAmountInr(e.target.value)} placeholder="300000" />
            </label>

            <label>
              Receipt / UTR reference *
              <input
                required
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g. NEFT-VENDOR-ADV-01"
              />
            </label>

            <label>
              Paid at (IST) *
              <input
                required
                type="datetime-local"
                value={payPaidAtLocal}
                onChange={(e) => setPayPaidAtLocal(e.target.value)}
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={recordingPay || targetOptions.length === 0}>
                {recordingPay ? 'Recording…' : 'Record payment'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPayIdemKey(crypto.randomUUID())
                  setPayPaidAtLocal(nowDatetimeLocalIST())
                  setActionError('')
                }}
              >
                New attempt key
              </button>
              <span className="text-xs opacity-65">Key: {payIdemKey.slice(0, 8)}…</span>
            </div>
          </form>
        )}

        <article className="card space-y-3 overflow-x-auto">
          <h2>Payment ledger ({payments.length})</h2>
          {payments.length === 0 ? (
            <p className="text-sm opacity-75">No payments recorded yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Date (IST)</th>
                  <th>Kind</th>
                  <th>Reference</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="text-xs">{formatDateTimeIST(p.paid_at)}</td>
                    <td className="text-xs uppercase">{p.kind.replace('_', ' ')}</td>
                    <td className="font-mono text-xs">{p.reference}</td>
                    <td className="tabular-nums font-semibold">{formatINR(p.amount_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>
      </div>

      {/* Staff Work Logs */}
      <article className="card space-y-4">
        <h2>Staff work logs &amp; internal labour</h2>
        {workLogs.length > 0 && (
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Staff</th>
                  <th>Minutes</th>
                  <th>Hourly rate</th>
                  <th>Labour cost</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {workLogs.map((wl) => (
                  <tr key={wl.id}>
                    <td className="text-sm">{formatDateIST(wl.work_date)}</td>
                    <td className="text-sm">{staffById.get(wl.staff_id) ?? 'Staff'}</td>
                    <td className="tabular-nums">{wl.minutes}m</td>
                    <td className="tabular-nums">{formatINR(wl.hourly_rate_paise)}/hr</td>
                    <td className="tabular-nums font-semibold">
                      {formatINR(Math.round((wl.minutes * wl.hourly_rate_paise) / 60))}
                    </td>
                    <td className="text-sm">{wl.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {weddingConfirmed && (
          <form className="grid gap-3 border-t pt-4 sm:grid-cols-4" onSubmit={handleAddWorkLog}>
            <label>
              Staff *
              <select required value={wlStaffId} onChange={(e) => setWlStaffId(e.target.value)}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>{s.display_name}</option>
                ))}
              </select>
            </label>
            <label>
              Work date *
              <input required type="date" value={wlDate} onChange={(e) => setWlDate(e.target.value)} />
            </label>
            <label>
              Minutes (1–1440) *
              <input required type="number" min={1} max={1440} value={wlMinutes} onChange={(e) => setWlMinutes(e.target.value)} />
            </label>
            <label>
              Hourly rate (₹) *
              <input required value={wlRateInr} onChange={(e) => setWlRateInr(e.target.value)} />
            </label>
            <label className="sm:col-span-3">
              Description *
              <input required value={wlDesc} onChange={(e) => setWlDesc(e.target.value)} placeholder="On-site production & coordination" />
            </label>
            <div className="flex items-end">
              <button type="submit" disabled={savingWorkLog}>
                {savingWorkLog ? 'Logging…' : 'Add work log'}
              </button>
            </div>
          </form>
        )}
      </article>
    </section>
  )
}
