import type { Database, Json } from '../../types/database'
import type {
  Award,
  Checkin,
  Incident,
  IncidentInput,
  ISODateTime,
  Paise,
  QuoteInput,
  QuoteLine,
  Quotation,
  TimelineEvent,
  TimelineInput,
  UUID,
  Vendor,
  VendorSlot,
} from '../../types/domain'
import { AppError, mapSupabaseError, requireSupabase, toSafeNumber } from '../../lib/errors'

type QuotationRow = Database['public']['Tables']['quotations']['Row']
type AwardRow = Database['public']['Tables']['awards']['Row']

export interface VendorInput {
  name: string
  category: string
  contact_name?: string | null
  phone?: string | null
  email?: string | null
}

export interface VendorDirectoryStats {
  awardedCount: number
  checkedInCount: number
  onTimeCount: number
  lateCount: number
  incidentCount: number
  onTimePct: number | null
}

function toJsonObject(input: Record<string, unknown>): { [key: string]: Json | undefined } {
  const out: { [key: string]: Json | undefined } = {}
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined) out[k] = v as Json
  }
  return out
}

function normalizeLineItems(raw: Json): QuoteLine[] {
  if (!Array.isArray(raw)) return []
  const items: QuoteLine[] = []
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const rec = entry as Record<string, unknown>
    const label = typeof rec.label === 'string' ? rec.label : ''
    const qty = typeof rec.qty === 'number' ? rec.qty : Number(rec.qty)
    const unit = toSafeNumber(rec.unit_paise ?? 0, 'unit_paise')
    if (label && Number.isSafeInteger(qty) && qty > 0) {
      items.push({ label, qty, unit_paise: unit })
    }
  }
  return items
}

function normalizeQuotation(row: QuotationRow): Quotation {
  return {
    ...row,
    total_paise: row.total_paise === null ? null : toSafeNumber(row.total_paise, 'total_paise'),
    per_plate_paise: row.per_plate_paise === null ? null : toSafeNumber(row.per_plate_paise, 'per_plate_paise'),
    overtime_hour_paise:
      row.overtime_hour_paise === null ? null : toSafeNumber(row.overtime_hour_paise, 'overtime_hour_paise'),
    line_items: normalizeLineItems(row.line_items),
  }
}

function normalizeAward(row: AwardRow): Award {
  return {
    ...row,
    agreed_paise: toSafeNumber(row.agreed_paise, 'agreed_paise'),
  }
}

