# KnotOS — ARCHITECTURE.md

**CODEVERSE 2.0 | The Royal Knot | 29 November 2026**  
**Contract v1 — freeze before parallel implementation.** M1 owns changes to this file.

## 0. Scope and decisions

Source: `Wedding_Planning_Management_System.pdf`, pp. 1–4: one agency, Jaipur/Udaipur, ~25 luxury three-day weddings, 400+ guests, ~18 vendors, two packages, consultation/signature, three-quote comparison, 25+ tasks, staged collections, live operations, vendor settlement, extra costs and season profitability. `Final Event Flow for Participants.pdf`, pp. 2–3: development ends 06:00 IST; repository, prototype link and presentation due 09:00 IST; judging 12:00–15:00 IST. The 02:30–03:30 jamming slot is listed in the schedule; coordinate attendance with organizers.

Decisions not prescribed by the PDFs: exactly 30 tasks (team requirement), default 30/50/20 billing split, final due one day after the wedding, typed electronic acceptance (not a certified digital-signature service), single trusted agency workspace, one award per vendor slot and one final invoice per award. Guest RSVP is a team extension supporting the full-service package. All money is manually recorded, not processed by the app. No OCR, paid APIs, external messaging, multi-tenant platform, or separate server. Seed data is fictional.

**P0:** login → enquiry/consultation → agreement acceptance → booking confirmation → tasks and milestones → quote comparison/selection → live timeline/check-ins/incidents → approved extras/invoice → payment/reconciliation → season analytics. Guest RSVP and design polish are parallel M4 scope. No feature is complete until it uses the real shared database.

## 1. Runtime and invariants

React + Vite + TypeScript + Tailwind + React Router + `@supabase/supabase-js` + Recharts. Vercel serves SPA; Supabase supplies Auth, Postgres RPC, Storage. No Express/Next.js/ORM/state library. React context for auth, local hooks for data, explicit refetch after mutations, 15-second polling on live operations (optional Realtime only after P0). Use React Router nested routes. Vercel rewrite `{"rewrites":[{"source":"/(.*)","destination":"/index.html"}]}`. Browser environment: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (or publishable key). Never put a service-role key in browser, Git or Vercel client env. Email/password sign-in; staff accounts created manually in Supabase dashboard, then inserted into staff table by admin. No self-service staff registration. Founder and planner share agency read/write rights for this MVP; founder is an operational label, not a separate data-access boundary. Non-staff authenticated users have no staff access.

- `weddings.id` is the single UUID throughout the app. Every wedding-scoped table carries `wedding_id`; composite foreign keys prevent cross-wedding associations. No independent lead/customer/event IDs replacing it. Global vendor and staff directories are exceptions.
- Money: integer INR paise (`bigint` in Postgres, safe integer `number` in TS). Max individual amount 10^12 paise; validate `Number.isSafeInteger`. Display with `Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})` after dividing by 100. Never use floats for ledger computations; parse decimal input as string to paise. No tax/discount engine; all agreed amounts are inclusive totals.
- Dates are `YYYY-MM-DD`, timestamps `timestamptz`/ISO 8601. Local presentation and calendar rules use `Asia/Kolkata`. Three-day wedding default; allow 1–3+ days with end >= start. Do not use browser UTC date to calculate booking due dates.
- Database authoritative; never trust totals, status transitions, or `wedding_id` from client without validation. No hard deletes of financial records, agreements, confirmed tasks, weddings or awards. No cascading deletes. Errors: `NOT_FOUND`, `FORBIDDEN`, `VALIDATION`, `CONFLICT`, `NOT_READY`, `DUPLICATE_REFERENCE`; map DB exceptions/unique violations in service layer. UI shows error, preserves entered form, refetches after successful mutation.

## 2. Canonical PostgreSQL schema

M1 implements `supabase/migrations/001_schema.sql` from this DDL; M1 applies it once and generates types. All tables in `public`. Use snake_case for DB rows and shared TS. UUIDs generated with `gen_random_uuid()`. `staff_profiles.id` references Auth. All scoped row IDs are UUIDs; composite `unique(wedding_id,id)` is deliberate, even where id is already globally unique. These are the complete MVP columns; do not create parallel models. SQL blocks are a specification, not a migration already deployed/tested.

