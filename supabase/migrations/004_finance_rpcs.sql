-- KnotOS M3 immutable payment ledger, extras, invoice matching, and reconciliation/analytics RPCs.
-- Functions are SECURITY DEFINER with empty search_path and explicit staff authorization.

create or replace function public.record_payment(p_wedding_id uuid, p_input jsonb)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  v_kind text;
  v_milestone_id uuid;
  v_extra_id uuid;
  v_award_id uuid;
  v_amount bigint;
  v_ref text;
  v_ref_norm text;
  v_idem uuid;
  v_paid_at timestamptz;
  existing_count int;
  existing_row public.payments;
  m public.milestones;
  ex public.extras;
  aw public.awards;
  inv public.invoices;
  cap bigint;
  already_paid bigint;
  result public.payments;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  v_kind := nullif(trim(p_input->>'kind'), '');
  if v_kind not in ('client_milestone', 'client_extra', 'vendor_advance', 'vendor_settlement') then
    raise exception 'VALIDATION: invalid payment kind';
  end if;

  v_milestone_id := nullif(trim(p_input->>'milestone_id'), '')::uuid;
  v_extra_id := nullif(trim(p_input->>'extra_id'), '')::uuid;
  v_award_id := nullif(trim(p_input->>'award_id'), '')::uuid;

  if (v_kind = 'client_milestone' and (v_milestone_id is null or v_extra_id is not null or v_award_id is not null))
     or (v_kind = 'client_extra' and (v_extra_id is null or v_milestone_id is not null or v_award_id is not null))
     or (v_kind in ('vendor_advance', 'vendor_settlement') and (v_award_id is null or v_milestone_id is not null or v_extra_id is not null)) then
    raise exception 'VALIDATION: payment target does not match kind';
  end if;

  v_amount := nullif(trim(p_input->>'amount_paise'), '')::bigint;
  v_ref := nullif(trim(p_input->>'reference'), '');
  v_idem := nullif(trim(p_input->>'idempotency_key'), '')::uuid;
  v_paid_at := nullif(trim(p_input->>'paid_at'), '')::timestamptz;

  if v_amount is null or v_amount <= 0 or v_amount > 1000000000000 or v_ref is null or v_idem is null or v_paid_at is null then
    raise exception 'VALIDATION: amount_paise, reference, idempotency_key, and paid_at are required';
  end if;

  if v_paid_at > now() + interval '5 minutes' then
    raise exception 'VALIDATION: paid_at cannot be in the future';
  end if;

  v_ref_norm := lower(regexp_replace(v_ref, '[[:space:]]+', '', 'g'));

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if w.status not in ('confirmed', 'completed') then
    raise exception 'NOT_READY: wedding must be confirmed before recording payments';
  end if;

  -- Check idempotency key or normalized reference before balance cap checks.
  select count(*) into existing_count
  from public.payments
  where idempotency_key = v_idem or reference_norm = v_ref_norm;

  if existing_count > 1 then
    raise exception 'CONFLICT: reference and idempotency_key match different existing payments';
  elsif existing_count = 1 then
    select * into existing_row
    from public.payments
    where idempotency_key = v_idem or reference_norm = v_ref_norm;

    if existing_row.wedding_id = p_wedding_id
       and existing_row.kind = v_kind
       and existing_row.milestone_id is not distinct from v_milestone_id
       and existing_row.extra_id is not distinct from v_extra_id
       and existing_row.award_id is not distinct from v_award_id
       and existing_row.amount_paise = v_amount
       and existing_row.paid_at = v_paid_at then
      return existing_row;
    end if;

    if existing_row.reference_norm = v_ref_norm then
      raise exception 'DUPLICATE_REFERENCE: payment reference already recorded';
    end if;
    raise exception 'CONFLICT: idempotency_key already used with a different payment';
  end if;

  if v_kind = 'client_milestone' then
    select * into m from public.milestones where wedding_id = p_wedding_id and id = v_milestone_id;
    if not found then
      raise exception 'NOT_FOUND: milestone';
    end if;
    if m.kind = 'booking' then
      raise exception 'CONFLICT: booking milestone payment is created only during wedding confirmation';
    end if;
    cap := m.amount_paise;
    select coalesce(sum(amount_paise), 0) into already_paid
    from public.payments
    where wedding_id = p_wedding_id and milestone_id = v_milestone_id;

  elsif v_kind = 'client_extra' then
    select * into ex from public.extras where wedding_id = p_wedding_id and id = v_extra_id;
    if not found then
      raise exception 'NOT_FOUND: extra';
    end if;
    if ex.status <> 'approved' then
      raise exception 'NOT_READY: extra must be approved before collecting client payment';
    end if;
    cap := ex.quantity::bigint * ex.unit_charge_paise;
    if cap <= 0 then
      raise exception 'VALIDATION: non-billable extra has no client receivable';
    end if;
    select coalesce(sum(amount_paise), 0) into already_paid
    from public.payments
    where wedding_id = p_wedding_id and extra_id = v_extra_id;

  elsif v_kind = 'vendor_advance' then
    select * into aw from public.awards where wedding_id = p_wedding_id and id = v_award_id;
    if not found then
      raise exception 'NOT_FOUND: award';
    end if;
    select * into inv from public.invoices where wedding_id = p_wedding_id and award_id = v_award_id;
    if found and inv.status = 'approved' then
      raise exception 'CONFLICT: invoice is approved; record remaining balance as vendor_settlement';
    end if;
    cap := aw.agreed_paise;
    select coalesce(sum(amount_paise), 0) into already_paid
    from public.payments
    where wedding_id = p_wedding_id
      and award_id = v_award_id
      and kind in ('vendor_advance', 'vendor_settlement');

  else -- vendor_settlement
    select * into aw from public.awards where wedding_id = p_wedding_id and id = v_award_id;
    if not found then
      raise exception 'NOT_FOUND: award';
    end if;
    select * into inv from public.invoices where wedding_id = p_wedding_id and award_id = v_award_id;
    if not found or inv.status <> 'approved' then
      raise exception 'NOT_READY: approved vendor invoice required before settlement';
    end if;
    cap := inv.billed_base_paise + inv.billed_extra_paise;
    select coalesce(sum(amount_paise), 0) into already_paid
    from public.payments
    where wedding_id = p_wedding_id
      and award_id = v_award_id
      and kind in ('vendor_advance', 'vendor_settlement');
  end if;

  if v_amount > (cap - already_paid) then
    raise exception 'VALIDATION: payment exceeds remaining balance';
  end if;

  begin
    insert into public.payments (
      wedding_id, kind, milestone_id, extra_id, award_id,
      amount_paise, reference, idempotency_key, paid_at, recorded_by
    )
    values (
      p_wedding_id, v_kind, v_milestone_id, v_extra_id, v_award_id,
      v_amount, v_ref, v_idem, v_paid_at, auth.uid()
    )
    returning * into result;
  exception when unique_violation then
    select * into existing_row
    from public.payments
    where idempotency_key = v_idem or reference_norm = v_ref_norm
    limit 1;
    if found
       and existing_row.wedding_id = p_wedding_id
       and existing_row.kind = v_kind
       and existing_row.milestone_id is not distinct from v_milestone_id
       and existing_row.extra_id is not distinct from v_extra_id
       and existing_row.award_id is not distinct from v_award_id
       and existing_row.amount_paise = v_amount
       and existing_row.paid_at = v_paid_at then
      return existing_row;
    end if;
    raise exception 'DUPLICATE_REFERENCE: duplicate payment reference or idempotency key';
  end;

  return result;
