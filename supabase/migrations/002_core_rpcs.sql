-- KnotOS M1 core CRM, agreement, confirmation, and completion RPCs.
-- Functions are intentionally SECURITY DEFINER with an empty search_path.
create or replace function public.create_enquiry(p_input jsonb)
returns public.weddings language plpgsql security definer set search_path = '' as $$
declare result public.weddings; actor uuid;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  actor := auth.uid();
  if nullif(trim(p_input->>'couple_name'),'') is null or nullif(trim(p_input->>'contact_name'),'') is null
     or nullif(trim(p_input->>'phone'),'') is null or nullif(trim(p_input->>'city'),'') is null
     or nullif(trim(p_input->>'theme'),'') is null then raise exception 'VALIDATION: required fields'; end if;
  if not exists(select 1 from public.staff_profiles s where s.id=(p_input->>'planner_id')::uuid) then
    raise exception 'VALIDATION: planner_id'; end if;
  insert into public.weddings(id,couple_name,contact_name,phone,email,source,package,status,city,venue,theme,
    guest_count,budget_paise,start_date,end_date,consultation_at,notes,planner_id)
  values (coalesce(nullif(p_input->>'id','')::uuid,gen_random_uuid()),trim(p_input->>'couple_name'),
    trim(p_input->>'contact_name'),trim(p_input->>'phone'),nullif(trim(p_input->>'email'),''),p_input->>'source',
    p_input->>'package','enquiry',trim(p_input->>'city'),nullif(trim(p_input->>'venue'),''),trim(p_input->>'theme'),
    (p_input->>'guest_count')::int,(p_input->>'budget_paise')::bigint,(p_input->>'start_date')::date,
    (p_input->>'end_date')::date,nullif(p_input->>'consultation_at','')::timestamptz,
    coalesce(p_input->>'notes',''),(p_input->>'planner_id')::uuid)
  returning * into result;
  return result;
end $$;

create or replace function public.update_enquiry(p_wedding_id uuid,p_input jsonb)
returns public.weddings language plpgsql security definer set search_path = '' as $$
declare w public.weddings; agreement public.agreements; new_status text;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  select * into w from public.weddings where id=p_wedding_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into agreement from public.agreements where wedding_id=p_wedding_id;
  new_status := coalesce(p_input->>'status',w.status);
  if w.status in ('confirmed','completed') then
    if new_status <> w.status then raise exception 'CONFLICT: confirmed status is immutable'; end if;
    update public.weddings set notes=coalesce(p_input->>'notes',notes) where id=p_wedding_id returning * into w;
    return w;
  end if;
  if agreement.id is not null and (p_input ? 'couple_name' or p_input ? 'contact_name' or p_input ? 'phone'
      or p_input ? 'email' or p_input ? 'source' or p_input ? 'package' or p_input ? 'city'
      or p_input ? 'venue' or p_input ? 'theme' or p_input ? 'guest_count' or p_input ? 'budget_paise'
      or p_input ? 'start_date' or p_input ? 'end_date' or p_input ? 'planner_id') then
    raise exception 'CONFLICT: agreement issued; wedding terms are frozen';
  end if;
  if agreement.signed_at is not null then raise exception 'CONFLICT: agreement signed'; end if;
  if new_status not in ('enquiry','consultation','proposal') then raise exception 'VALIDATION: status'; end if;
  update public.weddings set
    couple_name=coalesce(p_input->>'couple_name',couple_name),contact_name=coalesce(p_input->>'contact_name',contact_name),
    phone=coalesce(p_input->>'phone',phone),email=case when p_input ? 'email' then nullif(p_input->>'email','') else email end,
    source=coalesce(p_input->>'source',source),package=coalesce(p_input->>'package',package),status=new_status,
    city=coalesce(p_input->>'city',city),venue=case when p_input ? 'venue' then nullif(p_input->>'venue','') else venue end,
    theme=coalesce(p_input->>'theme',theme),guest_count=coalesce((p_input->>'guest_count')::int,guest_count),
    budget_paise=coalesce((p_input->>'budget_paise')::bigint,budget_paise),
    start_date=coalesce((p_input->>'start_date')::date,start_date),end_date=coalesce((p_input->>'end_date')::date,end_date),
    consultation_at=case when p_input ? 'consultation_at' then nullif(p_input->>'consultation_at','')::timestamptz else consultation_at end,
    notes=coalesce(p_input->>'notes',notes),planner_id=coalesce((p_input->>'planner_id')::uuid,planner_id)
  where id=p_wedding_id returning * into w;
  return w;
