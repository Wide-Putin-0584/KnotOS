import type { Database, Json } from '../../types/database'
import type {
  Extra,
  ExtraInput,
  Invoice,
  InvoiceInput,
  ISODate,
  Milestone,
  Payment,
  PaymentInput,
  Receivable,
  SeasonRow,
  UUID,
  VendorBalance,
  VendorPerformance,
  WeddingFinancials,
  WeddingStatus,
  WorkLog,
  WorkLogInput,
} from '../../types/domain'
import { AppError, mapSupabaseError, requireSupabase, toSafeNumber } from '../../lib/errors'

type MilestoneRow = Database['public']['Tables']['milestones']['Row']
type PaymentRow = Database['public']['Tables']['payments']['Row']
type ExtraRow = Database['public']['Tables']['extras']['Row']
type InvoiceRow = Database['public']['Tables']['invoices']['Row']
type WorkLogRow = Database['public']['Tables']['work_logs']['Row']

function toJsonObject(input: Record<string, unknown>): { [key: string]: Json | undefined } {
  const out: { [key: string]: Json | undefined } = {}
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined) out[k] = v as Json
  }
  return out
}

function normalizeMilestone(row: MilestoneRow): Milestone {
  return { ...row, amount_paise: toSafeNumber(row.amount_paise, 'amount_paise') }
}

function normalizePayment(row: PaymentRow): Payment {
  return { ...row, amount_paise: toSafeNumber(row.amount_paise, 'amount_paise') }
}

function normalizeExtra(row: ExtraRow): Extra {
  return {
    ...row,
    unit_cost_paise: toSafeNumber(row.unit_cost_paise, 'unit_cost_paise'),
    unit_charge_paise: toSafeNumber(row.unit_charge_paise, 'unit_charge_paise'),
  }
}

function normalizeInvoice(row: InvoiceRow): Invoice {
  return {
    ...row,
    billed_base_paise: toSafeNumber(row.billed_base_paise, 'billed_base_paise'),
    billed_extra_paise: toSafeNumber(row.billed_extra_paise, 'billed_extra_paise'),
  }
}

function normalizeWorkLog(row: WorkLogRow): WorkLog {
  return {
    ...row,
    hourly_rate_paise: toSafeNumber(row.hourly_rate_paise, 'hourly_rate_paise'),
  }
}

function normalizeVendorBalance(raw: Record<string, unknown>): VendorBalance {
  return {
    wedding_id: String(raw.wedding_id),
    award_id: String(raw.award_id),
    agreed_paise: toSafeNumber(raw.agreed_paise, 'agreed_paise'),
    approved_extra_paise: toSafeNumber(raw.approved_extra_paise, 'approved_extra_paise'),
    expected_paise: toSafeNumber(raw.expected_paise, 'expected_paise'),
    billed_paise: raw.billed_paise == null ? null : toSafeNumber(raw.billed_paise, 'billed_paise'),
    paid_paise: toSafeNumber(raw.paid_paise, 'paid_paise'),
    outstanding_paise: toSafeNumber(raw.outstanding_paise, 'outstanding_paise'),
    due_on: String(raw.due_on),
    invoice_status: raw.invoice_status as VendorBalance['invoice_status'],
    discrepancy_paise:
      raw.discrepancy_paise == null ? null : toSafeNumber(raw.discrepancy_paise, 'discrepancy_paise'),
  }
}

function normalizeReceivable(raw: Record<string, unknown>): Receivable {
  return {
    wedding_id: String(raw.wedding_id),
    target_id: String(raw.target_id),
    kind: raw.kind as Receivable['kind'],
    label: String(raw.label),
    amount_paise: toSafeNumber(raw.amount_paise, 'amount_paise'),
    paid_paise: toSafeNumber(raw.paid_paise, 'paid_paise'),
    outstanding_paise: toSafeNumber(raw.outstanding_paise, 'outstanding_paise'),
    due_on: String(raw.due_on),
    status: raw.status as Receivable['status'],
  }
}