end $$;

create or replace function public.create_extra(p_wedding_id uuid, p_input jsonb)
returns public.extras
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  v_award_id uuid;
  v_desc text;
  v_qty int;
  v_unit_cost bigint;
  v_unit_charge bigint;
  v_due_on date;
  result public.extras;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if w.status not in ('confirmed', 'completed') then
    raise exception 'NOT_READY: wedding must be confirmed before logging extras';
  end if;

  v_award_id := nullif(trim(p_input->>'award_id'), '')::uuid;
  if v_award_id is not null and not exists (
    select 1 from public.awards where wedding_id = p_wedding_id and id = v_award_id
  ) then
    raise exception 'NOT_FOUND: award does not belong to wedding';
  end if;

  v_desc := nullif(trim(p_input->>'description'), '');
  v_qty := (p_input->>'quantity')::int;
  v_unit_cost := (p_input->>'unit_cost_paise')::bigint;
  v_unit_charge := (p_input->>'unit_charge_paise')::bigint;
  v_due_on := (p_input->>'due_on')::date;

  if v_desc is null or v_qty is null or v_qty <= 0 or v_due_on is null
     or v_unit_cost is null or v_unit_cost < 0 or v_unit_charge is null or v_unit_charge < 0
     or (v_unit_cost = 0 and v_unit_charge = 0)
     or v_qty::bigint * v_unit_cost > 1000000000000
     or v_qty::bigint * v_unit_charge > 1000000000000 then
    raise exception 'VALIDATION: invalid extra fields';
  end if;

  insert into public.extras (
    wedding_id, award_id, description, quantity, unit_cost_paise, unit_charge_paise, status, due_on
  )
  values (
    p_wedding_id, v_award_id, v_desc, v_qty, v_unit_cost, v_unit_charge, 'pending', v_due_on
  )
  returning * into result;

  return result;