end $$;

create or replace function public.issue_agreement(p_wedding_id uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w public.weddings; a public.agreements; raw_token text; token_digest text; contract bigint; supplied_terms text;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  select * into w from public.weddings where id=p_wedding_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if w.status not in ('consultation','proposal') then raise exception 'NOT_READY'; end if;
  contract := (p_input->>'contract_paise')::bigint; supplied_terms := trim(p_input->>'terms');
  if contract < 100 or contract > w.budget_paise or nullif(supplied_terms,'') is null then raise exception 'VALIDATION'; end if;
  select * into a from public.agreements where wedding_id=p_wedding_id for update;
  if a.id is not null and a.signed_at is not null then raise exception 'CONFLICT: agreement signed'; end if;
  raw_token := encode(extensions.gen_random_bytes(32),'hex');
  token_digest := encode(extensions.digest(raw_token,'sha256'),'hex');
  if a.id is null then
    insert into public.agreements(wedding_id,terms,contract_paise,token_hash,expires_at)
    values(p_wedding_id,supplied_terms || E'\n\nContract amount (paise): ' || contract::text,contract,token_digest,now()+interval '7 days')
    returning * into a;
  else
    if a.contract_paise<>contract or a.terms<>supplied_terms || E'\n\nContract amount (paise): ' || contract::text then
      raise exception 'CONFLICT: issued agreement terms differ';
    end if;
    update public.agreements set token_hash=token_digest,expires_at=now()+interval '7 days',issued_at=now()
    where id=a.id returning * into a;
  end if;
  return jsonb_build_object('agreement_id',a.id,'token',raw_token);
end $$;

create or replace function public.get_public_agreement(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if p_token is null or length(p_token)<>64 then raise exception 'NOT_FOUND'; end if;
  select jsonb_build_object('couple_name',w.couple_name,'terms',a.terms,'contract_paise',a.contract_paise,
    'start_date',w.start_date,'end_date',w.end_date,'signed_at',a.signed_at)
  into result from public.agreements a join public.weddings w on w.id=a.wedding_id
  where a.token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and a.expires_at>now();
  if result is null then raise exception 'NOT_FOUND'; end if;
  return result;
end $$;

create or replace function public.sign_agreement(p_token text,p_signer_name text,p_consent boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.agreements; w public.weddings; signed_time timestamptz; clean_name text;
begin
  if p_token is null or length(p_token)<>64 then raise exception 'NOT_FOUND'; end if;
  clean_name:=nullif(trim(p_signer_name),'');
  if p_consent is distinct from true or clean_name is null then raise exception 'VALIDATION'; end if;
  select * into a from public.agreements where token_hash=encode(extensions.digest(p_token,'sha256'),'hex');
  if not found or a.expires_at<=now() then raise exception 'NOT_FOUND'; end if;
  select * into w from public.weddings where id=a.wedding_id for update;
  select * into a from public.agreements where id=a.id for update;
  if a.expires_at<=now() then raise exception 'NOT_FOUND'; end if;
  if a.signed_at is not null then
    if a.signer_name=clean_name then return jsonb_build_object('signed_at',a.signed_at); end if;
    raise exception 'CONFLICT';
  end if;
  signed_time:=now();
  update public.agreements set signer_name=clean_name,signed_at=signed_time,
    signed_copy=terms || E'\n\nAccepted electronically by: ' || clean_name || E'\nAccepted at: ' || signed_time::text
  where id=a.id;
  return jsonb_build_object('signed_at',signed_time);
end $$;

create or replace function public.confirm_wedding(p_wedding_id uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w public.weddings; a public.agreements; booking_amount bigint; advance_amount bigint; final_amount bigint;
  today_ist date; ref text; ref_norm text; idem uuid; paid timestamptz; amount bigint; v_booking_milestone_id uuid; payment_id uuid;
  old_payment public.payments; task_total int; milestone_total int; offset_days int; k text; title_text text; category_text text; due date;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  ref:=nullif(trim(p_input->>'reference'),''); idem:=nullif(p_input->>'idempotency_key','')::uuid;
  paid:=(p_input->>'paid_at')::timestamptz; amount:=(p_input->>'amount_paise')::bigint;
  if ref is null or idem is null or paid is null or amount is null or amount<=0 or amount>1000000000000 then raise exception 'VALIDATION'; end if;
  if paid>now()+interval '5 minutes' then raise exception 'VALIDATION: paid_at in future'; end if;
  ref_norm:=lower(regexp_replace(ref,'[[:space:]]+','','g'));
  select * into w from public.weddings where id=p_wedding_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into a from public.agreements where wedding_id=p_wedding_id;
  if w.status in ('confirmed','completed') then
    select m.id into v_booking_milestone_id from public.milestones m where m.wedding_id=p_wedding_id and m.kind='booking';
    select * into old_payment from public.payments p where p.wedding_id=p_wedding_id and p.milestone_id=v_booking_milestone_id;
    select count(*) into task_total from public.tasks where wedding_id=p_wedding_id;
    select count(*) into milestone_total from public.milestones where wedding_id=p_wedding_id;
    if v_booking_milestone_id is null or old_payment.id is null or task_total<>30 or milestone_total<>3 then raise exception 'INVARIANT: incomplete confirmation'; end if;
    if old_payment.reference_norm=ref_norm and old_payment.amount_paise=amount and old_payment.paid_at=paid and old_payment.idempotency_key=idem then
      return jsonb_build_object('wedding_id',p_wedding_id,'task_count',task_total,'milestone_count',milestone_total,'booking_payment_id',old_payment.id,'already_confirmed',true);
    end if;
    raise exception 'CONFLICT: wedding already confirmed';
  end if;
  if w.status<>'proposal' or a.signed_at is null then raise exception 'NOT_READY'; end if;
  if a.contract_paise>w.budget_paise then raise exception 'VALIDATION: contract exceeds budget'; end if;
  if a.contract_paise<100 then raise exception 'VALIDATION: contract'; end if;
  booking_amount:=(a.contract_paise*30)/100; advance_amount:=(a.contract_paise*50)/100;
  final_amount:=a.contract_paise-booking_amount-advance_amount;
  if amount<>booking_amount then raise exception 'VALIDATION: booking amount'; end if;
  if exists(select 1 from public.payments where reference_norm=ref_norm or idempotency_key=idem) then raise exception 'DUPLICATE_REFERENCE'; end if;
  if exists(select 1 from public.tasks where wedding_id=p_wedding_id) or exists(select 1 from public.milestones where wedding_id=p_wedding_id) then raise exception 'INVARIANT: pre-existing confirmation rows'; end if;
  today_ist:=(now() at time zone 'Asia/Kolkata')::date;
  for k,title_text,category_text,offset_days in
    select * from (values
      ('T01','Confirm planning brief','planning',-90),('T02','Finalize budget and scope','planning',-85),('T03','Assign planning team','planning',-80),
      ('T04','Shortlist venues','venue',-75),('T05','Conduct venue site visit','venue',-70),('T06','Confirm venue booking','venue',-65),
      ('T07','Prepare theme moodboard','design',-60),('T08','Approve decor concept','design',-55),('T09','Finalize floor plan','design',-45),
      ('T10','Compare catering quotes','vendors',-50),('T11','Book catering vendor','vendors',-45),('T12','Confirm decorators and florist','vendors',-45),
      ('T13','Confirm photographer and video','vendors',-40),('T14','Book DJ and entertainment','vendors',-40),('T15','Confirm makeup and styling','vendors',-35),
      ('T16','Confirm transport and logistics','vendors',-30),('T17','Confirm room allocation','guests',-30),('T18','Send invitations','guests',-45),
      ('T19','Track RSVP and dietary needs','guests',-15),('T20','Finalize guest count','guests',-7),('T21','Confirm tasting and menu','vendors',-14),
      ('T22','Confirm power and backup','venue',-7),('T23','Prepare detailed run sheet','event',-5),('T24','Brief vendors and team','event',-2),
      ('T25','Conduct rehearsal','event',-1),('T26','Coordinate Mehendi','event',0),('T27','Coordinate Sangeet','event',1),
      ('T28','Coordinate vows and reception','event',2),('T29','Coordinate teardown and handover','closure',1000001),('T30','Reconcile invoices and close','closure',1000007)
    ) as templates(template_key,title,category,offset_days)
  loop
    if offset_days=1000001 then due:=w.end_date+1;
    elsif offset_days=1000007 then due:=w.end_date+7;
    elsif offset_days<0 then due:=w.start_date+offset_days;
    else due:=least(w.start_date+offset_days,w.end_date); end if;
    insert into public.tasks(wedding_id,template_key,title,category,owner_id,due_on)
    values(p_wedding_id,k,title_text,category_text,w.planner_id,due);
  end loop;
  insert into public.milestones(wedding_id,kind,amount_paise,due_on) values
    (p_wedding_id,'booking',booking_amount,today_ist),
    (p_wedding_id,'advance',advance_amount,w.start_date-30),
    (p_wedding_id,'final',final_amount,w.end_date+1);
  select id into v_booking_milestone_id from public.milestones where wedding_id=p_wedding_id and kind='booking';
  insert into public.payments(wedding_id,kind,milestone_id,amount_paise,reference,idempotency_key,paid_at,recorded_by)
  values(p_wedding_id,'client_milestone',v_booking_milestone_id,amount,ref,idem,paid,auth.uid()) returning id into payment_id;
  update public.weddings set status='confirmed',confirmed_at=now() where id=p_wedding_id;
  return jsonb_build_object('wedding_id',p_wedding_id,'task_count',30,'milestone_count',3,'booking_payment_id',payment_id,'already_confirmed',false);
end $$;

create or replace function public.complete_wedding(p_wedding_id uuid)
returns public.weddings language plpgsql security definer set search_path = '' as $$
declare w public.weddings; today_ist date;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
  select * into w from public.weddings where id=p_wedding_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if w.status='completed' then return w; end if;
  today_ist:=(now() at time zone 'Asia/Kolkata')::date;
  if w.status<>'confirmed' or w.end_date>today_ist then raise exception 'NOT_READY'; end if;
  update public.weddings set status='completed' where id=p_wedding_id returning * into w;
  return w;
end $$;

-- Function execution is opt-in: all entry points staff-only except narrowly scoped public token reads/signature.
revoke all on function public.create_enquiry(jsonb) from public,anon,authenticated;
revoke all on function public.update_enquiry(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.issue_agreement(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.get_public_agreement(text) from public,anon,authenticated;
revoke all on function public.sign_agreement(text,text,boolean) from public,anon,authenticated;
revoke all on function public.confirm_wedding(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.complete_wedding(uuid) from public,anon,authenticated;
grant execute on function public.create_enquiry(jsonb) to authenticated;
grant execute on function public.update_enquiry(uuid,jsonb) to authenticated;
grant execute on function public.issue_agreement(uuid,jsonb) to authenticated;
grant execute on function public.get_public_agreement(text) to anon,authenticated;
grant execute on function public.sign_agreement(text,text,boolean) to anon,authenticated;
grant execute on function public.confirm_wedding(uuid,jsonb) to authenticated;
grant execute on function public.complete_wedding(uuid) to authenticated;