```sql
create extension if not exists pgcrypto with schema extensions;
create domain public.money_paise as bigint check (value between 0 and 1000000000000);
create table public.staff_profiles (
  id uuid primary key references auth.users(id), display_name text not null,
  role text not null check(role in ('founder','planner'))
);
create table public.weddings (
  id uuid primary key default gen_random_uuid(),
  couple_name text not null check(length(trim(couple_name))>0),
  contact_name text not null, phone text not null, email text,
  source text not null check(source in ('call','instagram','whatsapp','referral','other')),
  package text not null check(package in ('full_service','day_of')),
  status text not null default 'enquiry' check(status in ('enquiry','consultation','proposal','confirmed','completed')),
  city text not null, venue text, theme text not null,
  guest_count int not null check(guest_count>0), budget_paise money_paise not null check(budget_paise>0),
  start_date date not null, end_date date not null check(end_date>=start_date),
  consultation_at timestamptz, notes text not null default '',
  planner_id uuid not null references staff_profiles(id),
  confirmed_at timestamptz, created_at timestamptz not null default now(),
  check ((status in ('confirmed','completed')) = (confirmed_at is not null))
);
create table public.agreements (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null unique references weddings(id),
  terms text not null, contract_paise money_paise not null check(contract_paise>=100),
  token_hash text not null unique, expires_at timestamptz not null,
  issued_at timestamptz not null default now(), signer_name text,
  signed_at timestamptz, signed_copy text,
  check ((signed_at is null and signer_name is null and signed_copy is null) or
         (signed_at is not null and signer_name is not null and signed_copy is not null)),
  unique(wedding_id,id)
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  template_key text not null, title text not null,
  category text not null check(category in ('planning','venue','design','vendors','guests','event','closure')),
  owner_id uuid not null references staff_profiles(id), due_on date not null,
  status text not null default 'to_plan' check(status in ('to_plan','in_progress','blocked','done')),
  unique(wedding_id,template_key), unique(wedding_id,id)
);
create table public.milestones (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  kind text not null check(kind in ('booking','advance','final')),
  amount_paise money_paise not null check(amount_paise>0), due_on date not null,
  unique(wedding_id,kind), unique(wedding_id,id)
);
create table public.vendors (
  id uuid primary key default gen_random_uuid(), name text not null,
  category text not null, contact_name text, phone text, email text,
  unique(name,category)
);
create table public.vendor_slots (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  label text not null, category text not null, guest_count int check(guest_count>0),
  unique(wedding_id,label), unique(wedding_id,id)
);
create table public.quotations (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  slot_id uuid not null, vendor_id uuid not null references vendors(id),
  status text not null default 'requested' check(status in ('requested','received','selected','closed')),
  total_paise money_paise, per_plate_paise money_paise, overtime_hour_paise money_paise,
  menu text, inclusions text, exclusions text, pdf_path text,
  -- Array of {label, qty, unit_paise}; line totals shown as qty * unit_paise.
  line_items jsonb not null default '[]'::jsonb check(jsonb_typeof(line_items)='array'),
  created_at timestamptz not null default now(),
  check(status not in ('received','selected') or total_paise>0 and total_paise is not null),
  foreign key(wedding_id,slot_id) references vendor_slots(wedding_id,id),
  unique(slot_id,vendor_id), unique(wedding_id,id), unique(wedding_id,slot_id,id)
);
create unique index one_selected_quote_per_slot on quotations(slot_id) where status='selected';
create table public.awards (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  slot_id uuid not null, quote_id uuid not null, agreed_paise money_paise not null check(agreed_paise>0),
  expected_arrival_at timestamptz, payment_due_on date not null,
  selected_at timestamptz not null default now(),
  foreign key(wedding_id,slot_id,quote_id) references quotations(wedding_id,slot_id,id),
  unique(slot_id), unique(quote_id), unique(wedding_id,id)
);
create table public.timeline_events (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  title text not null, location text not null, scheduled_at timestamptz not null,
  owner_id uuid not null references staff_profiles(id),
  status text not null default 'planned' check(status in ('planned','running','done','delayed')),
  actual_at timestamptz, notes text not null default '', unique(wedding_id,id)
);
create table public.checkins (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  award_id uuid not null, arrived_at timestamptz not null default now(),
  recorded_by uuid not null references staff_profiles(id),
  foreign key(wedding_id,award_id) references awards(wedding_id,id),
  unique(award_id), unique(wedding_id,id)
);
create table public.incidents (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  award_id uuid, title text not null, detail text not null,
  priority text not null check(priority in ('low','medium','high','critical')),
  status text not null default 'open' check(status in ('open','in_progress','resolved')),
  owner_id uuid not null references staff_profiles(id), created_at timestamptz not null default now(),
  resolved_at timestamptz, resolution text,
  check ((status='resolved') = (resolved_at is not null)),
  check(status<>'resolved' or nullif(trim(resolution),'') is not null),
  foreign key(wedding_id,award_id) references awards(wedding_id,id), unique(wedding_id,id)
);
create table public.guests (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  name text not null, phone text, email text, party_size int not null default 1 check(party_size>0),
  rsvp text not null default 'pending' check(rsvp in ('pending','accepted','declined')),
  attending_count int not null default 0 check(attending_count between 0 and party_size),
  side text not null default 'other' check(side in ('bride','groom','other')),
  meal_preference text, notes text, token_hash text unique,
  check((rsvp='accepted' and attending_count>0) or (rsvp<>'accepted' and attending_count=0)),
  unique(wedding_id,id)
);
create table public.extras (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  award_id uuid, description text not null, quantity int not null check(quantity>0),
  unit_cost_paise money_paise not null, unit_charge_paise money_paise not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  approved_at timestamptz, due_on date not null, created_at timestamptz not null default now(),
  check(quantity::bigint * unit_cost_paise <= 1000000000000),
  check(quantity::bigint * unit_charge_paise <= 1000000000000),
  check(unit_cost_paise>0 or unit_charge_paise>0),
  check((status='approved')=(approved_at is not null)),
  foreign key(wedding_id,award_id) references awards(wedding_id,id), unique(wedding_id,id)
);
create table public.invoices (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  award_id uuid not null unique, invoice_number text not null check(length(trim(invoice_number))>0),
  billed_base_paise money_paise not null, billed_extra_paise money_paise not null default 0,
  status text not null default 'draft' check(status in ('draft','approved')),
  due_on date not null, pdf_path text, approved_at timestamptz,
  check(billed_base_paise+billed_extra_paise between 1 and 1000000000000),
  check((status='approved')=(approved_at is not null)),
  foreign key(wedding_id,award_id) references awards(wedding_id,id), unique(wedding_id,id)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  kind text not null check(kind in ('client_milestone','client_extra','vendor_advance','vendor_settlement')),
  milestone_id uuid, extra_id uuid, award_id uuid,
  amount_paise money_paise not null check(amount_paise>0),
  reference text not null check(length(trim(reference))>0),
  reference_norm text generated always as (lower(regexp_replace(trim(reference),'[[:space:]]+','','g'))) stored,
  idempotency_key uuid not null unique, paid_at timestamptz not null,
  recorded_by uuid not null references staff_profiles(id),
  foreign key(wedding_id,milestone_id) references milestones(wedding_id,id),
  foreign key(wedding_id,extra_id) references extras(wedding_id,id),
  foreign key(wedding_id,award_id) references awards(wedding_id,id),
  check ((kind='client_milestone' and milestone_id is not null and extra_id is null and award_id is null) or
         (kind='client_extra' and extra_id is not null and milestone_id is null and award_id is null) or
         (kind in ('vendor_advance','vendor_settlement') and award_id is not null and milestone_id is null and extra_id is null)),
  unique(reference_norm), unique(wedding_id,id)
);
create table public.work_logs (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references weddings(id),
  staff_id uuid not null references staff_profiles(id), work_date date not null,
  minutes int not null check(minutes between 1 and 1440),
  hourly_rate_paise money_paise not null check(hourly_rate_paise<=100000000),
  description text not null, unique(wedding_id,id)
);
-- Essential lookup indexes (unique composite keys already index most children).
create index weddings_status_date_idx on weddings(status,start_date);
create index timeline_wedding_time_idx on timeline_events(wedding_id,scheduled_at);
create index payments_wedding_target_idx on payments(wedding_id,award_id,milestone_id,extra_id);
create index milestones_due_idx on milestones(due_on);
create index awards_due_idx on awards(payment_due_on);
create index extras_due_idx on extras(due_on);
```

### 2.1 Authorization and storage (mandatory)

Single agency, trusted staff only. No anon table access. Signed-in staff can read all rows; nonstaff cannot. Public agreement/RSVP links expose exactly one minimal record through token-validated RPCs, not table access. Do not use `USING(true)` for authenticated users. All business-critical writes go through definer RPCs; grant only the explicitly allowed direct operations. Use this migration pattern (`public` tables listed are the entire app schema):

```sql
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.staff_profiles where id=auth.uid());
$$;
revoke all on function public.is_staff() from public,anon,authenticated;
grant execute on function public.is_staff() to authenticated;
-- Every SECURITY DEFINER RPC: own by migration admin, SET search_path='', fully
-- qualify objects, reject unauthenticated/nonstaff before touching data (except token RPCs).
do $$ declare t text; begin
  foreach t in array array['staff_profiles','weddings','agreements','tasks','milestones','vendors',
    'vendor_slots','quotations','awards','timeline_events','checkins','incidents','guests',
    'extras','invoices','payments','work_logs'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated, public',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy staff_read on public.%I for select to authenticated using (public.is_staff())',t);
  end loop;
  foreach t in array array['vendors','timeline_events','incidents','work_logs'] loop
    execute format('grant insert on public.%I to authenticated',t);
    execute format('create policy staff_insert on public.%I for insert to authenticated with check (public.is_staff())',t);
  end loop;
  foreach t in array array['vendors','timeline_events','incidents','tasks','awards','guests'] loop
    execute format('create policy staff_update on public.%I for update to authenticated using (public.is_staff()) with check (public.is_staff())',t);
  end loop;
end $$;
grant update(name,category,contact_name,phone,email) on public.vendors to authenticated;
grant update(title,location,scheduled_at,owner_id,status,actual_at,notes) on public.timeline_events to authenticated;
grant update(title,detail,priority,status,owner_id,resolved_at,resolution) on public.incidents to authenticated;
grant update(owner_id,due_on,status) on public.tasks to authenticated;
grant update(expected_arrival_at) on public.awards to authenticated;
grant update(name,phone,email,side,meal_preference,notes) on public.guests to authenticated;
-- Everything else: no direct INSERT/UPDATE/DELETE. No staff table writes.
-- RPCs: REVOKE ALL ON FUNCTION public.fn(exact_signature) FROM PUBLIC, anon, authenticated;
-- then GRANT EXECUTE to authenticated; token RPCs also to anon. Internal helpers: no grants.
```

Direct writes to timeline/incidents/work_logs are trusted operational records; UI checks nonempty input, assigns real owner, sets `resolved_at`/resolution when resolving. No direct update to financial state, immutable identifiers, wedding assignment or signed content. RLS tests with actual anon key/nonstaff account, not SQL editor admin. For analytics use staff-scoped queries or `security_invoker=true` views (Postgres 15+); do not expose definer views. Staff records are created using admin SQL, never client.

Private bucket `wedding-docs` (PDFs only, 10 MB max). Paths `<wedding_id>/quotes/<uuid>.pdf`, `<wedding_id>/invoices/<uuid>.pdf`; create bucket via dashboard. Storage `objects` policies SELECT and INSERT to authenticated using/with check `bucket_id='wedding-docs' AND public.is_staff()`; no UPDATE/DELETE (upload with `upsert:false`). Verify filename prefix and file type in client and RPC metadata; RPC verifies first path segment equals wedding UUID. Generate signed download URLs for staff only (5 min). Agreement signed copy is immutable text in DB, printable/downloadable by staff, not a public bucket object. Failed metadata save may leave an orphan file; acceptable for prototype, no automatic cleanup. No private attachments exposed before agreement is signed; UI/service disallow quote attachment sharing prior to signed agreement. Couple has no access to staff quote routes regardless.