end $$;

create or replace function public.decide_extra(p_wedding_id uuid, p_extra_id uuid, p_decision text)
returns public.extras
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  ex public.extras;
  result public.extras;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'VALIDATION: decision must be approved or rejected';
  end if;

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  select * into ex from public.extras where wedding_id = p_wedding_id and id = p_extra_id for update;
  if not found then
    raise exception 'NOT_FOUND: extra';
  end if;

  if ex.status = p_decision then
    return ex;
  end if;

  if ex.status <> 'pending' then
    raise exception 'CONFLICT: extra already decided';
  end if;

  if p_decision = 'approved' and ex.award_id is not null then
    if exists (
      select 1 from public.invoices
      where wedding_id = p_wedding_id and award_id = ex.award_id and status = 'approved'
    ) then
      raise exception 'CONFLICT: linked vendor invoice is already approved';
    end if;
  end if;

  update public.extras
  set status = p_decision,
      approved_at = case when p_decision = 'approved' then now() else null end
  where id = ex.id
  returning * into result;

  return result;
end $$;

create or replace function public.save_invoice(p_wedding_id uuid, p_input jsonb)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  v_award_id uuid;
  v_inv_num text;
  v_base bigint;
  v_extra bigint;
  v_due date;
  v_pdf text;
  existing_inv public.invoices;
  result public.invoices;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if w.status not in ('confirmed', 'completed') then
    raise exception 'NOT_READY: wedding must be confirmed before saving vendor invoices';
  end if;

  v_award_id := nullif(trim(p_input->>'award_id'), '')::uuid;
  if v_award_id is null or not exists (
    select 1 from public.awards where wedding_id = p_wedding_id and id = v_award_id
  ) then
    raise exception 'NOT_FOUND: award does not belong to wedding';
  end if;

  v_inv_num := nullif(trim(p_input->>'invoice_number'), '');
  v_base := (p_input->>'billed_base_paise')::bigint;
  v_extra := coalesce(nullif(trim(p_input->>'billed_extra_paise'), '')::bigint, 0);
  v_due := (p_input->>'due_on')::date;
  v_pdf := nullif(trim(p_input->>'pdf_path'), '');

  if v_inv_num is null or v_due is null
     or v_base is null or v_base < 0 or v_extra < 0
     or (v_base + v_extra) < 1 or (v_base + v_extra) > 1000000000000 then
    raise exception 'VALIDATION: invalid invoice details';
  end if;

  if v_pdf is not null then
    if v_pdf !~ ('^' || p_wedding_id::text || '/invoices/[0-9a-fA-F-]{36}\.pdf$') then
      raise exception 'VALIDATION: pdf_path must be under <wedding_id>/invoices/<uuid>.pdf';
    end if;
  end if;

  select * into existing_inv
  from public.invoices
  where wedding_id = p_wedding_id and award_id = v_award_id
  for update;

  if found then
    if existing_inv.status = 'approved' then
      raise exception 'CONFLICT: approved invoice cannot be modified';
    end if;
    update public.invoices
    set invoice_number = v_inv_num,
        billed_base_paise = v_base,
        billed_extra_paise = v_extra,
        due_on = v_due,
        pdf_path = coalesce(v_pdf, pdf_path)
    where id = existing_inv.id
    returning * into result;
  else
    insert into public.invoices (
      wedding_id, award_id, invoice_number, billed_base_paise, billed_extra_paise, status, due_on, pdf_path
    )
    values (
      p_wedding_id, v_award_id, v_inv_num, v_base, v_extra, 'draft', v_due, v_pdf
    )
    returning * into result;
  end if;

  return result;
end $$;

