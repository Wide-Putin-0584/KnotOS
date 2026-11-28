import type { Database, Json } from '../../types/database'
import type {
  Agreement,
  AgreementPublic,
  BookingInput,
  ConfirmationResult,
  EnquiryInput,
  ISODateTime,
  Paise,
  Staff,
  Task,
  UUID,
  Wedding,
} from '../../types/domain'
import { AppError, mapSupabaseError, requireSupabase, toSafeNumber } from '../../lib/errors'

type WeddingRow = Database['public']['Tables']['weddings']['Row']
type AgreementRow = Database['public']['Tables']['agreements']['Row']

function normalizeWedding(row: WeddingRow): Wedding {
  return {
    ...row,
    budget_paise: toSafeNumber(row.budget_paise, 'budget_paise'),
  }
}

function normalizeAgreement(row: AgreementRow): Agreement {
  return {
    ...row,
    contract_paise: toSafeNumber(row.contract_paise, 'contract_paise'),
  }
}

function toJsonObject(input: Record<string, unknown>): { [key: string]: Json | undefined } {
  const out: { [key: string]: Json | undefined } = {}
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined) {
      out[k] = v as Json
    }
  }
  return out
}

export async function listWeddings(): Promise<Wedding[]> {
  const client = requireSupabase()
  const rows: Wedding[] = []
  const pageSize = 1000
  let from = 0

  while (true) {
    const { data, error } = await client
      .from('weddings')
      .select('*')
      .order('start_date', { ascending: true })
      .order('created_at', { ascending: true })
      .range(from, from + pageSize - 1)

    if (error) throw mapSupabaseError(error, 'Failed to load weddings.')
    const batch = (data ?? []).map(normalizeWedding)
    rows.push(...batch)
    if (batch.length < pageSize) break
    from += pageSize
  }

  return rows
}

export async function getWedding(weddingId: UUID): Promise<Wedding> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('weddings')
    .select('*')
    .eq('id', weddingId)
    .single()

  if (error) throw mapSupabaseError(error, 'Failed to load wedding.')
  return normalizeWedding(data)
}

export async function listStaff(): Promise<Staff[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('staff_profiles')
    .select('*')
    .order('display_name', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load staff profiles.')
  return data ?? []
}

export async function createEnquiry(input: EnquiryInput): Promise<Wedding> {
  const client = requireSupabase()
  const payload = toJsonObject({
    id: input.id,
    couple_name: input.couple_name,
    contact_name: input.contact_name,
    phone: input.phone,
    email: input.email ?? null,
    source: input.source,
    package: input.package,
    city: input.city,
    venue: input.venue ?? null,
    theme: input.theme,
    guest_count: input.guest_count,
    budget_paise: input.budget_paise,
    start_date: input.start_date,
    end_date: input.end_date,
    consultation_at: input.consultation_at ?? null,
    notes: input.notes ?? '',
    planner_id: input.planner_id,
  })

  const { data, error } = await client.rpc('create_enquiry', { p_input: payload })
  if (error) throw mapSupabaseError(error, 'Failed to create enquiry.')
  if (!data) throw new AppError('INVARIANT', 'No wedding returned from create_enquiry.')
  return normalizeWedding(data)
}

export async function updateEnquiry(
  weddingId: UUID,
  input: Partial<Omit<EnquiryInput, 'id'>> & { status?: 'enquiry' | 'consultation' | 'proposal' },
): Promise<Wedding> {
  const client = requireSupabase()
  const payload = toJsonObject(input)

  const { data, error } = await client.rpc('update_enquiry', {
    p_wedding_id: weddingId,
    p_input: payload,
  })
  if (error) throw mapSupabaseError(error, 'Failed to update enquiry.')
  if (!data) throw new AppError('INVARIANT', 'No wedding returned from update_enquiry.')
  return normalizeWedding(data)
}

export async function getAgreement(weddingId: UUID): Promise<Agreement | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('agreements')
    .select('*')
    .eq('wedding_id', weddingId)
    .maybeSingle()

  if (error) throw mapSupabaseError(error, 'Failed to load agreement.')
  return data ? normalizeAgreement(data) : null
}