## 3. Shared TypeScript contracts

M1 owns `src/types/database.ts` (generated) and `src/types/domain.ts`. Generate with `supabase gen types typescript --project-id <id> --schema public > src/types/database.ts` or dashboard type export. M1 commits types; nobody independently invents table shapes. If CLI unavailable, use dashboard export. Type aliases below give exact shared shapes via generated schema; bigint values returned by API are validated/converted to safe number at service boundary if strings. Domain type file:

```ts
import type { Database } from './database';
export type UUID = string;
export type ISODate = string;
export type ISODateTime = string;
export type Paise = number;
type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];
export type Staff = Row<'staff_profiles'>;
export type Wedding = Row<'weddings'>;
export type Agreement = Row<'agreements'>;
export type Task = Row<'tasks'>;
export type Milestone = Row<'milestones'>;
export type Vendor = Row<'vendors'>;
export type VendorSlot = Row<'vendor_slots'>;
export type Quotation = Omit<Row<'quotations'>,'line_items'> & {line_items: QuoteLine[]};
export type Award = Row<'awards'>;
export type TimelineEvent = Row<'timeline_events'>;
export type Checkin = Row<'checkins'>;
export type Incident = Row<'incidents'>;
export type Guest = Row<'guests'>;
export type Extra = Row<'extras'>;
export type Invoice = Row<'invoices'>;
export type Payment = Row<'payments'>;
export type WorkLog = Row<'work_logs'>;
export type WeddingStatus = 'enquiry'|'consultation'|'proposal'|'confirmed'|'completed';
export type Package = 'full_service'|'day_of';
export type TaskStatus = 'to_plan'|'in_progress'|'blocked'|'done';
export type QuoteStatus = 'requested'|'received'|'selected'|'closed';
export type MilestoneKind = 'booking'|'advance'|'final';
export type PaymentKind = 'client_milestone'|'client_extra'|'vendor_advance'|'vendor_settlement';
export interface QuoteLine { label:string; qty:number; unit_paise:Paise }
export interface EnquiryInput {
  id?:UUID; couple_name:string; contact_name:string; phone:string; email?:string|null;
  source:'call'|'instagram'|'whatsapp'|'referral'|'other'; package:Package;
  city:string; venue?:string|null; theme:string; guest_count:number; budget_paise:Paise;
  start_date:ISODate; end_date:ISODate; consultation_at?:ISODateTime|null; notes?:string; planner_id:UUID;
}
export interface BookingInput { reference:string; idempotency_key:UUID; paid_at:ISODateTime; amount_paise:Paise }
export type PaymentInput = BookingInput & (
  {kind:'client_milestone'; milestone_id:UUID} | {kind:'client_extra'; extra_id:UUID} |
  {kind:'vendor_advance'|'vendor_settlement'; award_id:UUID});
export interface ConfirmationResult { wedding_id:UUID; task_count:number; milestone_count:number; booking_payment_id:UUID; already_confirmed:boolean }
export interface AgreementPublic { couple_name:string; terms:string; contract_paise:Paise; start_date:ISODate; end_date:ISODate; signed_at:ISODateTime|null }
export interface RSVPInput { rsvp:'accepted'|'declined'; attending_count:number; meal_preference?:string|null }
export interface GuestPublic { name:string; party_size:number; rsvp:'pending'|'accepted'|'declined'; attending_count:number; couple_name:string; start_date:ISODate; venue:string|null }
export interface VendorBalance { wedding_id:UUID; award_id:UUID; agreed_paise:Paise; approved_extra_paise:Paise; expected_paise:Paise; billed_paise:Paise|null; paid_paise:Paise; outstanding_paise:Paise; due_on:ISODate; invoice_status:'missing'|'draft'|'approved'; discrepancy_paise:Paise|null }
export interface Receivable { wedding_id:UUID; target_id:UUID; kind:'client_milestone'|'client_extra'; label:string; amount_paise:Paise; paid_paise:Paise; outstanding_paise:Paise; due_on:ISODate; status:'unpaid'|'partial'|'paid'|'overdue' }
export interface WeddingFinancials { wedding_id:UUID; revenue_paise:Paise; client_paid_paise:Paise; receivable_paise:Paise; vendor_cost_paise:Paise; internal_extra_cost_paise:Paise; labour_cost_paise:Paise; vendor_paid_paise:Paise; vendor_outstanding_paise:Paise; profit_paise:Paise; margin_pct:number|null; finalized:boolean }
export interface SeasonRow extends WeddingFinancials { couple_name:string; city:string; start_date:ISODate; status:WeddingStatus }
export interface VendorPerformance { vendor_id:UUID; name:string; awarded_count:number; checked_in_count:number; on_time_count:number; late_count:number; incident_count:number; on_time_pct:number|null }
```

Text CHECK columns generate `string`; refine by exported unions/guards, do not use `as any`. Services return `Promise<T>`, throw typed/mapped `Error` on failure; no mixed `{data,error}` across feature boundaries. Always scope single-wedding reads and updates by `.eq('wedding_id', weddingId)` plus child `id`. `getWedding(id)` uses `.eq('id',id)`. Global analytics reads across staff-visible weddings explicitly. Use `.single()` where exactly one expected, `.maybeSingle()` for optional record. Query lists with stable order; paginate or page through >1000 rows (Supabase default limit), especially season tasks/guests. No frontend mock fallback.

## 4. Repository ownership, routes and service contracts

```text
KnotOS/
├── ARCHITECTURE.md                 M1
├── AGENTS.md                       M1
├── README.md                       M1 (M4 supplies demo/pitch notes)
├── .env.example                    M1
├── package.json / package-lock.json M1 only
├── vite.config.ts / tsconfig*.json M1
├── vercel.json                     M1
├── supabase/
│   └── migrations/
│       ├── 001_schema.sql          M1: all tables, RLS, storage
│       ├── 002_core_rpcs.sql       M1: CRM, agreement, confirmation, tasks
│       ├── 003_vendor_rpcs.sql     M2: quotes, award, check-in
│       ├── 004_finance_rpcs.sql    M3: ledger, extras, invoices, analytics
│       └── 005_guest_rpcs.sql      M4: guest/RSVP
├── scripts/seed.mjs                M1 (M2/M3/M4 contribute seed functions below)
├── scripts/seed-vendors.mjs        M2
├── scripts/seed-finance.mjs        M3
├── scripts/seed-guests.mjs         M4
├── src/
│   ├── main.tsx / App.tsx          M1
│   ├── app/router.tsx              M1: ONLY route registration
│   ├── app/AuthProvider.tsx        M1
│   ├── app/RequireStaff.tsx        M1
│   ├── lib/supabase.ts             M1
│   ├── lib/money.ts / dates.ts     M1
│   ├── lib/errors.ts               M1
│   ├── types/database.ts / domain.ts M1
│   ├── layouts/AppShell.tsx        M4
│   ├── layouts/WeddingLayout.tsx   M4
│   ├── components/ui/             M4
│   ├── styles/index.css            M4
│   └── features/
│       ├── auth/LoginPage.tsx      M1
│       ├── crm/{WeddingsPage,WeddingOverviewPage,AgreementPage,SignPage,TasksPage}.tsx M1
│       ├── crm/service.ts          M1
│       ├── vendors/{VendorsPage,QuoteComparePage,LivePage}.tsx M2
│       ├── vendors/service.ts      M2
│       ├── finance/{FinancePage,FounderPage}.tsx M3
│       ├── finance/service.ts      M3
│       ├── guests/{GuestsPage,RsvpPage}.tsx M4
│       └── guests/service.ts       M4
└── docs/{QA.md,DEMO.md}            M4
```

Every listed page is a default export; each feature owns child components within its folder. `WeddingLayout` reads `weddingId` route param, renders breadcrumbs, status, tabs and `<Outlet/>`; use `useParams` in children. M1 registers all routes once (placeholder pages initially permitted). Never navigate by couple name or duplicate wedding state. No feature-to-feature imports except shared types/UI/lib; cross-module transitions through routes + DB. File names inside `{...}` are separate files.