export async function listVendors(): Promise<Vendor[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('vendors')
    .select('*')
    .order('category', { ascending: true })
    .order('name', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load vendors.')
  return data ?? []
}

export async function createVendor(input: VendorInput): Promise<Vendor> {
  const client = requireSupabase()
  const name = input.name.trim()
  const category = input.category.trim().toLowerCase()
  if (!name || !category) {
    throw new AppError('VALIDATION', 'Vendor name and category are required.')
  }

  const { data, error } = await client
    .from('vendors')
    .insert({
      name,
      category,
      contact_name: input.contact_name?.trim() || null,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
    })
    .select('*')
    .single()

  if (error) throw mapSupabaseError(error, 'Failed to create vendor.')
  return data
}

export async function updateVendor(vendorId: UUID, patch: Partial<VendorInput>): Promise<Vendor> {
  const client = requireSupabase()
  const payload: Database['public']['Tables']['vendors']['Update'] = {}
  if (patch.name !== undefined) {
    const clean = patch.name.trim()
    if (!clean) throw new AppError('VALIDATION', 'Vendor name cannot be blank.')
    payload.name = clean
  }
  if (patch.category !== undefined) {
    const clean = patch.category.trim().toLowerCase()
    if (!clean) throw new AppError('VALIDATION', 'Category cannot be blank.')
    payload.category = clean
  }
  if (patch.contact_name !== undefined) payload.contact_name = patch.contact_name?.trim() || null
  if (patch.phone !== undefined) payload.phone = patch.phone?.trim() || null
  if (patch.email !== undefined) payload.email = patch.email?.trim() || null

  const { data, error } = await client
    .from('vendors')
    .update(payload)
    .eq('id', vendorId)
    .select('*')
    .single()

  if (error) throw mapSupabaseError(error, 'Failed to update vendor.')
  return data
}

export async function listVendorDirectoryStats(): Promise<Map<UUID, VendorDirectoryStats>> {
  const client = requireSupabase()
  const [awardsRes, quotesRes, checkinsRes, incidentsRes] = await Promise.all([
    client.from('awards').select('id, quote_id, expected_arrival_at'),
    client.from('quotations').select('id, vendor_id').eq('status', 'selected'),
    client.from('checkins').select('award_id, arrived_at'),
    client.from('incidents').select('award_id').not('award_id', 'is', null),
  ])

  if (awardsRes.error) throw mapSupabaseError(awardsRes.error, 'Failed to load vendor award stats.')
  if (quotesRes.error) throw mapSupabaseError(quotesRes.error, 'Failed to load selected quotes.')
  if (checkinsRes.error) throw mapSupabaseError(checkinsRes.error, 'Failed to load check-in stats.')
  if (incidentsRes.error) throw mapSupabaseError(incidentsRes.error, 'Failed to load incident stats.')

  const quoteVendor = new Map((quotesRes.data ?? []).map((q) => [q.id, q.vendor_id]))
  const checkinByAward = new Map((checkinsRes.data ?? []).map((c) => [c.award_id, c.arrived_at]))
  const awardToVendor = new Map<UUID, UUID>()
  const statsMap = new Map<UUID, VendorDirectoryStats>()

  const ensure = (vendorId: UUID): VendorDirectoryStats => {
    let entry = statsMap.get(vendorId)
    if (!entry) {
      entry = {
        awardedCount: 0,
        checkedInCount: 0,
        onTimeCount: 0,
        lateCount: 0,
        incidentCount: 0,
        onTimePct: null,
      }
      statsMap.set(vendorId, entry)
    }
    return entry
  }

  for (const award of awardsRes.data ?? []) {
    const vendorId = quoteVendor.get(award.quote_id)
    if (!vendorId) continue
    awardToVendor.set(award.id, vendorId)
    const entry = ensure(vendorId)
    entry.awardedCount += 1

    const arrivedAt = checkinByAward.get(award.id)
    if (arrivedAt) {
      entry.checkedInCount += 1
      if (award.expected_arrival_at) {
        if (new Date(arrivedAt).getTime() <= new Date(award.expected_arrival_at).getTime()) {
          entry.onTimeCount += 1
        } else {
          entry.lateCount += 1
        }
      }
    }
  }

  for (const inc of incidentsRes.data ?? []) {
    if (!inc.award_id) continue
    const vendorId = awardToVendor.get(inc.award_id)
    if (!vendorId) continue
    ensure(vendorId).incidentCount += 1
  }

  for (const entry of statsMap.values()) {
    const tracked = entry.onTimeCount + entry.lateCount
    entry.onTimePct = tracked > 0 ? Math.round((entry.onTimeCount / tracked) * 100) : null
  }

  return statsMap
}

export async function listSlots(weddingId: UUID): Promise<VendorSlot[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('vendor_slots')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('category', { ascending: true })
    .order('label', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load vendor slots.')
  return data ?? []
}

export async function createSlot(
  weddingId: UUID,
  input: { label: string; category: string; guest_count?: number | null },
): Promise<VendorSlot> {
  const client = requireSupabase()
  const payload = toJsonObject({
    label: input.label.trim(),
    category: input.category.trim().toLowerCase(),
    guest_count: input.guest_count ?? null,
  })

  const { data, error } = await client.rpc('create_slot', {
    p_wedding_id: weddingId,
    p_input: payload,
  })
  if (error) throw mapSupabaseError(error, 'Failed to create vendor slot.')
  if (!data) throw new AppError('INVARIANT', 'No slot returned from create_slot.')
  return data
}

export async function listQuotes(weddingId: UUID, slotId: UUID): Promise<Quotation[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('quotations')
    .select('*')
    .eq('wedding_id', weddingId)
    .eq('slot_id', slotId)
    .order('created_at', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load quotations.')
  return (data ?? []).map(normalizeQuotation)
}

export async function listAllQuotes(weddingId: UUID): Promise<Quotation[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('quotations')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('created_at', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load wedding quotations.')
  return (data ?? []).map(normalizeQuotation)
}

export async function saveQuote(
  weddingId: UUID,
  slotId: UUID,
  input: QuoteInput,
): Promise<Quotation> {
  const client = requireSupabase()
  const lineItemsJson: Json[] = input.line_items.map((item) => ({
    label: item.label.trim(),
    qty: item.qty,
    unit_paise: item.unit_paise,
  }))

  const payload = toJsonObject({
    vendor_id: input.vendor_id,
    status: input.status,
    total_paise: input.total_paise ?? null,
    per_plate_paise: input.per_plate_paise ?? null,
    overtime_hour_paise: input.overtime_hour_paise ?? null,
    menu: input.menu ?? null,
    inclusions: input.inclusions ?? null,
    exclusions: input.exclusions ?? null,
    pdf_path: input.pdf_path ?? null,
    line_items: lineItemsJson,
  })

  const { data, error } = await client.rpc('save_quotation', {
    p_wedding_id: weddingId,
    p_slot_id: slotId,
    p_input: payload,
  })
  if (error) throw mapSupabaseError(error, 'Failed to save quotation.')
  if (!data) throw new AppError('INVARIANT', 'No quotation returned from save_quotation.')
  return normalizeQuotation(data)
}

export async function selectQuote(
  weddingId: UUID,
  slotId: UUID,
  quoteId: UUID,
): Promise<Award> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('select_quotation', {
    p_wedding_id: weddingId,
    p_slot_id: slotId,
    p_quote_id: quoteId,
  })
  if (error) throw mapSupabaseError(error, 'Failed to select winning quotation.')
  if (!data) throw new AppError('INVARIANT', 'No award returned from select_quotation.')
  return normalizeAward(data)
}

export async function listAwards(weddingId: UUID): Promise<Award[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('awards')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('selected_at', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load awards.')
  return (data ?? []).map(normalizeAward)
}

export async function setExpectedArrival(
  weddingId: UUID,
  awardId: UUID,
  at: ISODateTime | null,
): Promise<Award> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('awards')
    .update({ expected_arrival_at: at })
    .eq('wedding_id', weddingId)
    .eq('id', awardId)
    .select('*')
    .single()

  if (error) throw mapSupabaseError(error, 'Failed to update expected vendor arrival.')
  return normalizeAward(data)
}

export async function listTimeline(weddingId: UUID): Promise<TimelineEvent[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('timeline_events')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('scheduled_at', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load live timeline.')
  return data ?? []
}

export async function saveTimeline(
  weddingId: UUID,
  input: TimelineInput,
): Promise<TimelineEvent> {
  const client = requireSupabase()
  const title = input.title.trim()
  const location = input.location.trim()
  if (!title || !location || !input.scheduled_at || !input.owner_id) {
    throw new AppError('VALIDATION', 'Title, location, scheduled time, and owner are required.')
  }

  if (input.id) {
    const { data, error } = await client
      .from('timeline_events')
      .update({
        title,
        location,
        scheduled_at: input.scheduled_at,
        owner_id: input.owner_id,
        status: input.status,
        actual_at: input.actual_at ?? null,
        notes: input.notes.trim(),
      })
      .eq('wedding_id', weddingId)
      .eq('id', input.id)
      .select('*')
      .single()

    if (error) throw mapSupabaseError(error, 'Failed to update timeline event.')
    return data
  }

  const { data, error } = await client
    .from('timeline_events')
    .insert({
      wedding_id: weddingId,
      title,
      location,
      scheduled_at: input.scheduled_at,
      owner_id: input.owner_id,
      status: input.status,
      actual_at: input.actual_at ?? null,
      notes: input.notes.trim(),
    })
    .select('*')
    .single()

  if (error) throw mapSupabaseError(error, 'Failed to create timeline event.')
  return data
}

export async function listCheckins(weddingId: UUID): Promise<Checkin[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('checkins')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('arrived_at', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load vendor check-ins.')
  return data ?? []
}

export async function checkInVendor(weddingId: UUID, awardId: UUID): Promise<Checkin> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('check_in_vendor', {
    p_wedding_id: weddingId,
    p_award_id: awardId,
  })
  if (error) throw mapSupabaseError(error, 'Failed to check in vendor.')
  if (!data) throw new AppError('INVARIANT', 'No check-in returned from check_in_vendor.')
  return data
}

export async function listIncidents(weddingId: UUID): Promise<Incident[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('incidents')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('created_at', { ascending: false })

  if (error) throw mapSupabaseError(error, 'Failed to load incidents.')
  return data ?? []
}

export async function saveIncident(
  weddingId: UUID,
  input: IncidentInput,
): Promise<Incident> {
  const client = requireSupabase()
  const title = input.title.trim()
  const detail = input.detail.trim()
  if (!title || !detail || !input.owner_id) {
    throw new AppError('VALIDATION', 'Incident title, detail, and owner are required.')
  }

  const cleanResolution = input.resolution?.trim() || null
  if (input.status === 'resolved' && !cleanResolution) {
    throw new AppError('VALIDATION', 'Resolution summary is required when resolving an incident.')
  }
  const resolvedAt =
    input.status === 'resolved' ? input.resolved_at || new Date().toISOString() : null

  if (input.id) {
    // Omit immutable award_id on updates per schema/RLS contract.
    const { data, error } = await client
      .from('incidents')
      .update({
        title,
        detail,
        priority: input.priority,
        status: input.status,
        owner_id: input.owner_id,
        resolved_at: resolvedAt,
        resolution: cleanResolution,
      })
      .eq('wedding_id', weddingId)
      .eq('id', input.id)
      .select('*')
      .single()

    if (error) throw mapSupabaseError(error, 'Failed to update incident.')
    return data
  }

  const { data, error } = await client
    .from('incidents')
    .insert({
      wedding_id: weddingId,
      award_id: input.award_id ?? null,
      title,
      detail,
      priority: input.priority,
      status: input.status,
      owner_id: input.owner_id,
      resolved_at: resolvedAt,
      resolution: cleanResolution,
    })
    .select('*')
    .single()

  if (error) throw mapSupabaseError(error, 'Failed to create incident.')
  return data
}

const MAX_PDF_BYTES = 10 * 1024 * 1024

export async function uploadQuotePdf(weddingId: UUID, file: File): Promise<string> {
  const client = requireSupabase()
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!isPdf) {
    throw new AppError('VALIDATION', 'Only PDF files are accepted for quotation attachments.')
  }
  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    throw new AppError('VALIDATION', 'PDF file must be under 10 MB.')
  }

  const objectPath = `${weddingId}/quotes/${crypto.randomUUID()}.pdf`
  const { error } = await client.storage
    .from('wedding-docs')
    .upload(objectPath, file, { contentType: 'application/pdf', upsert: false })

  if (error) throw mapSupabaseError(error, 'Failed to upload quotation PDF.')
  return objectPath
}

export async function getQuotePdfUrl(weddingId: UUID, pdfPath: string): Promise<string> {
  const client = requireSupabase()
  if (!pdfPath.startsWith(`${weddingId}/quotes/`)) {
    throw new AppError('FORBIDDEN', 'Quotation attachment does not belong to this wedding.')
  }
  const { data, error } = await client.storage
    .from('wedding-docs')
    .createSignedUrl(pdfPath, 300)

  if (error || !data?.signedUrl) {
    throw mapSupabaseError(error ?? new Error('Unable to generate signed URL'), 'Failed to open quotation PDF.')
  }
  return data.signedUrl
}

export function computeLineItemsSum(items: QuoteLine[]): Paise {
  return items.reduce((sum, item) => sum + item.qty * item.unit_paise, 0)
}
