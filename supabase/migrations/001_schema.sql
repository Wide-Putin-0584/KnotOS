-- KnotOS canonical shared schema, staff-only access, private document storage.
create extension if not exists pgcrypto with schema extensions;
create domain public.money_paise as bigint check (value between 0 and 1000000000000);

create table public.staff_profiles (
  id uuid primary key references auth.users(id),
  display_name text not null,
  role text not null check (role in ('founder','planner'))
);
create table public.weddings (
  id uuid primary key default gen_random_uuid(),
  couple_name text not null check (length(trim(couple_name)) > 0),
  contact_name text not null, phone text not null, email text,
  source text not null check (source in ('call','instagram','whatsapp','referral','other')),
  package text not null check (package in ('full_service','day_of')),
  status text not null default 'enquiry' check (status in ('enquiry','consultation','proposal','confirmed','completed')),
  city text not null, venue text, theme text not null,
  guest_count int not null check (guest_count > 0),
  budget_paise public.money_paise not null check (budget_paise > 0),
  start_date date not null, end_date date not null check (end_date >= start_date),
  consultation_at timestamptz, notes text not null default '',
  planner_id uuid not null references public.staff_profiles(id),
  confirmed_at timestamptz, created_at timestamptz not null default now(),
  check ((status in ('confirmed','completed')) = (confirmed_at is not null))
);
create table public.agreements (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null unique references public.weddings(id),
  terms text not null, contract_paise public.money_paise not null check (contract_paise >= 100),
  token_hash text not null unique, expires_at timestamptz not null,
  issued_at timestamptz not null default now(), signer_name text, signed_at timestamptz, signed_copy text,
  check ((signed_at is null and signer_name is null and signed_copy is null) or
         (signed_at is not null and signer_name is not null and signed_copy is not null)),
  unique (wedding_id,id)
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  template_key text not null, title text not null,
  category text not null check (category in ('planning','venue','design','vendors','guests','event','closure')),
  owner_id uuid not null references public.staff_profiles(id), due_on date not null,
  status text not null default 'to_plan' check (status in ('to_plan','in_progress','blocked','done')),
  unique (wedding_id,template_key), unique (wedding_id,id)
);
create table public.milestones (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  kind text not null check (kind in ('booking','advance','final')),
  amount_paise public.money_paise not null check (amount_paise > 0), due_on date not null,
  unique (wedding_id,kind), unique (wedding_id,id)
);
create table public.vendors (
  id uuid primary key default gen_random_uuid(), name text not null, category text not null,
  contact_name text, phone text, email text, unique (name,category)
);
create table public.vendor_slots (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  label text not null, category text not null, guest_count int check (guest_count > 0),
  unique (wedding_id,label), unique (wedding_id,id)
);
create table public.quotations (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  slot_id uuid not null, vendor_id uuid not null references public.vendors(id),
  status text not null default 'requested' check (status in ('requested','received','selected','closed')),
  total_paise public.money_paise, per_plate_paise public.money_paise, overtime_hour_paise public.money_paise,
  menu text, inclusions text, exclusions text, pdf_path text,
  line_items jsonb not null default '[]'::jsonb check (jsonb_typeof(line_items)='array'),
  created_at timestamptz not null default now(),
  check (status not in ('received','selected') or (total_paise > 0 and total_paise is not null)),
  foreign key (wedding_id,slot_id) references public.vendor_slots(wedding_id,id),
  unique (slot_id,vendor_id), unique (wedding_id,id), unique (wedding_id,slot_id,id)
);
create unique index one_selected_quote_per_slot on public.quotations(slot_id) where status='selected';
create table public.awards (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  slot_id uuid not null, quote_id uuid not null,
  agreed_paise public.money_paise not null check (agreed_paise > 0),
  expected_arrival_at timestamptz, payment_due_on date not null, selected_at timestamptz not null default now(),
  foreign key (wedding_id,slot_id,quote_id) references public.quotations(wedding_id,slot_id,id),
  unique (slot_id), unique (quote_id), unique (wedding_id,id)
);
create table public.timeline_events (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  title text not null, location text not null, scheduled_at timestamptz not null,
  owner_id uuid not null references public.staff_profiles(id),
  status text not null default 'planned' check (status in ('planned','running','done','delayed')),
  actual_at timestamptz, notes text not null default '', unique (wedding_id,id)
);
create table public.checkins (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  award_id uuid not null, arrived_at timestamptz not null default now(),
  recorded_by uuid not null references public.staff_profiles(id),
  foreign key (wedding_id,award_id) references public.awards(wedding_id,id),
  unique (award_id), unique (wedding_id,id)
);
create table public.incidents (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  award_id uuid, title text not null, detail text not null,
  priority text not null check (priority in ('low','medium','high','critical')),
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  owner_id uuid not null references public.staff_profiles(id), created_at timestamptz not null default now(),
  resolved_at timestamptz, resolution text,
  check ((status='resolved') = (resolved_at is not null)),
  check (status <> 'resolved' or nullif(trim(resolution),'') is not null),
  foreign key (wedding_id,award_id) references public.awards(wedding_id,id), unique (wedding_id,id)
);
create table public.guests (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  name text not null, phone text, email text, party_size int not null default 1 check (party_size > 0),
  rsvp text not null default 'pending' check (rsvp in ('pending','accepted','declined')),
  attending_count int not null default 0 check (attending_count between 0 and party_size),
  side text not null default 'other' check (side in ('bride','groom','other')),
  meal_preference text, notes text, token_hash text unique,
  check ((rsvp='accepted' and attending_count > 0) or (rsvp<>'accepted' and attending_count=0)),
  unique (wedding_id,id)
);
create table public.extras (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  award_id uuid, description text not null, quantity int not null check (quantity > 0),
  unit_cost_paise public.money_paise not null, unit_charge_paise public.money_paise not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  approved_at timestamptz, due_on date not null, created_at timestamptz not null default now(),
  check (quantity::bigint * unit_cost_paise <= 1000000000000),
  check (quantity::bigint * unit_charge_paise <= 1000000000000),
  check (unit_cost_paise > 0 or unit_charge_paise > 0),
  check ((status='approved') = (approved_at is not null)),
  foreign key (wedding_id,award_id) references public.awards(wedding_id,id), unique (wedding_id,id)
);
create table public.invoices (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  award_id uuid not null unique, invoice_number text not null check (length(trim(invoice_number)) > 0),
  billed_base_paise public.money_paise not null, billed_extra_paise public.money_paise not null default 0,
  status text not null default 'draft' check (status in ('draft','approved')),
  due_on date not null, pdf_path text, approved_at timestamptz,
  check (billed_base_paise + billed_extra_paise between 1 and 1000000000000),
  check ((status='approved') = (approved_at is not null)),
  foreign key (wedding_id,award_id) references public.awards(wedding_id,id), unique (wedding_id,id)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  kind text not null check (kind in ('client_milestone','client_extra','vendor_advance','vendor_settlement')),
  milestone_id uuid, extra_id uuid, award_id uuid,
  amount_paise public.money_paise not null check (amount_paise > 0),
  reference text not null check (length(trim(reference)) > 0),
  reference_norm text generated always as (lower(regexp_replace(trim(reference),'[[:space:]]+','','g'))) stored,
  idempotency_key uuid not null unique, paid_at timestamptz not null,
  recorded_by uuid not null references public.staff_profiles(id),
  foreign key (wedding_id,milestone_id) references public.milestones(wedding_id,id),
  foreign key (wedding_id,extra_id) references public.extras(wedding_id,id),
  foreign key (wedding_id,award_id) references public.awards(wedding_id,id),
  check ((kind='client_milestone' and milestone_id is not null and extra_id is null and award_id is null) or
         (kind='client_extra' and extra_id is not null and milestone_id is null and award_id is null) or
         (kind in ('vendor_advance','vendor_settlement') and award_id is not null and milestone_id is null and extra_id is null)),
  unique (reference_norm), unique (wedding_id,id)
);
create table public.work_logs (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings(id),
  staff_id uuid not null references public.staff_profiles(id), work_date date not null,
  minutes int not null check (minutes between 1 and 1440),
  hourly_rate_paise public.money_paise not null check (hourly_rate_paise <= 100000000),
  description text not null, unique (wedding_id,id)
);
create index weddings_status_date_idx on public.weddings(status,start_date);
create index timeline_wedding_time_idx on public.timeline_events(wedding_id,scheduled_at);
create index payments_wedding_target_idx on public.payments(wedding_id,award_id,milestone_id,extra_id);
create index milestones_due_idx on public.milestones(due_on);
create index awards_due_idx on public.awards(payment_due_on);
create index extras_due_idx on public.extras(due_on);

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_profiles where id=auth.uid());
$$;
revoke all on function public.is_staff() from public,anon,authenticated;
grant execute on function public.is_staff() to authenticated;

-- All operational tables are staff-readable; only the explicitly listed columns
-- and tables below permit direct writes. Critical lifecycle writes use RPCs.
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

-- Private PDF bucket: private object access is staff-only, insert/read only.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('wedding-docs','wedding-docs',false,10485760,array['application/pdf'])
on conflict (id) do update set public=false, file_size_limit=10485760, allowed_mime_types=array['application/pdf'];
create policy wedding_docs_staff_read on storage.objects for select to authenticated
using (bucket_id='wedding-docs' and public.is_staff());
create policy wedding_docs_staff_insert on storage.objects for insert to authenticated
with check (bucket_id='wedding-docs' and public.is_staff());