| Route | Owner / page | User-visible contract |
|---|---|---|
| `/login` | M1 LoginPage | Supabase login, no self-signup |
| `/` | M1 router | redirect to `/weddings` |
| `/weddings` | M1 WeddingsPage | pipeline list/filter/create enquiry |
| `/weddings/:weddingId` | M1 WeddingOverviewPage | consultation, proposal, budget, confirm/complete |
| `/weddings/:weddingId/agreement` | M1 AgreementPage | issue, copy link, signed receipt, print |
| `/sign/:token` | M1 SignPage (public) | mobile acceptance, no staff data |
| `/weddings/:weddingId/tasks` | M1 TasksPage | board, filter, owner/status/due date |
| `/weddings/:weddingId/vendors` | M2 VendorsPage | slots, quotation requests, award list |
| `/weddings/:weddingId/vendors/:slotId` | M2 QuoteComparePage | 3-column line items and choose winner |
| `/weddings/:weddingId/live` | M2 LivePage | schedule, arrivals, incident board |
| `/weddings/:weddingId/finance` | M3 FinancePage | milestones, extras, invoice matching, ledger |
| `/founder` | M3 FounderPage | 25-wedding KPIs, due dates, vendor performance, CSV |
| `/weddings/:weddingId/guests` | M4 GuestsPage | guest list/RSVP totals, invite links |
| `/rsvp/:token` | M4 RsvpPage (public) | party response, mobile-friendly |

### Service and RPC naming

All signatures below are exact service exports; use positional `weddingId` first in client functions, `p_wedding_id` in RPCs. RPCs take `p_input jsonb` for complex payloads (keys exactly match TS fields); other named parameters are shown below. Return row JSON or named object; never generic success booleans except where declared. Direct queries use the indicated tables, not new endpoints. Services derive/normalize JSON types on return. Protected RPCs start `if not public.is_staff() then raise exception 'FORBIDDEN'; end if;`. Every mutation to critical wedding state first locks `SELECT ... FROM public.weddings WHERE id=p_wedding_id FOR UPDATE`; if missing raise `NOT_FOUND`. This per-wedding lock is shared across modules, so confirmation, payment, award, extras and invoice updates cannot race. Functions execute atomically in Postgres transactions. No multi-request substitute for an RPC.

**M1 — crm/service.ts**

| Service (return) | Backend / arguments |
|---|---|
| `listWeddings(): Wedding[]` | weddings order by start_date |
| `getWedding(weddingId): Wedding` | weddings by id |
| `listStaff(): Staff[]` | staff_profiles |
| `createEnquiry(input: EnquiryInput): Wedding` | `create_enquiry(p_input)` |
| `updateEnquiry(weddingId, input: Partial<Omit<EnquiryInput,'id'>> & {status?:'enquiry'|'consultation'|'proposal'}): Wedding` | `update_enquiry(p_wedding_id,p_input)` |
| `getAgreement(weddingId): Agreement \| null` | agreements |
| `issueAgreement(weddingId, input:{terms:string;contract_paise:Paise}): {agreement_id:UUID;token:string}` | `issue_agreement(p_wedding_id,p_input)` |
| `getPublicAgreement(token): AgreementPublic` | `get_public_agreement(p_token)` |
| `signAgreement(token, signerName, consent:boolean): {signed_at:ISODateTime}` | `sign_agreement(p_token,p_signer_name,p_consent)` |
| `confirmWedding(weddingId,input:BookingInput): ConfirmationResult` | `confirm_wedding(p_wedding_id,p_input)` |
| `completeWedding(weddingId): Wedding` | `complete_wedding(p_wedding_id)` |
| `listTasks(weddingId): Task[]` | tasks by due_on/template_key |
| `updateTask(weddingId,taskId,patch:Partial<Pick<Task,'status'\|'owner_id'\|'due_on'>>): Task` | direct tasks update |

`create_enquiry`: validate required fields, default `id`, status enquiry, allow supplied UUID for seed, no confirmed_at from client. `update_enquiry`: before issue allow fields/stage; after issue freeze date, package, budget, couple identity, venue and all agreement-relevant fields (allow notes/consultation and stage until confirmation). After confirmation use only `complete_wedding`, plus notes update if desired through same RPC. `issue_agreement`: lock wedding, only consultation/proposal, contract <= budget, nonempty terms; embed canonical couple/package/dates/contract and 30/50/20 terms in `terms` plus supplied text. One agreement per wedding; before signature a repeated issue with identical contract/terms rotates token and expiry (7 days); changed terms rejected. Once signed, cannot reissue or edit. Generate 32 random bytes, hex encode; store only SHA-256 hex hash using `extensions.digest`; return raw token once. `get_public_agreement`: compare hash and expiry; return minimal fields above (no contacts or financial records beyond agreed contract). `sign_agreement`: token hash lookup, lock wedding then re-read agreement and token; require unexpired, consent true, nonblank typed signer. Set signed_at server now, signed_copy = canonical terms + name + acceptance statement + timestamp; repeated same signer returns original signed_at, different signer conflicts. Render copy safely as text, no unsafe HTML. A simple browser print-to-PDF/download text is sufficient; describe as electronic acceptance, no claim of certified signature. `complete_wedding`: only confirmed, end_date <= IST today, idempotent if completed; invoices may still be due. Only after confirmed can payment ledger, extras and live operations be meaningfully used (RPC checks for critical money paths; UI gates live ops).

**M2 — vendors/service.ts**

| Service (return) | Backend |
|---|---|
| `listVendors(): Vendor[]`, `createVendor(input): Vendor` | vendors; input name/category/contact_name?/phone?/email? |
| `listSlots(weddingId): VendorSlot[]`, `createSlot(weddingId,input:{label:string;category:string;guest_count?:number}): VendorSlot` | vendor_slots; `create_slot(p_wedding_id,p_input)` |
| `listQuotes(weddingId,slotId): Quotation[]` | quotations (join vendor name separately) |
| `saveQuote(weddingId,slotId,input:QuoteInput): Quotation` | `save_quotation(p_wedding_id,p_slot_id,p_input)` |
| `selectQuote(weddingId,slotId,quoteId): Award` | `select_quotation(p_wedding_id,p_slot_id,p_quote_id)` |
| `listAwards(weddingId): Award[]` | awards; quote/vendor maps by IDs |
| `setExpectedArrival(weddingId,awardId,at:ISODateTime): Award` | direct awards update |
| `listTimeline(weddingId): TimelineEvent[]` | timeline_events ascending scheduled_at |
| `saveTimeline(weddingId,input:TimelineInput): TimelineEvent` | direct insert/update |
| `listCheckins(weddingId): Checkin[]` | checkins |
| `checkInVendor(weddingId,awardId): Checkin` | `check_in_vendor(p_wedding_id,p_award_id)` |
| `listIncidents(weddingId): Incident[]`, `saveIncident(weddingId,input:IncidentInput): Incident` | direct incidents insert/update |

Add these input interfaces to domain.ts (M1 owns, M2 requests changes):
```ts
export interface QuoteInput { vendor_id:UUID; status:'requested'|'received'; total_paise?:Paise|null; per_plate_paise?:Paise|null; overtime_hour_paise?:Paise|null; menu?:string|null; inclusions?:string|null; exclusions?:string|null; pdf_path?:string|null; line_items:QuoteLine[] }
export type TimelineInput = Pick<TimelineEvent,'title'|'location'|'scheduled_at'|'owner_id'|'status'|'actual_at'|'notes'> & {id?:UUID};
export type IncidentInput = Pick<Incident,'award_id'|'title'|'detail'|'priority'|'status'|'owner_id'|'resolved_at'|'resolution'> & {id?:UUID};
```
On updates, omit immutable `award_id` from incident update payload (only set on insert); use `id` to scope, never update id/wedding_id. `create_slot` allowed before/after confirmation. `save_quotation`: lock wedding then slot, refuse if award exists, upsert by slot+vendor, validate qty positive integers, safe amounts, array items, received total >0 and if line_items supplied sum equals total. For 3 caterers normalize comparable labels (food, service, setup etc.) and show missing as dash, price per plate/overtime separately; per-plate informational, not extra additive charge. Quote PDF optional; no OCR. `check_in_vendor`: lock confirmed/completed wedding, verify award, insert server now and auth.uid; duplicate returns existing first arrival. Live status computed: no check-in and now>expected = late, no expected = unscheduled, arrived_at>expected = arrived late, else arrived (arrival without expected = arrived, unknown punctuality). Timeline use actual_at for start/completion as needed; delayed state/manual delay and overdue planned events visible. Incident resolution requires owner + resolution.

