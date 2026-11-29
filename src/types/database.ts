/** Supabase public schema contracts matching migrations/001_schema.sql and 002_core_rpcs.sql. */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

type Relationship = {
  foreignKeyName: string
  columns: string[]
  isOneToOne?: boolean
  referencedRelation: string
  referencedColumns: string[]
}

type Table<Row, Insert, Update = Partial<Insert>, Relationships extends Relationship[] = []> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: Relationships
}
type UUID = string
type Timestamp = string
type Date = string
type Paise = number

export type StaffProfileRow = { id: UUID; display_name: string; role: 'founder' | 'planner' }
export type WeddingRow = {
  id: UUID; couple_name: string; contact_name: string; phone: string; email: string | null
  source: 'call' | 'instagram' | 'whatsapp' | 'referral' | 'other'; package: 'full_service' | 'day_of'
  status: 'enquiry' | 'consultation' | 'proposal' | 'confirmed' | 'completed'; city: string; venue: string | null
  theme: string; guest_count: number; budget_paise: Paise; start_date: Date; end_date: Date
  consultation_at: Timestamp | null; notes: string; planner_id: UUID; confirmed_at: Timestamp | null; created_at: Timestamp
}
export type AgreementRow = {
  id: UUID; wedding_id: UUID; terms: string; contract_paise: Paise; token_hash: string; expires_at: Timestamp
  issued_at: Timestamp; signer_name: string | null; signed_at: Timestamp | null; signed_copy: string | null
}
export type TaskRow = { id: UUID; wedding_id: UUID; template_key: string; title: string; category: string; owner_id: UUID; due_on: Date; status: 'to_plan' | 'in_progress' | 'blocked' | 'done' }
export type MilestoneRow = { id: UUID; wedding_id: UUID; kind: 'booking' | 'advance' | 'final'; amount_paise: Paise; due_on: Date }
export type VendorRow = { id: UUID; name: string; category: string; contact_name: string | null; phone: string | null; email: string | null }
export type VendorSlotRow = { id: UUID; wedding_id: UUID; label: string; category: string; guest_count: number | null }
export type QuotationRow = {
  id: UUID; wedding_id: UUID; slot_id: UUID; vendor_id: UUID; status: 'requested' | 'received' | 'selected' | 'closed'
  total_paise: Paise | null; per_plate_paise: Paise | null; overtime_hour_paise: Paise | null; menu: string | null
  inclusions: string | null; exclusions: string | null; pdf_path: string | null; line_items: Json; created_at: Timestamp
}
export type AwardRow = { id: UUID; wedding_id: UUID; slot_id: UUID; quote_id: UUID; agreed_paise: Paise; expected_arrival_at: Timestamp | null; payment_due_on: Date; selected_at: Timestamp }
export type TimelineEventRow = { id: UUID; wedding_id: UUID; title: string; location: string; scheduled_at: Timestamp; owner_id: UUID; status: 'planned' | 'running' | 'done' | 'delayed'; actual_at: Timestamp | null; notes: string }
export type CheckinRow = { id: UUID; wedding_id: UUID; award_id: UUID; arrived_at: Timestamp; recorded_by: UUID }
export type IncidentRow = { id: UUID; wedding_id: UUID; award_id: UUID | null; title: string; detail: string; priority: 'low' | 'medium' | 'high' | 'critical'; status: 'open' | 'in_progress' | 'resolved'; owner_id: UUID; created_at: Timestamp; resolved_at: Timestamp | null; resolution: string | null }
export type GuestRow = { category: 'family' | 'friends' | 'vip' | 'other'; id: UUID; wedding_id: UUID; name: string; phone: string | null; email: string | null; party_size: number; rsvp: 'pending' | 'accepted' | 'declined'; attending_count: number; side: 'bride' | 'groom' | 'other'; meal_preference: string | null; notes: string | null; token_hash: string | null }
export type ExtraRow = { id: UUID; wedding_id: UUID; award_id: UUID | null; description: string; quantity: number; unit_cost_paise: Paise; unit_charge_paise: Paise; status: 'pending' | 'approved' | 'rejected'; approved_at: Timestamp | null; due_on: Date; created_at: Timestamp }
export type InvoiceRow = { id: UUID; wedding_id: UUID; award_id: UUID; invoice_number: string; billed_base_paise: Paise; billed_extra_paise: Paise; status: 'draft' | 'approved'; due_on: Date; pdf_path: string | null; approved_at: Timestamp | null }
export type PaymentRow = { id: UUID; wedding_id: UUID; kind: 'client_milestone' | 'client_extra' | 'vendor_advance' | 'vendor_settlement'; milestone_id: UUID | null; extra_id: UUID | null; award_id: UUID | null; amount_paise: Paise; reference: string; reference_norm: string; idempotency_key: UUID; paid_at: Timestamp; recorded_by: UUID }
export type WorkLogRow = { id: UUID; wedding_id: UUID; staff_id: UUID; work_date: Date; minutes: number; hourly_rate_paise: Paise; description: string }

