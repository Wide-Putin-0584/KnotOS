-- KnotOS M2 vendor slots, quotations, atomic selection/award, and live check-in RPCs.
-- Functions are SECURITY DEFINER with empty search_path and staff checks.

create or replace function public.create_slot(p_wedding_id uuid, p_input jsonb)
returns public.vendor_slots
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  clean_label text;
  clean_category text;
  v_guest_count int;
  result public.vendor_slots;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  clean_label := nullif(trim(p_input->>'label'), '');
  clean_category := nullif(trim(p_input->>'category'), '');
  if clean_label is null or clean_category is null then
    raise exception 'VALIDATION: slot label and category are required';
  end if;

  if p_input ? 'guest_count' and nullif(trim(p_input->>'guest_count'), '') is not null then
    v_guest_count := (p_input->>'guest_count')::int;
    if v_guest_count <= 0 then
      raise exception 'VALIDATION: guest_count must be positive';
    end if;
  else
    v_guest_count := null;
  end if;

  insert into public.vendor_slots (wedding_id, label, category, guest_count)
  values (p_wedding_id, clean_label, clean_category, v_guest_count)
  returning * into result;

  return result;
end $$;

create or replace function public.save_quotation(p_wedding_id uuid, p_slot_id uuid, p_input jsonb)
returns public.quotations
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  slot_row public.vendor_slots;
  existing_quote public.quotations;
  v_vendor_id uuid;
  v_status text;
  v_total bigint;
  v_per_plate bigint;
  v_overtime bigint;
  v_menu text;
  v_inclusions text;
  v_exclusions text;
  v_pdf_path text;
  v_lines jsonb;
  elem jsonb;
  elem_qty int;
  elem_unit bigint;
  line_sum bigint := 0;
  line_count int;
  result public.quotations;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  select * into slot_row
  from public.vendor_slots
  where wedding_id = p_wedding_id and id = p_slot_id
  for update;
  if not found then
    raise exception 'NOT_FOUND: vendor slot';
  end if;

  if exists (select 1 from public.awards where slot_id = p_slot_id) then
    raise exception 'CONFLICT: slot already awarded';
  end if;

  v_vendor_id := nullif(trim(p_input->>'vendor_id'), '')::uuid;
  if v_vendor_id is null or not exists (select 1 from public.vendors where id = v_vendor_id) then
    raise exception 'VALIDATION: valid vendor_id is required';
  end if;

  v_status := nullif(trim(p_input->>'status'), '');
  if v_status not in ('requested', 'received') then
    raise exception 'VALIDATION: status must be requested or received';
  end if;

  v_total := nullif(trim(p_input->>'total_paise'), '')::bigint;
  v_per_plate := nullif(trim(p_input->>'per_plate_paise'), '')::bigint;
  v_overtime := nullif(trim(p_input->>'overtime_hour_paise'), '')::bigint;

  if (v_total is not null and (v_total < 0 or v_total > 1000000000000))
     or (v_per_plate is not null and (v_per_plate < 0 or v_per_plate > 1000000000000))
     or (v_overtime is not null and (v_overtime < 0 or v_overtime > 1000000000000)) then
    raise exception 'VALIDATION: monetary amount out of bounds';
  end if;

  v_menu := nullif(trim(p_input->>'menu'), '');
  v_inclusions := nullif(trim(p_input->>'inclusions'), '');
  v_exclusions := nullif(trim(p_input->>'exclusions'), '');
  v_pdf_path := nullif(trim(p_input->>'pdf_path'), '');

  if v_pdf_path is not null then
    if v_pdf_path !~ ('^' || p_wedding_id::text || '/quotes/[0-9a-fA-F-]{36}\.pdf$') then
      raise exception 'VALIDATION: pdf_path must be under <wedding_id>/quotes/<uuid>.pdf';
    end if;
  end if;

  v_lines := coalesce(p_input->'line_items', '[]'::jsonb);
  if jsonb_typeof(v_lines) <> 'array' then
    raise exception 'VALIDATION: line_items must be an array';
  end if;

  line_count := jsonb_array_length(v_lines);
  for elem in select value from jsonb_array_elements(v_lines) loop
    if jsonb_typeof(elem) <> 'object' then
      raise exception 'VALIDATION: invalid line item';
    end if;
    if nullif(trim(elem->>'label'), '') is null then
      raise exception 'VALIDATION: line item label required';
    end if;
    elem_qty := (elem->>'qty')::int;
    elem_unit := (elem->>'unit_paise')::bigint;
    if elem_qty is null or elem_qty <= 0 or elem_unit is null or elem_unit < 0 or elem_unit > 1000000000000 then
      raise exception 'VALIDATION: invalid line item qty or unit_paise';
    end if;
    if elem_qty::bigint * elem_unit > 1000000000000 then
      raise exception 'VALIDATION: line item total exceeds maximum';
    end if;
    line_sum := line_sum + (elem_qty::bigint * elem_unit);
  end loop;

  if line_sum > 1000000000000 then
    raise exception 'VALIDATION: sum of line items exceeds maximum';
  end if;

  if v_status = 'received' then
    if v_total is null or v_total <= 0 then
      raise exception 'VALIDATION: received quotation requires positive total_paise';
    end if;
    if line_count > 0 and line_sum <> v_total then
      raise exception 'VALIDATION: line items total must equal total_paise';
    end if;
  end if;

  select * into existing_quote
  from public.quotations
  where slot_id = p_slot_id and vendor_id = v_vendor_id
  for update;

  if found then
    if existing_quote.status in ('selected', 'closed') then
      raise exception 'CONFLICT: cannot edit selected or closed quotation';
    end if;
    update public.quotations
    set status = v_status,
        total_paise = v_total,
        per_plate_paise = v_per_plate,
        overtime_hour_paise = v_overtime,
        menu = v_menu,
        inclusions = v_inclusions,
        exclusions = v_exclusions,
        pdf_path = coalesce(v_pdf_path, pdf_path),
        line_items = v_lines
    where id = existing_quote.id
    returning * into result;
  else
    insert into public.quotations (
      wedding_id, slot_id, vendor_id, status, total_paise, per_plate_paise,
      overtime_hour_paise, menu, inclusions, exclusions, pdf_path, line_items
    )
    values (
      p_wedding_id, p_slot_id, v_vendor_id, v_status, v_total, v_per_plate,
      v_overtime, v_menu, v_inclusions, v_exclusions, v_pdf_path, v_lines
    )
    returning * into result;
  end if;

  return result;