**M3 — finance/service.ts**

| Service (return) | Backend |
|---|---|
| `listMilestones(weddingId): Milestone[]` | milestones |
| `listPayments(weddingId): Payment[]` | payments by paid_at desc |
| `recordPayment(weddingId,input:PaymentInput): Payment` | `record_payment(p_wedding_id,p_input)` |
| `listExtras(weddingId): Extra[]`, `createExtra(weddingId,input:ExtraInput): Extra` | extras; `create_extra(p_wedding_id,p_input)` |
| `decideExtra(weddingId,extraId,decision:'approved'\|'rejected'): Extra` | `decide_extra(p_wedding_id,p_extra_id,p_decision)` |
| `listInvoices(weddingId): Invoice[]`, `saveInvoice(weddingId,input:InvoiceInput): Invoice` | invoices; `save_invoice(p_wedding_id,p_input)` |
| `approveInvoice(weddingId,invoiceId): Invoice` | `approve_invoice(p_wedding_id,p_invoice_id)` |
| `listWorkLogs(weddingId): WorkLog[]`, `addWorkLog(weddingId,input:WorkLogInput): WorkLog` | work_logs direct |
| `getReconciliation(weddingId): {vendors:VendorBalance[];receivables:Receivable[];summary:WeddingFinancials}` | `get_reconciliation(p_wedding_id)` |
| `getSeason(from:ISODate,to:ISODate): SeasonRow[]` | `get_season(p_from,p_to)` |
| `getVendorPerformance(from:ISODate,to:ISODate): VendorPerformance[]` | `get_vendor_performance(p_from,p_to)` |
| `getUpcoming(days:number): {receivables:Receivable[];vendors:VendorBalance[]}` | `get_upcoming(p_days)` (include overdue) |

```ts
export interface ExtraInput { award_id?:UUID|null; description:string; quantity:number; unit_cost_paise:Paise; unit_charge_paise:Paise; due_on:ISODate }
export interface InvoiceInput { award_id:UUID; invoice_number:string; billed_base_paise:Paise; billed_extra_paise:Paise; due_on:ISODate; pdf_path?:string|null }
export type WorkLogInput = Pick<WorkLog,'staff_id'|'work_date'|'minutes'|'hourly_rate_paise'|'description'>;
```
Analytics RPCs may be `SECURITY INVOKER` with staff check and RLS, or definer with explicit staff check. Aggregate in SQL independently per table/target; avoid multiplying rows by joining raw invoices/payments/extras/guests. Use JSON objects matching TS. CSV export client-side with escaped commas/quotes/newlines and spreadsheet formula injection mitigation (`'=`, `'+`, `'-`, `'@` prefix for text starting with formula chars), currency in INR, no personal contact details.

**M4 — guests/service.ts**

| Service (return) | Backend |
|---|---|
| `listGuests(weddingId): Guest[]` | guests ordered name, paginated |
| `createGuest(weddingId,input:GuestInput): Guest` | `create_guest(p_wedding_id,p_input)` |
| `updateGuest(weddingId,guestId,patch:Partial<Omit<GuestInput,'party_size'>>): Guest` | direct guest fields update |
| `issueRsvpLink(weddingId,guestId): {token:string}` | `issue_rsvp_link(p_wedding_id,p_guest_id)` |
| `setRsvp(weddingId,guestId,input:RSVPInput): Guest` | `set_rsvp(p_wedding_id,p_guest_id,p_input)` |
| `getPublicGuest(token): GuestPublic` | `get_public_guest(p_token)` |
| `submitRsvp(token,input:RSVPInput): {rsvp:string;attending_count:number}` | `submit_rsvp(p_token,p_input)` |

```ts
export interface GuestInput { name:string; phone?:string|null; email?:string|null; party_size:number; side:'bride'|'groom'|'other'; meal_preference?:string|null; notes?:string|null }
```
Generate/hash tokens as agreement; rotating link invalidates previous; expiry at wedding end (IST end of day); completed wedding rejects public updates. Public response validates token and count (declined=0, accepted 1..party_size), returns only response, no contact details. Staff RSVP uses same rules. Lock wedding then guest when changing token/response; public resolve token then lock wedding, re-read guest/hash. No guest hard-delete in MVP; no bulk import required. Totals = sum party_size invited, sum attending_count accepted, sum party_size pending/declined. Guest count for budget can differ from actual banquet attendance. Share link via copy; no messaging API.

## 5. Confirmation — exactly once (M1)

Implement `confirm_wedding(p_wedding_id uuid,p_input jsonb) returns jsonb` in migration 002, as a single database transaction. Use no external calls. Input amounts/reference/idempotency_key/paid_at are required. `record_payment` (M3) must not create booking payment independently; the following transaction is sole initial booking writer. Rounding uses integer floor division, contract >=100 paise:

```text
booking = contract * 30 / 100
advance = contract * 50 / 100
final   = contract - booking - advance
```

Algorithm (SQL PL/pgSQL implementation contract):
1. Check staff; validate UUID, positive safe amount, trimmed nonempty reference, paid_at present and not future (allow 5 min clock skew). Lock wedding `FOR UPDATE`.
2. If already confirmed/completed, find booking milestone + its original payment. Compare normalized reference, amount, paid_at and idempotency key OR normalized reference as described below (same wedding, target, amount, timestamp). If same, return stored IDs/counts with `already_confirmed:true`; otherwise `CONFLICT: wedding already confirmed`. Do not insert or update. If existing record inconsistent, raise invariant error, do not silently heal.
3. Require `status='proposal'`, signed agreement (signed_at present), exact booking amount per contract. Validate all wedding details, assigned staff. Reject duplicate global reference/idempotency key (unless same existing confirmation in step 2). Validate contract <= budget. `today_ist=(now() at time zone 'Asia/Kolkata')::date`.
4. Insert 30 task rows in one `INSERT ... SELECT` from fixed `VALUES` template below; `owner_id=wedding.planner_id` (staff can reassign later); status `to_plan`; compute due date from start or end. Do not use blanket `ON CONFLICT DO NOTHING`: pre-existing unexpected tasks indicate inconsistent state and should abort.
5. Insert 3 milestones in one statement, booking due `today_ist`, advance due `start_date-30`, final due `end_date+1` (past dates intentionally overdue); capture booking milestone ID using `RETURNING` or select unique key.
6. Insert payment kind `client_milestone` targeting booking milestone with original input and recorded_by=auth.uid(). Unique normalized reference + idempotency key enforce no duplicates across all weddings. No separate deposit amount field on wedding.
7. Set status confirmed, confirmed_at server now. Return `{wedding_id,task_count:30,milestone_count:3,booking_payment_id,already_confirmed:false}`. All steps rollback on any error. Concurrent submissions serialize on wedding row. Assert count=30/3 (and booking payment exists) on replay. Booking payments cannot be edited/deleted or supplemented.

Template: keys immutable, categories match schema, negative offsets use `start_date`, `E+` uses `end_date`, day 0/1/2 clamp to end_date for shorter packages. Use same 30 tasks for both packages (planner can mark out-of-scope tasks done with team agreement; no alternative template for MVP).