export async function issueAgreement(
  weddingId: UUID,
  input: { terms: string; contract_paise: Paise },
): Promise<{ agreement_id: UUID; token: string }> {
  const client = requireSupabase()
  const payload = toJsonObject({
    terms: input.terms,
    contract_paise: input.contract_paise,
  })

  const { data, error } = await client.rpc('issue_agreement', {
    p_wedding_id: weddingId,
    p_input: payload,
  })
  if (error) throw mapSupabaseError(error, 'Failed to issue agreement.')

  const obj = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  if (typeof obj.agreement_id !== 'string' || typeof obj.token !== 'string') {
    throw new AppError('INVARIANT', 'Invalid response from issue_agreement.')
  }
  return { agreement_id: obj.agreement_id, token: obj.token }
}

export async function getPublicAgreement(token: string): Promise<AgreementPublic> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_public_agreement', { p_token: token })
  if (error) throw mapSupabaseError(error, 'Failed to load agreement.')

  const obj = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  if (
    typeof obj.couple_name !== 'string' ||
    typeof obj.terms !== 'string' ||
    typeof obj.start_date !== 'string' ||
    typeof obj.end_date !== 'string'
  ) {
    throw new AppError('INVARIANT', 'Invalid response from get_public_agreement.')
  }

  return {
    couple_name: obj.couple_name,
    terms: obj.terms,
    contract_paise: toSafeNumber(obj.contract_paise, 'contract_paise'),
    start_date: obj.start_date,
    end_date: obj.end_date,
    signed_at: typeof obj.signed_at === 'string' ? obj.signed_at : null,
  }
}

export async function signAgreement(
  token: string,
  signerName: string,
  consent: boolean,
): Promise<{ signed_at: ISODateTime }> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('sign_agreement', {
    p_token: token,
    p_signer_name: signerName,
    p_consent: consent,
  })
  if (error) throw mapSupabaseError(error, 'Failed to sign agreement.')

  const obj = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  if (typeof obj.signed_at !== 'string') {
    throw new AppError('INVARIANT', 'Invalid response from sign_agreement.')
  }
  return { signed_at: obj.signed_at }
}

export async function confirmWedding(
  weddingId: UUID,
  input: BookingInput,
): Promise<ConfirmationResult> {
  const client = requireSupabase()
  const payload = toJsonObject({
    reference: input.reference,
    idempotency_key: input.idempotency_key,
    paid_at: input.paid_at,
    amount_paise: input.amount_paise,
  })

  const { data, error } = await client.rpc('confirm_wedding', {
    p_wedding_id: weddingId,
    p_input: payload,
  })
  if (error) throw mapSupabaseError(error, 'Failed to confirm wedding.')

  const obj = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
  if (
    typeof obj.wedding_id !== 'string' ||
    typeof obj.booking_payment_id !== 'string' ||
    typeof obj.already_confirmed !== 'boolean'
  ) {
    throw new AppError('INVARIANT', 'Invalid response from confirm_wedding.')
  }

  return {
    wedding_id: obj.wedding_id,
    task_count: toSafeNumber(obj.task_count, 'task_count'),
    milestone_count: toSafeNumber(obj.milestone_count, 'milestone_count'),
    booking_payment_id: obj.booking_payment_id,
    already_confirmed: obj.already_confirmed,
  }
}

export async function completeWedding(weddingId: UUID): Promise<Wedding> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('complete_wedding', { p_wedding_id: weddingId })
  if (error) throw mapSupabaseError(error, 'Failed to complete wedding.')
  if (!data) throw new AppError('INVARIANT', 'No wedding returned from complete_wedding.')
  return normalizeWedding(data)
}

export async function listTasks(weddingId: UUID): Promise<Task[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('tasks')
    .select('*')
    .eq('wedding_id', weddingId)
    .order('due_on', { ascending: true })
    .order('template_key', { ascending: true })

  if (error) throw mapSupabaseError(error, 'Failed to load tasks.')
  return data ?? []
}

export async function updateTask(
  weddingId: UUID,
  taskId: UUID,
  patch: Partial<Pick<Task, 'status' | 'owner_id' | 'due_on'>>,
): Promise<Task> {
  const client = requireSupabase()
  const cleanPatch: Partial<Pick<Task, 'status' | 'owner_id' | 'due_on'>> = {}
  if (patch.status !== undefined) cleanPatch.status = patch.status
  if (patch.owner_id !== undefined) cleanPatch.owner_id = patch.owner_id
  if (patch.due_on !== undefined) cleanPatch.due_on = patch.due_on

  const { data, error } = await client
    .from('tasks')
    .update(cleanPatch)
    .eq('wedding_id', weddingId)
    .eq('id', taskId)
    .select('*')
    .single()

  if (error) throw mapSupabaseError(error, 'Failed to update task.')
  return data
}