create or replace function public.approve_invoice(p_wedding_id uuid, p_invoice_id uuid)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  inv public.invoices;
  aw public.awards;
  expected_extra bigint;
  already_paid bigint;
  result public.invoices;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  select * into inv from public.invoices where wedding_id = p_wedding_id and id = p_invoice_id for update;
  if not found then
    raise exception 'NOT_FOUND: invoice';
  end if;

  if inv.status = 'approved' then
    return inv;
  end if;

  select * into aw from public.awards where wedding_id = p_wedding_id and id = inv.award_id;
  if not found then
    raise exception 'INVARIANT: missing award';
  end if;

  if exists (
    select 1 from public.extras
    where wedding_id = p_wedding_id and award_id = inv.award_id and status = 'pending'
  ) then
    raise exception 'NOT_READY: approve or reject pending extras for this vendor before approving invoice';
  end if;

  select coalesce(sum(quantity::bigint * unit_cost_paise), 0) into expected_extra
  from public.extras
  where wedding_id = p_wedding_id and award_id = inv.award_id and status = 'approved';

  select coalesce(sum(amount_paise), 0) into already_paid
  from public.payments
  where wedding_id = p_wedding_id
    and award_id = inv.award_id
    and kind in ('vendor_advance', 'vendor_settlement');

  if inv.billed_base_paise <> aw.agreed_paise then
    raise exception 'VALIDATION: billed base does not match agreed award amount';
  end if;

  if inv.billed_extra_paise <> expected_extra then
    raise exception 'VALIDATION: billed extras do not match approved vendor extras';
  end if;

  if (inv.billed_base_paise + inv.billed_extra_paise) < already_paid then
    raise exception 'VALIDATION: invoice total cannot be less than vendor payments already recorded';
  end if;

  update public.invoices
  set status = 'approved',
      approved_at = now()
  where id = inv.id
  returning * into result;

  return result;
end $$;