| Key | Task | Category | Offset days |
|---|---|---|---:|
| T01 | Confirm planning brief | planning | -90 |
| T02 | Finalize budget and scope | planning | -85 |
| T03 | Assign planning team | planning | -80 |
| T04 | Shortlist venues | venue | -75 |
| T05 | Conduct venue site visit | venue | -70 |
| T06 | Confirm venue booking | venue | -65 |
| T07 | Prepare theme moodboard | design | -60 |
| T08 | Approve decor concept | design | -55 |
| T09 | Finalize floor plan | design | -45 |
| T10 | Compare catering quotes | vendors | -50 |
| T11 | Book catering vendor | vendors | -45 |
| T12 | Confirm decorators and florist | vendors | -45 |
| T13 | Confirm photographer and video | vendors | -40 |
| T14 | Book DJ and entertainment | vendors | -40 |
| T15 | Confirm makeup and styling | vendors | -35 |
| T16 | Confirm transport and logistics | vendors | -30 |
| T17 | Confirm room allocation | guests | -30 |
| T18 | Send invitations | guests | -45 |
| T19 | Track RSVP and dietary needs | guests | -15 |
| T20 | Finalize guest count | guests | -7 |
| T21 | Confirm tasting and menu | vendors | -14 |
| T22 | Confirm power and backup | venue | -7 |
| T23 | Prepare detailed run sheet | event | -5 |
| T24 | Brief vendors and team | event | -2 |
| T25 | Conduct rehearsal | event | -1 |
| T26 | Coordinate Mehendi | event | 0 |
| T27 | Coordinate Sangeet | event | 1 |
| T28 | Coordinate vows and reception | event | 2 |
| T29 | Coordinate teardown and handover | closure | E+1 |
| T30 | Reconcile invoices and close | closure | E+7 |

## 6. Vendor selection — atomic closure (M2)

`select_quotation(p_wedding_id uuid,p_slot_id uuid,p_quote_id uuid) returns jsonb`:
1. Staff check, lock wedding then `vendor_slots` row by `(wedding_id,id)` for update; check quote belongs to same wedding+slot. Require signed agreement; may select before deposit (matches consultation workflow). Requested quotes cannot win.
2. If award exists for slot: if same quote return existing award, otherwise `CONFLICT`. Never reopen/change winner in MVP. If no award exists, reject selection after wedding completed.
3. Require quote status received and positive total. Insert `awards` copying `agreed_paise=quotation.total_paise`, `payment_due_on=end_date+7`; expected arrival nullable until operations set it. Do not trust input total.
4. Update all competing quotes in that slot to `closed` (including requested); winner to `selected`. Unique index and award constraints enforce one winner; no other slot affected. Return award. Any failure rolls back all changes. `save_quotation` and `create_slot` use same wedding lock; save rejects any awarded slot.
5. Refetch quotes, awards, finance summary. Quote PDF comparison shows line items, menu, inclusions/exclusions, per plate, overtime and total. Close buttons disabled after award. M3 references award IDs, not vendor IDs, for invoices/payments.

## 7. Financial reconciliation (M3)

### 7.1 Immutable ledger and validations

`record_payment(p_wedding_id uuid,p_input jsonb) returns jsonb`. Require confirmed/completed, staff and shared wedding lock. Validate kind + exactly one target, positive safe amount, normalized reference nonempty, UUID idempotency key, paid_at valid and no more than 5 min future. Normalize reference exactly as generated DB column (case-insensitive, strips whitespace). Query by key OR normalized ref **before** evaluating remaining balance. If two different rows match, conflict. If one matches and wedding, kind, target, amount and paid_at match, return existing payment (even if caller created fresh key but reference matches). Otherwise reject `DUPLICATE_REFERENCE` or `CONFLICT`. Unique constraints handle concurrent cross-wedding collisions; catch unique_violation in a nested PL/pgSQL block and re-read matching row under READ COMMITTED, or return conflict if payload not identical. Client must generate `crypto.randomUUID()` once per submit attempt, retain key AND paid_at for retry; require bank/cash receipt reference, never auto-create a new reference on retry. Confirm RPC uses same normalization and global constraints. No payment delete/update or negative entries; no refunds/reversals in prototype. Cannot guarantee detecting duplicates with intentionally different refs; balance cap is additional protection.

Under wedding lock compute target cap and already paid using `coalesce(sum(amount_paise),0)` for exact target. Reject if new amount > cap - paid. Use server-side arithmetic, never client total. For client milestone: cap milestone amount, forbid booking after confirmation transaction. Client extra: require approved and cap qty * unit_charge; no charge = no receivable. Vendor advance: before invoice approval only; cap agreed amount (not extra or draft invoice). Vendor settlement: approved invoice required; cap billed_base + billed_extra. Vendor paid includes both kinds. Insert payment once and return row; status derived, never user-editable. A second distinct payment that exceeds remaining balance is rejected. Advance can be partially paid multiple times with distinct receipts. Do not count vendor advance as expense twice.

### 7.2 Invoice / extra lifecycle

- `create_extra`: confirmed/completed, validate qty/unit amounts and award belongs to wedding if present, status pending. Internal extras use null award_id. `decide_extra`: lock wedding, pending → approved/rejected only; same decision returns row, other decision conflicts. If linked award has approved invoice, reject new approval (resolve extras before invoice approval; no invoice amendment in MVP). Set approved_at server time. Approved extras are immutable. Charge and cost are independent, supporting pass-through or markup.
- `save_invoice`: confirmed/completed, award same wedding, validate positive sum and PDF path; upsert draft by award_id, refuse edits to approved invoice. Draft may mismatch, UI highlights base and extras separately. `approve_invoice`: lock, require draft; base exactly award.agreed_paise; extra exactly sum approved award extras cost; total >= existing vendor paid. Reject mismatch, correct draft first. Same approved invoice returns original; no duplicate invoice per award. Settlement remains blocked on missing/draft invoice. Do not silently replace mismatched bill with quote amount.
- `work_logs`: record staff minutes and hourly rate. Labour cost per row = round(minutes * rate / 60) to nearest paise, sum per wedding. No internal payments workflow; expenses and labour recognized in profitability but not included in vendor payable ledger.

### 7.3 Read model (single source of truth)

Use separate aggregate CTEs keyed by award/milestone/extra/wedding, then joins. Never sum a raw fan-out join. `get_reconciliation` works for any staff-visible wedding; unconfirmed revenue/profit return zero and finalized false; no client due items unless real milestones/approved extras exist; pre-confirmation awards are quote commitments only and excluded from upcoming vendor payables. `get_season` includes confirmed/completed weddings by start_date inclusive; founder UI can show total enquiries separately. All dates IST; overdue = due_on < today and balance >0. `get_upcoming` days 1..90, include overdue + due <= today+days, exclude settled/zero. Vendor due uses invoice due_on if present else award payment_due_on; missing/draft invoices flagged estimated/not payable yet.

| Metric | Formula |
|---|---|
| Client milestone amount | milestones.amount_paise |
| Client extra amount | approved qty × unit_charge_paise |
| Client paid | sum client_milestone + client_extra payments |
| Receivable | sum of client milestone/extra positive balances |
| Award expected | agreed_paise + approved linked extras cost |
| Billed | invoice base + extra, null if missing |
| Discrepancy | billed - expected, also show base/extra differences separately |
| Vendor paid | sum advance + settlement for award |
| Vendor outstanding | expected - paid (approved invoice equals expected); missing/draft = forecast not payable |
| Revenue | sum milestones + approved client extra charges |
| Vendor cost | sum award expected (approved invoice equals expected) |
| Internal extras | sum approved cost for null award_id only |
| Labour cost | sum per-row rounded minutes × rate/60 |
| Profit | revenue - vendor cost - internal extras - labour |
| Margin % | 100 × profit/revenue, null if no revenue |
| Finalized | completed + at least one award + all award invoices approved + no pending extras (operational condition; unpaid balances still possible) |

Receivable status: paid if remaining zero; overdue if due<today; partial if paid>0; else unpaid. Show overdue partial amount as well. Cash collection distinct from earned/projected profit; use label “Projected profit” unless finalized, including missing costs until entered. Do not present 25-wedding profit as cash or audited profit. Vendor performance: aggregate per vendor across awarded weddings in date range; awarded_count count distinct awards, checked_in_count count checkins, on_time_count when expected present & arrived <= expected, late_count arrived > expected, on_time_pct=on_time/(on_time+late) ×100 or null; missing arrival not falsely on time. Incident_count all linked incidents; no subjective scores. Founder charts: revenue vs cost by wedding, profit margin, upcoming receivables/payables, vendor table, season totals; CSV contains filtered rows. Use Recharts responsive containers; no chart library besides Recharts.