function normalizeFinancials(raw: Record<string, unknown>): WeddingFinancials {
  return {
    wedding_id: String(raw.wedding_id),
    revenue_paise: toSafeNumber(raw.revenue_paise, 'revenue_paise'),
    client_paid_paise: toSafeNumber(raw.client_paid_paise, 'client_paid_paise'),
    receivable_paise: toSafeNumber(raw.receivable_paise, 'receivable_paise'),
    vendor_cost_paise: toSafeNumber(raw.vendor_cost_paise, 'vendor_cost_paise'),
    internal_extra_cost_paise: toSafeNumber(raw.internal_extra_cost_paise, 'internal_extra_cost_paise'),
    labour_cost_paise: toSafeNumber(raw.labour_cost_paise, 'labour_cost_paise'),
    vendor_paid_paise: toSafeNumber(raw.vendor_paid_paise, 'vendor_paid_paise'),
    vendor_outstanding_paise: toSafeNumber(raw.vendor_outstanding_paise, 'vendor_outstanding_paise'),
    profit_paise: toSafeNumber(raw.profit_paise, 'profit_paise'),
    margin_pct: raw.margin_pct == null ? null : Number(raw.margin_pct),
    finalized: Boolean(raw.finalized),
  }
}

export async function listMilestones(weddingId: UUID): Promise<Milestone[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('milestones')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('due_on', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load milestones.')
  return (data ?? []).map(normalizeMilestone)
}

export async function listPayments(weddingId: UUID): Promise<Payment[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('payments')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('paid_at', { ascending: false })

  if (error) throw mapSupabaseError(error, 'Failed to load payment ledger.')
  return (data ?? []).map(normalizePayment)
}

export async function recordPayment(weddingId: UUID, input: PaymentInput): Promise<Payment> {
  const client = requireSupabase()
  const payload = toJsonObject({
    kind: input.kind,
    amount_paise: input.amount_paise,
    reference: input.reference.trim(),
    idempotency_key: input.idempotency_key,
    paid_at: input.paid_at,
    milestone_id: input.kind === 'client_milestone' ? input.milestone_id : null,
    extra_id: input.kind === 'client_extra' ? input.extra_id : null,
    award_id:
      input.kind === 'vendor_advance' || input.kind === 'vendor_settlement' ? input.award_id : null,
  })

  const { data, error } = await client.rpc('record_payment', {
    p_wedding_id: weddingId,
    p_input: payload,
  })
  if (error) throw mapSupabaseError(error, 'Failed to record payment.')
  if (!data) throw new AppError('INVARIANT', 'No payment returned from record_payment.')
  return normalizePayment(data)
}

export async function listExtras(weddingId: UUID): Promise<Extra[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('extras')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('created_at', { ascending: false })

  if (error) throw mapSupabaseError(error, 'Failed to load extras.')
  return (data ?? []).map(normalizeExtra)
}

export async function createExtra(weddingId: UUID, input: ExtraInput): Promise<Extra> {
  const client = requireSupabase()
  const payload = toJsonObject({
    award_id: input.award_id ?? null,
    description: input.description.trim(),
    quantity: input.quantity,
    unit_cost_paise: input.unit_cost_paise,
    unit_charge_paise: input.unit_charge_paise,
    due_on: input.due_on,
  })

  const { data, error } = await client.rpc('create_extra', {
    p_wedding_id: weddingId,
    p_input: payload,
  })
  if (error) throw mapSupabaseError(error, 'Failed to create extra.')
  if (!data) throw new AppError('INVARIANT', 'No extra returned from create_extra.')
  return normalizeExtra(data)
}

export async function decideExtra(
  weddingId: UUID,
  extraId: UUID,
  decision: 'approved' | 'rejected',
): Promise<Extra> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('decide_extra', {
    p_wedding_id: weddingId,
    p_extra_id: extraId,
    p_decision: decision,
  })
  if (error) throw mapSupabaseError(error, 'Failed to update extra decision.')
  if (!data) throw new AppError('INVARIANT', 'No extra returned from decide_extra.')
  return normalizeExtra(data)
}

