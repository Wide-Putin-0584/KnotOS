import type { Database, Json } from './database'

export type UUID = string
export type ISODate = string
export type ISODateTime = string
export type Paise = number
type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type Staff = Row<'staff_profiles'>
export type Wedding = Row<'weddings'>
export type Agreement = Row<'agreements'>
export type Task = Row<'tasks'>
export type Milestone = Row<'milestones'>
export type Vendor = Row<'vendors'>
export type VendorSlot = Row<'vendor_slots'>
export type Quotation = Omit<Row<'quotations'>, 'line_items'> & { line_items: QuoteLine[] }
export type Award = Row<'awards'>
export type TimelineEvent = Row<'timeline_events'>
export type Checkin = Row<'checkins'>
export type Incident = Row<'incidents'>
export type Guest = Row<'guests'>
export type Extra = Row<'extras'>
export type Invoice = Row<'invoices'>
export type Payment = Row<'payments'>
export type WorkLog = Row<'work_logs'>
export type WeddingStatus = 'enquiry' | 'consultation' | 'proposal' | 'confirmed' | 'completed'
export type Package = 'full_service' | 'day_of'
export type TaskStatus = 'to_plan' | 'in_progress' | 'blocked' | 'done'
export type QuoteStatus = 'requested' | 'received' | 'selected' | 'closed'
export type MilestoneKind = 'booking' | 'advance' | 'final'
export type PaymentKind = 'client_milestone' | 'client_extra' | 'vendor_advance' | 'vendor_settlement'
export interface QuoteLine { label: string; qty: number; unit_paise: Paise }
export interface EnquiryInput {
  id?: UUID; couple_name: string; contact_name: string; phone: string; email?: string | null
  source: 'call' | 'instagram' | 'whatsapp' | 'referral' | 'other'; package: Package
  city: string; venue?: string | null; theme: string; guest_count: number; budget_paise: Paise
  start_date: ISODate; end_date: ISODate; consultation_at?: ISODateTime | null; notes?: string; planner_id: UUID
}
export interface BookingInput { reference: string; idempotency_key: UUID; paid_at: ISODateTime; amount_paise: Paise }
export type PaymentInput = BookingInput & (
  { kind: 'client_milestone'; milestone_id: UUID } | { kind: 'client_extra'; extra_id: UUID } |
  { kind: 'vendor_advance' | 'vendor_settlement'; award_id: UUID }
)
export interface ConfirmationResult { wedding_id: UUID; task_count: number; milestone_count: number; booking_payment_id: UUID; already_confirmed: boolean }
export interface AgreementPublic { couple_name: string; terms: string; contract_paise: Paise; start_date: ISODate; end_date: ISODate; signed_at: ISODateTime | null }
export interface RSVPInput { rsvp: 'accepted' | 'declined'; attending_count: number; meal_preference?: string | null }
export interface GuestPublic { name: string; party_size: number; rsvp: 'pending' | 'accepted' | 'declined'; attending_count: number; couple_name: string; start_date: ISODate; venue: string | null }
export interface VendorBalance { wedding_id: UUID; award_id: UUID; agreed_paise: Paise; approved_extra_paise: Paise; expected_paise: Paise; billed_paise: Paise | null; paid_paise: Paise; outstanding_paise: Paise; due_on: ISODate; invoice_status: 'missing' | 'draft' | 'approved'; discrepancy_paise: Paise | null }
export interface Receivable { wedding_id: UUID; target_id: UUID; kind: 'client_milestone' | 'client_extra'; label: string; amount_paise: Paise; paid_paise: Paise; outstanding_paise: Paise; due_on: ISODate; status: 'unpaid' | 'partial' | 'paid' | 'overdue' }
export interface WeddingFinancials { wedding_id: UUID; revenue_paise: Paise; client_paid_paise: Paise; receivable_paise: Paise; vendor_cost_paise: Paise; internal_extra_cost_paise: Paise; labour_cost_paise: Paise; vendor_paid_paise: Paise; vendor_outstanding_paise: Paise; profit_paise: Paise; margin_pct: number | null; finalized: boolean }
export interface SeasonRow extends WeddingFinancials { couple_name: string; city: string; start_date: ISODate; status: WeddingStatus }
export interface VendorPerformance { vendor_id: UUID; name: string; awarded_count: number; checked_in_count: number; on_time_count: number; late_count: number; incident_count: number; on_time_pct: number | null }
export interface QuoteInput { vendor_id: UUID; status: 'requested' | 'received'; total_paise?: Paise | null; per_plate_paise?: Paise | null; overtime_hour_paise?: Paise | null; menu?: string | null; inclusions?: string | null; exclusions?: string | null; pdf_path?: string | null; line_items: QuoteLine[] }
export type TimelineInput = Pick<TimelineEvent, 'title' | 'location' | 'scheduled_at' | 'owner_id' | 'status' | 'actual_at' | 'notes'> & { id?: UUID }
export type IncidentInput = Pick<Incident, 'award_id' | 'title' | 'detail' | 'priority' | 'status' | 'owner_id' | 'resolved_at' | 'resolution'> & { id?: UUID }
export interface ExtraInput { award_id?: UUID | null; description: string; quantity: number; unit_cost_paise: Paise; unit_charge_paise: Paise; due_on: ISODate }
export interface InvoiceInput { award_id: UUID; invoice_number: string; billed_base_paise: Paise; billed_extra_paise: Paise; due_on: ISODate; pdf_path?: string | null }
export type WorkLogInput = Pick<WorkLog, 'staff_id' | 'work_date' | 'minutes' | 'hourly_rate_paise' | 'description'>

// Database JSONB quotation items are normalized to this domain shape at service boundaries.
export type DatabaseJson = Json

export type GuestInput = Pick<Guest,'name'|'party_size'|'side'|'category'> & Partial<Pick<Guest,'phone'|'email'|'meal_preference'|'notes'>>