## 8. Demo seed — one operational wedding + 24 season summaries

Use `scripts/seed.mjs` with Node and existing Supabase JS SDK. Create one founder and one planner via Supabase Auth dashboard; admin inserts staff rows with corresponding auth UUIDs. Seed runner logs in with planner credentials from local env (`SEED_EMAIL`, `SEED_PASSWORD`; never commit); reads staff list. Use `node --env-file=.env.local scripts/seed.mjs`. Calls same RPCs/direct grants as app, not service-role bypass. Fail fast with stage and wedding ID if error. Use stable wedding IDs `00000000-0000-4000-8000-000000000001` through `...0025` (decimal string left-padded to 12 digits), stable readable receipt refs `DEMO-W01-BOOK`, etc. Do not re-seed into live demo DB blindly: if any seed ID exists, abort and use fresh dev project or manually reset seed rows in reverse FK order as admin. Do not reset after 06:00. Each module seed helper exports async `seedX(client, context)` and checks every response; M1 orchestrates sequentially. Context includes wedding_id, staff_id, start_date/end_date and IDs returned by prior steps. No hardcoded Auth IDs.

### 8.1 Showcase wedding W01 — Aditi & Rohan (fictional)

- Jaipur, Amber Palace (fictional event booking), royal heritage, full service, Instagram, budget ₹2.60 crore, contract ₹2.40 crore, planned 400, wedding dates IST today−2 through today. Contact use fictional demo email `aditi@example.test`, placeholder `0000000000` (no real calls). Consultation and proposal, issue/accept agreement as demo signer, call confirmation with exact booking ₹72 lakh and receipt `DEMO-W01-BOOK`; advance ₹1.20 crore, final ₹48 lakh. Record advance received ₹1.20 crore; leave final and extra charge unpaid. Seed 30 tasks, update first 25 done, T26/T27 done, T28 in_progress, T29/T30 to_plan (27 done total). Booking and advance dates derive from rule; seed booking paid_at now, advance paid_at now or earlier on the wedding date (label seed simulated timeline; booking due uses actual confirmation date).
- Build 18 awarded slots. Catering receives three quotes first: Royal Rasoi ₹48 lakh (₹12,000/plate for 400; overtime ₹35,000/hour; Rajasthani menu), Marwar Feast ₹52 lakh (₹13,000/plate, overtime ₹40,000), Heritage Kitchens ₹56 lakh (₹14,000/plate, overtime ₹45,000). To demonstrate actual line comparison, split each total into food/service/setup lines (qty=1, unit_paise equal to each line total): 40/5/3, 43/6/3, 46/6/4 lakh respectively; per-plate price is total/400 informational, not extra. Select Royal Rasoi, competitors closed. For remaining slots create vendor and received quote (one line), select. Award budget in lakh: venue 45, decor 20, florals 7, photography 9, videography 6, DJ 4, lighting 5, sound 3, makeup 3, transport 5, accommodation 8, mehendi artists 2, entertainment 4, security 2, hospitality 3, generator 2, logistics 4. Total base award cost ₹180 lakh (48 catering + 132 other). First 15 awards (ordered catering then listed order) receive 30% advances, all unique receipts. Add expected arrivals and several checkins; to seed actual timestamps without overriding server check-in use expected timestamps relative to now (one arrived on time, one arrived late); others pending. DJ expected now−20m and no checkin, florist generator incident high priority, bridal car delayed incident critical with no award. Use live timeline relative to now: groom arrival −40m done, garland exchange −15m delayed, vows +30m planned, reception +90m planned; assign staff. Mark owner on each. At least 6 schedule entries incl. prior Mehendi/Sangeet, show timeline sorted and live badges. These times are simulation fixtures, not a claim of real event.
- Extra banquet 60 plates at ₹12,000 cost and ₹13,000 client charge (₹7.20 lakh cost / ₹7.80 lakh charge). Approve extra linked to catering award. Catering invoice draft ₹48 lakh base + ₹8 lakh extras (mismatch ₹80,000); leave draft so judge can correct to ₹7.20 lakh and approve. Catering advance ₹14.40 lakh, expected settlement ₹40.80 lakh, blocked until approved. Other awards: create approved invoice for venue, decor, photography; leave others missing to demonstrate forecast vs payable. Add pending florist generator extra (qty 1, ₹30,000 cost/₹35,000 charge), not counted until approved; keep caterer invoice draft. Labour log rows total ₹2 lakh: 4 staff log rows of 600 minutes at ₹5,000/hour (may be same planner across distinct dates). Internal approved transport incident handling extra ₹50,000, no client charge. No additional vendor settlement in initial seed. Expected revenue ₹247.80 lakh; expected cost ₹189.70 lakh (180+7.20+0.50+2); projected profit ₹58.10 lakh; client received ₹192 lakh; receivable ₹55.80 lakh; catering outstanding ₹40.80 lakh. Founder sees projected because pending extras/missing invoices/wedding still confirmed. Never hardcode these totals in UI; they are QA assertions.
- Guests: 100 named family parties (fictional `Guest Family 001` etc.), party_size=4, 75 accepted ×4=300, 10 declined ×4=40, 15 pending ×4=60. 400 invited, 300 confirmed. Issue one RSVP token for pending party and store only in local seed output/console for live demo; never commit token. Actual banquet headcount 460 represented by extra 60 plates, not inferred from RSVP.
- To show confirmation and winner transaction live without mutating pre-seeded showcase irreversibly, create a fresh lead during demo (or use a disposable dev/test DB and rehearse). On showcase use existing quote compare state and demonstrate a fresh vendor slot or inspect replay result; fresh lead is the actual live confirmation demonstration. Do not call completed/settlement actions on W01 before recording screenshots; reset via a separate dev DB only. New demo lead increases wedding count if confirmed; founder filter can exclude it by choosing its date outside season range or show 26 explicitly. Default founder range IST today−180 through today+180.

### 8.2 Remaining season weddings W02–W25

All fictional summaries in same tables, not a second analytics dataset. Table money in lakh INR; convert by `lakh * 10_000_000` paise. Offset = start date relative to IST today; end=start+2. Contact name couple first name, generic placeholder phone/email, referral, theme royal heritage or garden, budget contract+20 lakh, guest count 400+ (formula 400+10*(index%6)). Package day_of for every fifth index, full_service otherwise. For every row create proposal, signed agreement, confirm (all 30 tasks/3 milestones generated; no detailed event data required), one vendor slot “Summary vendor bundle” with a synthetic vendor `Season Services Jaipur` or `Season Services Udaipur`, quote+award at cost below, approved invoice exact same cost for completed rows only. This single bundle is a compact demo proxy for aggregate vendor costs, NOT a claim each real wedding has one vendor. Add one labour log of 600 minutes at ₹20,000/hour = ₹2 lakh. No extras for summaries. Completed: mark complete (past dates), record booking+advance+final payments, pay vendor 100% via settlement after invoice approval. Confirmed: booking paid; record advance only if offset <=30 and index even; vendor advance 20%, invoice missing. Add check-in only for completed rows if desired (label performance limited coverage, do not fabricate punctuality from missing arrival). Every ref unique `DEMO-Wxx-BOOK/ADV/FINAL/VADV/VSET`. No special summary flag/parallel schema.