end $$;

create or replace function public.select_quotation(p_wedding_id uuid, p_slot_id uuid, p_quote_id uuid)
returns public.awards
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  slot_row public.vendor_slots;
  existing_award public.awards;
  quote_row public.quotations;
  result public.awards;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  select * into slot_row
  from public.vendor_slots
  where wedding_id = p_wedding_id and id = p_slot_id
  for update;
  if not found then
    raise exception 'NOT_FOUND: vendor slot';
  end if;

  if not exists (
    select 1 from public.agreements
    where wedding_id = p_wedding_id and signed_at is not null
  ) then
    raise exception 'NOT_READY: signed client agreement required before selecting vendor';
  end if;

  select * into existing_award
  from public.awards
  where slot_id = p_slot_id
  for update;

  if found then
    if existing_award.quote_id = p_quote_id then
      return existing_award;
    end if;
    raise exception 'CONFLICT: vendor slot already awarded';
  end if;

  if w.status = 'completed' then
    raise exception 'CONFLICT: cannot award vendor after wedding completion';
  end if;

  select * into quote_row
  from public.quotations
  where wedding_id = p_wedding_id and slot_id = p_slot_id and id = p_quote_id
  for update;
  if not found then
    raise exception 'NOT_FOUND: quotation';
  end if;

  if quote_row.status <> 'received' or quote_row.total_paise is null or quote_row.total_paise <= 0 then
    raise exception 'NOT_READY: quotation must be received with a positive total';
  end if;

  update public.quotations
  set status = 'closed'
  where wedding_id = p_wedding_id and slot_id = p_slot_id and id <> p_quote_id;

  update public.quotations
  set status = 'selected'
  where id = p_quote_id;

  insert into public.awards (wedding_id, slot_id, quote_id, agreed_paise, payment_due_on)
  values (p_wedding_id, p_slot_id, p_quote_id, quote_row.total_paise, w.end_date + 7)
  returning * into result;

  return result;
end $$;

create or replace function public.check_in_vendor(p_wedding_id uuid, p_award_id uuid)
returns public.checkins
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weddings;
  award_row public.awards;
  existing_checkin public.checkins;
  result public.checkins;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN';
  end if;

  select * into w from public.weddings where id = p_wedding_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if w.status not in ('confirmed', 'completed') then
    raise exception 'NOT_READY: wedding must be confirmed before vendor check-in';
  end if;

  select * into award_row
  from public.awards
  where wedding_id = p_wedding_id and id = p_award_id;
  if not found then
    raise exception 'NOT_FOUND: award';
  end if;

  select * into existing_checkin
  from public.checkins
  where wedding_id = p_wedding_id and award_id = p_award_id;
  if found then
    return existing_checkin;
  end if;

  insert into public.checkins (wedding_id, award_id, arrived_at, recorded_by)
  values (p_wedding_id, p_award_id, now(), auth.uid())
  returning * into result;

  return result;
end $$;

revoke all on function public.create_slot(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.save_quotation(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.select_quotation(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.check_in_vendor(uuid, uuid) from public, anon, authenticated;

grant execute on function public.create_slot(uuid, jsonb) to authenticated;
grant execute on function public.save_quotation(uuid, uuid, jsonb) to authenticated;
grant execute on function public.select_quotation(uuid, uuid, uuid) to authenticated;
grant execute on function public.check_in_vendor(uuid, uuid) to authenticated;