export async function listInvoices(weddingId: UUID): Promise<Invoice[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('invoices')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('due_on', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load vendor invoices.')
  return (data ?? []).map(normalizeInvoice)
}

export async function saveInvoice(weddingId: UUID, input: InvoiceInput): Promise<Invoice> {
  const client = requireSupabase()
  const payload = toJsonObject({
    award_id: input.award_id,
    invoice_number: input.invoice_number.trim(),
    billed_base_paise: input.billed_base_paise,
    billed_extra_paise: input.billed_extra_paise,
    due_on: input.due_on,
    pdf_path: input.pdf_path ?? null,
  })

  const { data, error } = await client.rpc('save_invoice', {
    p_wedding_id: weddingId,
    p_input: payload,
  })
  if (error) throw mapSupabaseError(error, 'Failed to save draft invoice.')
  if (!data) throw new AppError('INVARIANT', 'No invoice returned from save_invoice.')
  return normalizeInvoice(data)
}

export async function approveInvoice(weddingId: UUID, invoiceId: UUID): Promise<Invoice> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('approve_invoice', {
    p_wedding_id: weddingId,
    p_invoice_id: invoiceId,
  })
  if (error) throw mapSupabaseError(error, 'Failed to approve invoice.')
  if (!data) throw new AppError('INVARIANT', 'No invoice returned from approve_invoice.')
  return normalizeInvoice(data)
}

export async function listWorkLogs(weddingId: UUID): Promise<WorkLog[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('work_logs')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('work_date', { ascending: false })

  if (error) throw mapSupabaseError(error, 'Failed to load staff work logs.')
  return (data ?? []).map(normalizeWorkLog)
}

export async function addWorkLog(weddingId: UUID, input: WorkLogInput): Promise<WorkLog> {
  const client = requireSupabase()
  const description = input.description.trim()
  if (!description || input.minutes < 1 || input.minutes > 1440 || input.hourly_rate_paise < 0) {
    throw new AppError('VALIDATION', 'Enter valid minutes (1–1440), hourly rate, and description.')
  }

  const { data, error } = await client
    .from('work_logs')
    .insert({
      wedding_id: weddingId,
      staff_id: input.staff_id,
      work_date: input.work_date,
      minutes: input.minutes,
      hourly_rate_paise: input.hourly_rate_paise,
      description,
    })
    .select('*')
    .single()

  if (error) throw mapSupabaseError(error, 'Failed to add work log.')
  return normalizeWorkLog(data)
}

export async function getReconciliation(weddingId: UUID): Promise<{
  vendors: VendorBalance[]
  receivables: Receivable[]
  summary: WeddingFinancials
}> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_reconciliation', { p_wedding_id: weddingId })
  if (error) throw mapSupabaseError(error, 'Failed to load financial reconciliation.')

  const obj = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  const rawVendors = Array.isArray(obj.vendors) ? (obj.vendors as Record<string, unknown>[]) : []
  const rawRecs = Array.isArray(obj.receivables) ? (obj.receivables as Record<string, unknown>[]) : []
  const rawSummary = (typeof obj.summary === 'object' && obj.summary !== null ? obj.summary : {}) as Record<
    string,
    unknown
  >

  return {
    vendors: rawVendors.map(normalizeVendorBalance),
    receivables: rawRecs.map(normalizeReceivable),
    summary: normalizeFinancials(rawSummary),
  }
}

export async function getSeason(from: ISODate, to: ISODate): Promise<SeasonRow[]> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_season', { p_from: from, p_to: to })
  if (error) throw mapSupabaseError(error, 'Failed to load season analytics.')

  const arr = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
  return arr.map((row) => ({
    ...normalizeFinancials(row),
    couple_name: String(row.couple_name),
    city: String(row.city),
    start_date: String(row.start_date),
    status: String(row.status) as WeddingStatus,
  }))
}