| ID | Couple | City | Offset | Contract lakh | Vendor cost lakh | State |
|---|---|---|---:|---:|---:|---|
| 02 | Meera & Arjun | Jaipur | -150 | 180 | 138 | completed |
| 03 | Kavya & Dev | Udaipur | -140 | 220 | 170 | completed |
| 04 | Tara & Kabir | Jaipur | -128 | 160 | 145 | completed |
| 05 | Naina & Veer | Udaipur | -116 | 115 | 120 | completed |
| 06 | Isha & Karan | Jaipur | -105 | 250 | 187 | completed |
| 07 | Riya & Neil | Udaipur | -94 | 195 | 151 | completed |
| 08 | Anaya & Dhruv | Jaipur | -85 | 210 | 159 | completed |
| 09 | Diya & Aarav | Udaipur | -76 | 240 | 189 | completed |
| 10 | Sia & Ayaan | Jaipur | -68 | 125 | 101 | completed |
| 11 | Maya & Vivaan | Udaipur | -60 | 200 | 153 | completed |
| 12 | Myra & Ishaan | Jaipur | -53 | 170 | 175 | completed |
| 13 | Kiara & Aditya | Udaipur | -46 | 290 | 218 | completed |
| 14 | Aisha & Samir | Jaipur | -38 | 185 | 142 | completed |
| 15 | Ira & Yash | Udaipur | -30 | 140 | 108 | completed |
| 16 | Avni & Rishi | Jaipur | -22 | 230 | 176 | completed |
| 17 | Sara & Aman | Udaipur | -14 | 215 | 165 | completed |
| 18 | Pihu & Raghav | Jaipur | -7 | 190 | 145 | completed |
| 19 | Pari & Akash | Udaipur | 8 | 260 | 202 | confirmed |
| 20 | Vanya & Om | Jaipur | 15 | 155 | 122 | confirmed |
| 21 | Shanaya & Kunal | Udaipur | 22 | 210 | 160 | confirmed |
| 22 | Aarna & Siddharth | Jaipur | 29 | 245 | 188 | confirmed |
| 23 | Rhea & Varun | Udaipur | 40 | 275 | 213 | confirmed |
| 24 | Aanya & Manav | Jaipur | 55 | 225 | 170 | confirmed |
| 25 | Prisha & Jai | Udaipur | 70 | 130 | 104 | confirmed |

Seed runner orchestrates core→vendors→finance→guests for W01, then loops 24 summaries. Sequence for each completed summary: create/confirm → award → extra/finance if applicable → approve invoice → record settlement → complete. Backdate simulated payments reasonably (paid_at cannot be future). Seed asserts count 25, W01 task/milestone/quote states, aggregates above, W05/W12 loss-making. Use ID stable and records linked by real returned UUIDs. No real client data.

## 9. Shared UI design system (M4)

KnotOS is a luxury operations dashboard, not a wedding invitation. Warm ivory, ink, emerald and muted gold. CSS variables in `src/styles/index.css`; Tailwind utilities reference vars via arbitrary values (`bg-[var(--surface)]` etc.) or a shared Tailwind theme. Use local/system fonts, no paid fonts or external images required. One shell: left sidebar on desktop, accessible collapsible menu on mobile; wedding tabs Overview / Agreement / Tasks / Vendors / Live / Finance / Guests. Founder link global. Consistent page titles, right-aligned primary action, filters, responsive data tables, empty/loading/error states. No giant hero or gratuitous animation.

```css
:root {
 --bg:#F7F5F0; --surface:#FFFFFF; --ink:#172B27; --muted:#566760;
 --border:#DCE2DD; --primary:#165A46; --primary-hover:#104737; --on-primary:#FFFFFF;
 --gold:#A67C36; --gold-soft:#F6EBDD; --success:#167047; --success-soft:#E6F4EA;
 --warning:#87510B; --warning-soft:#FFF2D8; --danger:#B42318; --danger-soft:#FEECE9;
 --info:#245E8C; --info-soft:#E8F1FA;
 --radius:12px; --radius-sm:8px; --shadow:0 2px 12px rgba(23,43,39,.06);
 --font:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
}
```

Spacing 4/8/12/16/24/32; body 14–16px; headings 24–30px; metric numbers 28–36px; tabular numerals. Desktop sidebar 232px; content max width 1440px; page padding 24 desktop / 16 mobile. Button min height 40px (44 mobile), visible focus ring, labeled inputs, error text, WCAG-style contrast (gold only accents or dark text on gold-soft, not tiny gold on white). Status labels include text, not color alone: planned gray, in progress blue, done/paid green, overdue/late amber or red, blocked/critical red. Recharts palette primary/gold/info/danger; legends and numeric labels. Shared components `Button`, `Card`, `Badge`, `Input`, `Select`, `Modal`, `DataTable`, `EmptyState`, `LoadingState`, `ErrorState`, `Money`, `PageHeader`, `StatCard`. Export from `components/ui/index.ts`. Use standard native HTML controls as fallback; no dependency on component toolkit. Ensure sign/RSVP links open correctly on mobile and without authentication.

## 10. Acceptance criteria / definition of done

| Owner | Test | Pass condition |
|---|---|---|
| M1 | Auth / RLS | Staff signs in; anon/nonstaff direct table queries return no records or permission errors; no staff self-creation; public token endpoints expose only intended fields; no service key in browser |
| M1 | CRM | Create enquiry with budget/theme/date/count/source, reload persists; schedule consultation and advance to proposal; shared wedding_id on tabs |
| M1 | Agreement | Valid token opens phone-friendly page; consent required; invalid/expired token rejected; staff sees immutable name/time/signed copy; signed agreement required for award/confirmation |
| M1 | Confirm | Unsigned / wrong deposit rejects with zero new rows; valid confirm creates exactly 30 owned tasks + 3 milestones + 1 booking payment; double-click/concurrent same payload returns same payment, conflicting replay fails; unique reference across wedding rejected; failure rolls back |
| M1 | Task workflow | Due dates and owner visible; status update persists; no duplicated template keys or extra tasks via API |
| M2 | Compare | Three caterer quotes display line-by-line/per plate/menu/extras/total; PDF upload optional but private; compare total reflects stored quote |
| M2 | Select | Selecting one received quote closes both others; only one award; retry same returns existing; concurrent different winner fails; cross-wedding quote fails; other slots unaffected |
| M2 | Live | Sorted minute timeline; late DJ visible without checkin, after check-in actual time/status changes and persists; duplicate check-in returns first; assign/resolve incidents with owner and resolution |
| M3 | Milestones | 30/50/20 sums exactly to contract; booking paid; partial/overdue states derived; no overpayment |
| M3 | Extras/invoices | 60 plates approved yields ₹7.2L cost/₹7.8L charge; draft mismatch ₹0.8L visible, approval blocked; corrected invoice approves and settlement cap ₹40.8L |
| M3 | Ledger | Replay same key/ref no new row, changed payload same reference rejects, different ref exceeding balance rejects; parallel payments cannot exceed cap; cross-wedding target fails; immutable ledger |
| M3 | Season | 25 seeded weddings (17 completed/8 confirmed), two losses (W05/W12), W01 expected figures match, labour costs included, upcoming due/overdue list and CSV; no double-counting extras/advances |
| M4 | RSVP | 400 invited/300 accepted W01; public pending party RSVP updates totals; over-party/invalid token fails; no contacts exposed; mobile works |
| M4 | UI/QA | All links/routes reload correctly on Vercel, mobile no horizontal page overflow (table scroll allowed), loading/error/empty states, no console errors on demo path |
| All | Integration | One real Supabase project, clean clone/build, migrations applied once in order, no mock data fallback, no unresolved imports, deployed URL works incognito and seed credentials ready for judges |

Mandatory DB smoke tests use two sessions or parallel `Promise.allSettled`, not just disabled buttons: same confirmation payload ×2, different winner ×2, same payment ref ×2, distinct payments each > half of outstanding ×2, cross-wedding foreign target, anon and nonstaff reads/writes. Query counts after each test. Use disposable wedding/test DB; never pollute showcase. Do not claim tests passed until actually run. M4 records result and screenshot in `docs/QA.md`.

## 11. Integration and submission

M1 creates project/branch, applies 001, shares types/env and stable interfaces immediately; other migrations reviewed and applied in numerical order. M1 can implement 002 in parallel with 003/004/005; no SQL function should depend on not-yet-applied RPC except if explicitly created after it (confirmation inserts booking ledger itself). Merge with `npm run build` (`tsc -b && vite build`); ensure package lock committed. Deploy preview early and promote stable main. 06:00 freeze features; 06:00–09:00 submission preparation, critical fixes only. Deliver GitHub repo, Vercel URL, presentation, and short demo credentials separately if permitted by organizers; no passwords or keys in repo. Document known limitations and reproducible setup. See AGENTS.md for exact team cadence.