export type Database = {
  public: {
    Tables: {
      staff_profiles: Table<StaffProfileRow, StaffProfileRow, never>
      weddings: Table<WeddingRow, Omit<WeddingRow, 'id' | 'created_at' | 'confirmed_at' | 'status'> & Partial<Pick<WeddingRow, 'id' | 'status' | 'confirmed_at' | 'created_at'>>, Partial<Omit<WeddingRow, 'id' | 'created_at' | 'confirmed_at'>>>
      agreements: Table<AgreementRow, Omit<AgreementRow, 'id' | 'issued_at' | 'signer_name' | 'signed_at' | 'signed_copy'> & Partial<Pick<AgreementRow, 'id' | 'issued_at' | 'signer_name' | 'signed_at' | 'signed_copy'>>, never>
      tasks: Table<TaskRow, Omit<TaskRow, 'id' | 'status'> & Partial<Pick<TaskRow, 'id' | 'status'>>, Partial<Pick<TaskRow, 'owner_id' | 'due_on' | 'status'>>>
      milestones: Table<MilestoneRow, Omit<MilestoneRow, 'id'> & Partial<Pick<MilestoneRow, 'id'>>, never>
      vendors: Table<VendorRow, Omit<VendorRow, 'id'> & Partial<Pick<VendorRow, 'id'>>, Partial<Omit<VendorRow, 'id'>>>
      vendor_slots: Table<VendorSlotRow, Omit<VendorSlotRow, 'id' | 'guest_count'> & Partial<Pick<VendorSlotRow, 'id' | 'guest_count'>>, never>
      quotations: Table<QuotationRow, Omit<QuotationRow, 'id' | 'status' | 'total_paise' | 'per_plate_paise' | 'overtime_hour_paise' | 'menu' | 'inclusions' | 'exclusions' | 'pdf_path' | 'line_items' | 'created_at'> & Partial<Pick<QuotationRow, 'id' | 'status' | 'total_paise' | 'per_plate_paise' | 'overtime_hour_paise' | 'menu' | 'inclusions' | 'exclusions' | 'pdf_path' | 'line_items' | 'created_at'>>, never>
      awards: Table<AwardRow, Omit<AwardRow, 'id' | 'expected_arrival_at' | 'selected_at'> & Partial<Pick<AwardRow, 'id' | 'expected_arrival_at' | 'selected_at'>>, Partial<Pick<AwardRow, 'expected_arrival_at'>>>
      timeline_events: Table<TimelineEventRow, Omit<TimelineEventRow, 'id' | 'status' | 'actual_at' | 'notes'> & Partial<Pick<TimelineEventRow, 'id' | 'status' | 'actual_at' | 'notes'>>, Partial<Pick<TimelineEventRow, 'title' | 'location' | 'scheduled_at' | 'owner_id' | 'status' | 'actual_at' | 'notes'>>>
      checkins: Table<CheckinRow, Omit<CheckinRow, 'id' | 'arrived_at'> & Partial<Pick<CheckinRow, 'id' | 'arrived_at'>>, never>
      incidents: Table<IncidentRow, Omit<IncidentRow, 'id' | 'award_id' | 'status' | 'created_at' | 'resolved_at' | 'resolution'> & Partial<Pick<IncidentRow, 'id' | 'award_id' | 'status' | 'created_at' | 'resolved_at' | 'resolution'>>, Partial<Pick<IncidentRow, 'title' | 'detail' | 'priority' | 'status' | 'owner_id' | 'resolved_at' | 'resolution'>>>
      guests: Table<GuestRow, Omit<GuestRow, 'id' | 'phone' | 'email' | 'party_size' | 'rsvp' | 'attending_count' | 'side' | 'meal_preference' | 'notes' | 'token_hash'> & Partial<Pick<GuestRow, 'id' | 'phone' | 'email' | 'party_size' | 'rsvp' | 'attending_count' | 'side' | 'meal_preference' | 'notes' | 'token_hash'>>, never>
      extras: Table<ExtraRow, Omit<ExtraRow, 'id' | 'award_id' | 'status' | 'approved_at' | 'created_at'> & Partial<Pick<ExtraRow, 'id' | 'award_id' | 'status' | 'approved_at' | 'created_at'>>, never>
      invoices: Table<InvoiceRow, Omit<InvoiceRow, 'id' | 'billed_extra_paise' | 'status' | 'pdf_path' | 'approved_at'> & Partial<Pick<InvoiceRow, 'id' | 'billed_extra_paise' | 'status' | 'pdf_path' | 'approved_at'>>, never>
      payments: Table<PaymentRow, Omit<PaymentRow, 'id' | 'milestone_id' | 'extra_id' | 'award_id' | 'reference_norm'> & Partial<Pick<PaymentRow, 'id' | 'milestone_id' | 'extra_id' | 'award_id'>>, never>
      work_logs: Table<WorkLogRow, Omit<WorkLogRow, 'id'> & Partial<Pick<WorkLogRow, 'id'>>, never>
    }
    Views: Record<string, never>
    Functions: {
      save_guest: { Args: { p_wedding_id: UUID; p_guest_id: UUID | null; p_input: Json }; Returns: GuestRow }
      create_guest: { Args: { p_wedding_id: UUID; p_input: Json }; Returns: GuestRow }
      delete_guest: { Args: { p_wedding_id: UUID; p_guest_id: UUID }; Returns: undefined }
      issue_rsvp_link: { Args: { p_wedding_id: UUID; p_guest_id: UUID }; Returns: Json }
      set_rsvp: { Args: { p_wedding_id: UUID; p_guest_id: UUID; p_input: Json }; Returns: GuestRow }
      get_public_guest: { Args: { p_token: string }; Returns: Json }
      submit_rsvp: { Args: { p_token: string; p_input: Json }; Returns: Json }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      create_enquiry: { Args: { p_input: Json }; Returns: WeddingRow }
      update_enquiry: { Args: { p_wedding_id: UUID; p_input: Json }; Returns: WeddingRow }
      issue_agreement: { Args: { p_wedding_id: UUID; p_input: Json }; Returns: Json }
      get_public_agreement: { Args: { p_token: string }; Returns: Json }
      sign_agreement: { Args: { p_token: string; p_signer_name: string; p_consent: boolean }; Returns: Json }
      confirm_wedding: { Args: { p_wedding_id: UUID; p_input: Json }; Returns: Json }
      complete_wedding: { Args: { p_wedding_id: UUID }; Returns: WeddingRow }
      create_slot: { Args: { p_wedding_id: UUID; p_input: Json }; Returns: VendorSlotRow }
      save_quotation: { Args: { p_wedding_id: UUID; p_slot_id: UUID; p_input: Json }; Returns: QuotationRow }
      select_quotation: { Args: { p_wedding_id: UUID; p_slot_id: UUID; p_quote_id: UUID }; Returns: AwardRow }
      check_in_vendor: { Args: { p_wedding_id: UUID; p_award_id: UUID }; Returns: CheckinRow }
      record_payment: { Args: { p_wedding_id: UUID; p_input: Json }; Returns: PaymentRow }
      create_extra: { Args: { p_wedding_id: UUID; p_input: Json }; Returns: ExtraRow }
      decide_extra: { Args: { p_wedding_id: UUID; p_extra_id: UUID; p_decision: string }; Returns: ExtraRow }
      save_invoice: { Args: { p_wedding_id: UUID; p_input: Json }; Returns: InvoiceRow }
      approve_invoice: { Args: { p_wedding_id: UUID; p_invoice_id: UUID }; Returns: InvoiceRow }
      get_reconciliation: { Args: { p_wedding_id: UUID }; Returns: Json }
      get_season: { Args: { p_from: Date; p_to: Date }; Returns: Json }
      get_vendor_performance: { Args: { p_from: Date; p_to: Date }; Returns: Json }
      get_upcoming: { Args: { p_days: number }; Returns: Json }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