export async function getVendorPerformance(from: ISODate, to: ISODate): Promise<VendorPerformance[]> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_vendor_performance', { p_from: from, p_to: to })
  if (error) throw mapSupabaseError(error, 'Failed to load vendor performance.')

  const arr = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
  return arr.map((row) => ({
    vendor_id: String(row.vendor_id),
    name: String(row.name),
    awarded_count: Number(row.awarded_count),
    checked_in_count: Number(row.checked_in_count),
    on_time_count: Number(row.on_time_count),
    late_count: Number(row.late_count),
    incident_count: Number(row.incident_count),
    on_time_pct: row.on_time_pct == null ? null : Number(row.on_time_pct),
  }))
}

export async function getUpcoming(days: number): Promise<{
  receivables: Receivable[]
  vendors: VendorBalance[]
}> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_upcoming', { p_days: days })
  if (error) throw mapSupabaseError(error, 'Failed to load upcoming dues.')

  const obj = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  const rawRecs = Array.isArray(obj.receivables) ? (obj.receivables as Record<string, unknown>[]) : []
  const rawVendors = Array.isArray(obj.vendors) ? (obj.vendors as Record<string, unknown>[]) : []

  return {
    receivables: rawRecs.map(normalizeReceivable),
    vendors: rawVendors.map(normalizeVendorBalance),
  }
}

const MAX_PDF_BYTES = 10 * 1024 * 1024

export async function uploadInvoicePdf(weddingId: UUID, file: File): Promise<string> {
  const client = requireSupabase()
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!isPdf) throw new AppError('VALIDATION', 'Only PDF files are accepted for invoice attachments.')
  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    throw new AppError('VALIDATION', 'PDF file must be under 10 MB.')
  }

  const objectPath = `${weddingId}/invoices/${crypto.randomUUID()}.pdf`
  const { error } = await client.storage
    .from('wedding-docs')
    .upload(objectPath, file, { contentType: 'application/pdf', upsert: false })

  if (error) throw mapSupabaseError(error, 'Failed to upload invoice PDF.')
  return objectPath
}

export async function getInvoicePdfUrl(weddingId: UUID, pdfPath: string): Promise<string> {
  const client = requireSupabase()
  if (!pdfPath.startsWith(`${weddingId}/invoices/`)) {
    throw new AppError('FORBIDDEN', 'Invoice attachment does not belong to this wedding.')
  }
  const { data, error } = await client.storage.from('wedding-docs').createSignedUrl(pdfPath, 300)
  if (error || !data?.signedUrl) {
    throw mapSupabaseError(error ?? new Error('Unable to generate signed URL'), 'Failed to open invoice PDF.')
  }
  return data.signedUrl
}

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function buildSeasonCsv(rows: SeasonRow[]): string {
  const headers = [
    'Wedding',
    'City',
    'Start Date',
    'Status',
    'Finalized',
    'Revenue (INR)',
    'Client Paid (INR)',
    'Receivable (INR)',
    'Vendor Cost (INR)',
    'Internal Extras (INR)',
    'Labour Cost (INR)',
    'Vendor Paid (INR)',
    'Vendor Payable (INR)',
    'Profit (INR)',
    'Margin %',
  ]
  const inr = (paise: number) => (paise / 100).toFixed(2)
  const lines = [headers.map(escapeCsvCell).join(',')]
  for (const r of rows) {
    lines.push(
      [
        r.couple_name,
        r.city,
        r.start_date,
        r.status,
        r.finalized ? 'Finalized' : 'Projected',
        inr(r.revenue_paise),
        inr(r.client_paid_paise),
        inr(r.receivable_paise),
        inr(r.vendor_cost_paise),
        inr(r.internal_extra_cost_paise),
        inr(r.labour_cost_paise),
        inr(r.vendor_paid_paise),
        inr(r.vendor_outstanding_paise),
        inr(r.profit_paise),
        r.margin_pct == null ? '' : r.margin_pct.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(','),
    )
  }
  return lines.join('\r\n')
}