create or replace function public.get_reconciliation(p_wedding_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  today_ist date;
  v_vendors jsonb;
  v_receivables jsonb;
  v_summary jsonb;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  select * into w from public.weddings where id = p_wedding_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  today_ist := (now() at time zone 'Asia/Kolkata')::date;

  with award_extras as (
    select award_id, coalesce(sum(quantity::bigint * unit_cost_paise), 0)::bigint as approved_extra_paise
    from public.extras
    where wedding_id = p_wedding_id and award_id is not null and status = 'approved'
    group by award_id
  ),
  award_payments as (
    select award_id, coalesce(sum(amount_paise), 0)::bigint as paid_paise
    from public.payments
    where wedding_id = p_wedding_id and award_id is not null and kind in ('vendor_advance', 'vendor_settlement')
    group by award_id
  ),
  vendor_rows as (
    select
      aw.wedding_id,
      aw.id as award_id,
      aw.agreed_paise::bigint as agreed_paise,
      coalesce(ae.approved_extra_paise, 0)::bigint as approved_extra_paise,
      (aw.agreed_paise + coalesce(ae.approved_extra_paise, 0))::bigint as expected_paise,
      case when inv.id is not null then (inv.billed_base_paise + inv.billed_extra_paise)::bigint else null end as billed_paise,
      coalesce(ap.paid_paise, 0)::bigint as paid_paise,
      ((aw.agreed_paise + coalesce(ae.approved_extra_paise, 0)) - coalesce(ap.paid_paise, 0))::bigint as outstanding_paise,
      coalesce(inv.due_on, aw.payment_due_on) as due_on,
      coalesce(inv.status, 'missing') as invoice_status,
      case when inv.id is not null
        then ((inv.billed_base_paise + inv.billed_extra_paise) - (aw.agreed_paise + coalesce(ae.approved_extra_paise, 0)))::bigint
        else null end as discrepancy_paise
    from public.awards aw
    left join award_extras ae on ae.award_id = aw.id
    left join award_payments ap on ap.award_id = aw.id
    left join public.invoices inv on inv.wedding_id = p_wedding_id and inv.award_id = aw.id
    where aw.wedding_id = p_wedding_id
    order by aw.selected_at asc
  )
  select coalesce(jsonb_agg(to_jsonb(vendor_rows)), '[]'::jsonb) into v_vendors from vendor_rows;

  with milestone_payments as (
    select milestone_id, coalesce(sum(amount_paise), 0)::bigint as paid_paise
    from public.payments
    where wedding_id = p_wedding_id and milestone_id is not null and kind = 'client_milestone'
    group by milestone_id
  ),
  extra_payments as (
    select extra_id, coalesce(sum(amount_paise), 0)::bigint as paid_paise
    from public.payments
    where wedding_id = p_wedding_id and extra_id is not null and kind = 'client_extra'
    group by extra_id
  ),
  rec_rows as (
    select
      m.wedding_id,
      m.id as target_id,
      'client_milestone'::text as kind,
      initcap(m.kind) || ' milestone' as label,
      m.amount_paise::bigint as amount_paise,
      coalesce(mp.paid_paise, 0)::bigint as paid_paise,
      greatest(0, m.amount_paise - coalesce(mp.paid_paise, 0))::bigint as outstanding_paise,
      m.due_on,
      case
        when (m.amount_paise - coalesce(mp.paid_paise, 0)) <= 0 then 'paid'
        when m.due_on < today_ist then 'overdue'
        when coalesce(mp.paid_paise, 0) > 0 then 'partial'
        else 'unpaid'
      end as status
    from public.milestones m
    left join milestone_payments mp on mp.milestone_id = m.id
    where m.wedding_id = p_wedding_id

    union all

    select
      ex.wedding_id,
      ex.id as target_id,
      'client_extra'::text as kind,
      ex.description as label,
      (ex.quantity::bigint * ex.unit_charge_paise)::bigint as amount_paise,
      coalesce(ep.paid_paise, 0)::bigint as paid_paise,
      greatest(0, (ex.quantity::bigint * ex.unit_charge_paise) - coalesce(ep.paid_paise, 0))::bigint as outstanding_paise,
      ex.due_on,
      case
        when ((ex.quantity::bigint * ex.unit_charge_paise) - coalesce(ep.paid_paise, 0)) <= 0 then 'paid'
        when ex.due_on < today_ist then 'overdue'
        when coalesce(ep.paid_paise, 0) > 0 then 'partial'
        else 'unpaid'
      end as status
    from public.extras ex
    left join extra_payments ep on ep.extra_id = ex.id
    where ex.wedding_id = p_wedding_id
      and ex.status = 'approved'
      and (ex.quantity::bigint * ex.unit_charge_paise) > 0
  )
  select coalesce(jsonb_agg(to_jsonb(rec_rows) order by rec_rows.due_on asc, rec_rows.kind asc), '[]'::jsonb)
  into v_receivables from rec_rows;

  if w.status not in ('confirmed', 'completed') then
    v_summary := jsonb_build_object(
      'wedding_id', p_wedding_id,
      'revenue_paise', 0,
      'client_paid_paise', 0,
      'receivable_paise', 0,
      'vendor_cost_paise', 0,
      'internal_extra_cost_paise', 0,
      'labour_cost_paise', 0,
      'vendor_paid_paise', 0,
      'vendor_outstanding_paise', 0,
      'profit_paise', 0,
      'margin_pct', null,
      'finalized', false
    );
  else
    with m_tot as (
      select coalesce(sum(amount_paise), 0)::bigint as val from public.milestones where wedding_id = p_wedding_id
    ),
    ex_client_tot as (
      select coalesce(sum(quantity::bigint * unit_charge_paise), 0)::bigint as val
      from public.extras where wedding_id = p_wedding_id and status = 'approved'
    ),
    ex_internal_tot as (
      select coalesce(sum(quantity::bigint * unit_cost_paise), 0)::bigint as val
      from public.extras where wedding_id = p_wedding_id and award_id is null and status = 'approved'
    ),
    ex_award_tot as (
      select coalesce(sum(quantity::bigint * unit_cost_paise), 0)::bigint as val
      from public.extras where wedding_id = p_wedding_id and award_id is not null and status = 'approved'
    ),
    aw_tot as (
      select coalesce(sum(agreed_paise), 0)::bigint as val, count(*)::int as cnt
      from public.awards where wedding_id = p_wedding_id
    ),
    pay_client as (
      select coalesce(sum(amount_paise), 0)::bigint as val
      from public.payments where wedding_id = p_wedding_id and kind in ('client_milestone', 'client_extra')
    ),
    pay_vendor as (
      select coalesce(sum(amount_paise), 0)::bigint as val
      from public.payments where wedding_id = p_wedding_id and kind in ('vendor_advance', 'vendor_settlement')
    ),
    lab_tot as (
      select coalesce(sum(round((minutes::numeric * hourly_rate_paise::numeric) / 60.0)), 0)::bigint as val
      from public.work_logs where wedding_id = p_wedding_id
    ),
    inv_approved as (
      select count(*)::int as cnt from public.invoices where wedding_id = p_wedding_id and status = 'approved'
    ),
    pending_ex as (
      select count(*)::int as cnt from public.extras where wedding_id = p_wedding_id and status = 'pending'
    )
    select jsonb_build_object(
      'wedding_id', p_wedding_id,
      'revenue_paise', (m_tot.val + ex_client_tot.val),
      'client_paid_paise', pay_client.val,
      'receivable_paise', greatest(0, (m_tot.val + ex_client_tot.val) - pay_client.val),
      'vendor_cost_paise', (aw_tot.val + ex_award_tot.val),
      'internal_extra_cost_paise', ex_internal_tot.val,
      'labour_cost_paise', lab_tot.val,
      'vendor_paid_paise', pay_vendor.val,
      'vendor_outstanding_paise', ((aw_tot.val + ex_award_tot.val) - pay_vendor.val),
      'profit_paise', ((m_tot.val + ex_client_tot.val) - (aw_tot.val + ex_award_tot.val) - ex_internal_tot.val - lab_tot.val),
      'margin_pct', case when (m_tot.val + ex_client_tot.val) > 0
        then round((((m_tot.val + ex_client_tot.val) - (aw_tot.val + ex_award_tot.val) - ex_internal_tot.val - lab_tot.val)::numeric / (m_tot.val + ex_client_tot.val)::numeric) * 100.0, 2)
        else null end,
      'finalized', (w.status = 'completed' and aw_tot.cnt > 0 and inv_approved.cnt = aw_tot.cnt and pending_ex.cnt = 0)
    )
    into v_summary
    from m_tot, ex_client_tot, ex_internal_tot, ex_award_tot, aw_tot, pay_client, pay_vendor, lab_tot, inv_approved, pending_ex;
  end if;

  return jsonb_build_object(
    'vendors', v_vendors,
    'receivables', v_receivables,
    'summary', v_summary
  );
end $$;

create or replace function public.get_season(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  with target_weddings as (
    select id, couple_name, city, start_date, status
    from public.weddings
    where status in ('confirmed', 'completed')
      and start_date >= p_from
      and start_date <= p_to
  ),
  m_by_w as (
    select wedding_id, coalesce(sum(amount_paise), 0)::bigint as val
    from public.milestones
    group by wedding_id
  ),
  ex_by_w as (
    select
      wedding_id,
      coalesce(sum(quantity::bigint * unit_charge_paise) filter (where status = 'approved'), 0)::bigint as client_charge,
      coalesce(sum(quantity::bigint * unit_cost_paise) filter (where status = 'approved' and award_id is not null), 0)::bigint as award_cost,
      coalesce(sum(quantity::bigint * unit_cost_paise) filter (where status = 'approved' and award_id is null), 0)::bigint as internal_cost,
      count(*) filter (where status = 'pending')::int as pending_cnt
    from public.extras
    group by wedding_id
  ),
  aw_by_w as (
    select wedding_id, coalesce(sum(agreed_paise), 0)::bigint as val, count(*)::int as cnt
    from public.awards
    group by wedding_id
  ),
  inv_by_w as (
    select wedding_id, count(*) filter (where status = 'approved')::int as approved_cnt
    from public.invoices
    group by wedding_id
  ),
  pay_by_w as (
    select
      wedding_id,
      coalesce(sum(amount_paise) filter (where kind in ('client_milestone', 'client_extra')), 0)::bigint as client_paid,
      coalesce(sum(amount_paise) filter (where kind in ('vendor_advance', 'vendor_settlement')), 0)::bigint as vendor_paid
    from public.payments
    group by wedding_id
  ),
  lab_by_w as (
    select wedding_id, coalesce(sum(round((minutes::numeric * hourly_rate_paise::numeric) / 60.0)), 0)::bigint as val
    from public.work_logs
    group by wedding_id
  ),
  rows as (
    select
      tw.id as wedding_id,
      tw.couple_name,
      tw.city,
      tw.start_date,
      tw.status,
      (coalesce(m.val, 0) + coalesce(ex.client_charge, 0))::bigint as revenue_paise,
      coalesce(p.client_paid, 0)::bigint as client_paid_paise,
      greatest(0, (coalesce(m.val, 0) + coalesce(ex.client_charge, 0)) - coalesce(p.client_paid, 0))::bigint as receivable_paise,
      (coalesce(aw.val, 0) + coalesce(ex.award_cost, 0))::bigint as vendor_cost_paise,
      coalesce(ex.internal_cost, 0)::bigint as internal_extra_cost_paise,
      coalesce(lb.val, 0)::bigint as labour_cost_paise,
      coalesce(p.vendor_paid, 0)::bigint as vendor_paid_paise,
      ((coalesce(aw.val, 0) + coalesce(ex.award_cost, 0)) - coalesce(p.vendor_paid, 0))::bigint as vendor_outstanding_paise,
      ((coalesce(m.val, 0) + coalesce(ex.client_charge, 0)) - (coalesce(aw.val, 0) + coalesce(ex.award_cost, 0)) - coalesce(ex.internal_cost, 0) - coalesce(lb.val, 0))::bigint as profit_paise,
      case when (coalesce(m.val, 0) + coalesce(ex.client_charge, 0)) > 0
        then round((((coalesce(m.val, 0) + coalesce(ex.client_charge, 0)) - (coalesce(aw.val, 0) + coalesce(ex.award_cost, 0)) - coalesce(ex.internal_cost, 0) - coalesce(lb.val, 0))::numeric / (coalesce(m.val, 0) + coalesce(ex.client_charge, 0))::numeric) * 100.0, 2)
        else null end as margin_pct,
      (tw.status = 'completed' and coalesce(aw.cnt, 0) > 0 and coalesce(inv.approved_cnt, 0) = coalesce(aw.cnt, 0) and coalesce(ex.pending_cnt, 0) = 0) as finalized
    from target_weddings tw
    left join m_by_w m on m.wedding_id = tw.id
    left join ex_by_w ex on ex.wedding_id = tw.id
    left join aw_by_w aw on aw.wedding_id = tw.id
    left join inv_by_w inv on inv.wedding_id = tw.id
    left join pay_by_w p on p.wedding_id = tw.id
    left join lab_by_w lb on lb.wedding_id = tw.id
    order by tw.start_date asc
  )
  select coalesce(jsonb_agg(to_jsonb(rows)), '[]'::jsonb) into result from rows;

  return result;
end $$;

create or replace function public.get_vendor_performance(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  with scoped_awards as (
    select
      aw.id as award_id,
      q.vendor_id,
      aw.expected_arrival_at,
      ch.arrived_at
    from public.awards aw
    join public.weddings w on w.id = aw.wedding_id
    join public.quotations q on q.id = aw.quote_id
    left join public.checkins ch on ch.award_id = aw.id
    where w.status in ('confirmed', 'completed')
      and w.start_date >= p_from
      and w.start_date <= p_to
  ),
  inc_by_vendor as (
    select
      q.vendor_id,
      count(distinct inc.id)::int as incident_count
    from public.incidents inc
    join public.awards aw on aw.id = inc.award_id
    join public.weddings w on w.id = aw.wedding_id
    join public.quotations q on q.id = aw.quote_id
    where w.status in ('confirmed', 'completed')
      and w.start_date >= p_from
      and w.start_date <= p_to
    group by q.vendor_id
  ),
  agg as (
    select
      v.id as vendor_id,
      v.name,
      count(distinct sa.award_id)::int as awarded_count,
      count(sa.arrived_at)::int as checked_in_count,
      count(*) filter (where sa.arrived_at is not null and sa.expected_arrival_at is not null and sa.arrived_at <= sa.expected_arrival_at)::int as on_time_count,
      count(*) filter (where sa.arrived_at is not null and sa.expected_arrival_at is not null and sa.arrived_at > sa.expected_arrival_at)::int as late_count,
      coalesce(iv.incident_count, 0)::int as incident_count
    from public.vendors v
    join scoped_awards sa on sa.vendor_id = v.id
    left join inc_by_vendor iv on iv.vendor_id = v.id
    group by v.id, v.name, iv.incident_count
    order by awarded_count desc, v.name asc
  ),
  rows as (
    select
      vendor_id,
      name,
      awarded_count,
      checked_in_count,
      on_time_count,
      late_count,
      incident_count,
      case when (on_time_count + late_count) > 0
        then round((on_time_count::numeric / (on_time_count + late_count)::numeric) * 100.0, 2)
        else null end as on_time_pct
    from agg
  )
  select coalesce(jsonb_agg(to_jsonb(rows)), '[]'::jsonb) into result from rows;

  return result;
end $$;

create or replace function public.get_upcoming(p_days int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today_ist date;
  horizon date;
  v_receivables jsonb;
  v_vendors jsonb;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  if p_days is null or p_days < 1 or p_days > 90 then
    raise exception 'VALIDATION: days must be between 1 and 90';
  end if;

  today_ist := (now() at time zone 'Asia/Kolkata')::date;
  horizon := today_ist + p_days;

  with mp as (
    select milestone_id, coalesce(sum(amount_paise), 0)::bigint as paid
    from public.payments where kind = 'client_milestone' and milestone_id is not null
    group by milestone_id
  ),
  ep as (
    select extra_id, coalesce(sum(amount_paise), 0)::bigint as paid
    from public.payments where kind = 'client_extra' and extra_id is not null
    group by extra_id
  ),
  rec_rows as (
    select
      m.wedding_id,
      m.id as target_id,
      'client_milestone'::text as kind,
      initcap(m.kind) || ' milestone' as label,
      m.amount_paise::bigint as amount_paise,
      coalesce(mp.paid, 0)::bigint as paid_paise,
      (m.amount_paise - coalesce(mp.paid, 0))::bigint as outstanding_paise,
      m.due_on,
      case when m.due_on < today_ist then 'overdue' when coalesce(mp.paid, 0) > 0 then 'partial' else 'unpaid' end as status
    from public.milestones m
    join public.weddings w on w.id = m.wedding_id
    left join mp on mp.milestone_id = m.id
    where w.status in ('confirmed', 'completed')
      and m.due_on <= horizon
      and (m.amount_paise - coalesce(mp.paid, 0)) > 0

    union all

    select
      ex.wedding_id,
      ex.id as target_id,
      'client_extra'::text as kind,
      ex.description as label,
      (ex.quantity::bigint * ex.unit_charge_paise)::bigint as amount_paise,
      coalesce(ep.paid, 0)::bigint as paid_paise,
      ((ex.quantity::bigint * ex.unit_charge_paise) - coalesce(ep.paid, 0))::bigint as outstanding_paise,
      ex.due_on,
      case when ex.due_on < today_ist then 'overdue' when coalesce(ep.paid, 0) > 0 then 'partial' else 'unpaid' end as status
    from public.extras ex
    join public.weddings w on w.id = ex.wedding_id
    left join ep on ep.extra_id = ex.id
    where w.status in ('confirmed', 'completed')
      and ex.status = 'approved'
      and (ex.quantity::bigint * ex.unit_charge_paise) > 0
      and ex.due_on <= horizon
      and ((ex.quantity::bigint * ex.unit_charge_paise) - coalesce(ep.paid, 0)) > 0
  )
  select coalesce(jsonb_agg(to_jsonb(rec_rows) order by rec_rows.due_on asc), '[]'::jsonb)
  into v_receivables from rec_rows;

  with ae as (
    select award_id, coalesce(sum(quantity::bigint * unit_cost_paise), 0)::bigint as approved_extra_paise
    from public.extras where award_id is not null and status = 'approved'
    group by award_id
  ),
  ap as (
    select award_id, coalesce(sum(amount_paise), 0)::bigint as paid_paise
    from public.payments where award_id is not null and kind in ('vendor_advance', 'vendor_settlement')
    group by award_id
  ),
  ven_rows as (
    select
      aw.wedding_id,
      aw.id as award_id,
      aw.agreed_paise::bigint as agreed_paise,
      coalesce(ae.approved_extra_paise, 0)::bigint as approved_extra_paise,
      (aw.agreed_paise + coalesce(ae.approved_extra_paise, 0))::bigint as expected_paise,
      case when inv.id is not null then (inv.billed_base_paise + inv.billed_extra_paise)::bigint else null end as billed_paise,
      coalesce(ap.paid_paise, 0)::bigint as paid_paise,
      ((aw.agreed_paise + coalesce(ae.approved_extra_paise, 0)) - coalesce(ap.paid_paise, 0))::bigint as outstanding_paise,
      coalesce(inv.due_on, aw.payment_due_on) as due_on,
      coalesce(inv.status, 'missing') as invoice_status,
      case when inv.id is not null
        then ((inv.billed_base_paise + inv.billed_extra_paise) - (aw.agreed_paise + coalesce(ae.approved_extra_paise, 0)))::bigint
        else null end as discrepancy_paise
    from public.awards aw
    join public.weddings w on w.id = aw.wedding_id
    left join ae on ae.award_id = aw.id
    left join ap on ap.award_id = aw.id
    left join public.invoices inv on inv.award_id = aw.id
    where w.status in ('confirmed', 'completed')
      and coalesce(inv.due_on, aw.payment_due_on) <= horizon
      and ((aw.agreed_paise + coalesce(ae.approved_extra_paise, 0)) - coalesce(ap.paid_paise, 0)) > 0
    order by due_on asc
  )
  select coalesce(jsonb_agg(to_jsonb(ven_rows)), '[]'::jsonb) into v_vendors from ven_rows;

  return jsonb_build_object(
    'receivables', v_receivables,
    'vendors', v_vendors
  );
end $$;

revoke all on function public.record_payment(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.create_extra(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.decide_extra(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.save_invoice(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.approve_invoice(uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_reconciliation(uuid) from public, anon, authenticated;
revoke all on function public.get_season(date, date) from public, anon, authenticated;
revoke all on function public.get_vendor_performance(date, date) from public, anon, authenticated;
revoke all on function public.get_upcoming(int) from public, anon, authenticated;

grant execute on function public.record_payment(uuid, jsonb) to authenticated;
grant execute on function public.create_extra(uuid, jsonb) to authenticated;
grant execute on function public.decide_extra(uuid, uuid, text) to authenticated;
grant execute on function public.save_invoice(uuid, jsonb) to authenticated;
grant execute on function public.approve_invoice(uuid, uuid) to authenticated;
grant execute on function public.get_reconciliation(uuid) to authenticated;
grant execute on function public.get_season(date, date) to authenticated;
grant execute on function public.get_vendor_performance(date, date) to authenticated;
grant execute on function public.get_upcoming(int) to authenticated;
