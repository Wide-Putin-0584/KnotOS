-- Forward-only guest workflow. Existing rows and RPCs are preserved.
alter table public.guests add column category text not null default 'other' check(category in ('family','friends','vip','other'));
create index guests_wedding_name_idx on public.guests(wedding_id,name);
revoke insert,update,delete on public.guests from authenticated;
create function public.save_guest(p_wedding_id uuid,p_guest_id uuid,p_input jsonb) returns public.guests
language plpgsql security definer set search_path='' as $$
declare g public.guests;
begin
 if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
 perform 1 from public.weddings where id=p_wedding_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if p_guest_id is null then
 insert into public.guests(wedding_id,name,party_size) values(p_wedding_id,trim(p_input->>'name'),coalesce((p_input->>'party_size')::int,1)) returning * into g;
 else
 select * into g from public.guests where wedding_id=p_wedding_id and id=p_guest_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 end if;
 update public.guests set name=coalesce(trim(p_input->>'name'),g.name), phone=coalesce(p_input->>'phone',g.phone),email=coalesce(p_input->>'email',g.email),party_size=coalesce((p_input->>'party_size')::int,g.party_size),side=coalesce(p_input->>'side',g.side),category=coalesce(p_input->>'category',g.category),meal_preference=coalesce(p_input->>'meal_preference',g.meal_preference),notes=coalesce(p_input->>'notes',g.notes) where id=g.id returning * into g;
 if length(trim(g.name))=0 then raise exception 'VALIDATION: name required'; end if;
 return g;
end $$;
create function public.create_guest(p_wedding_id uuid,p_input jsonb) returns public.guests language sql security invoker set search_path='' as $$ select public.save_guest(p_wedding_id,null,p_input) $$;
create function public.delete_guest(p_wedding_id uuid,p_guest_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
 perform 1 from public.weddings where id=p_wedding_id for update;
 delete from public.guests where wedding_id=p_wedding_id and id=p_guest_id;
 if not found then raise exception 'NOT_FOUND'; end if;
end $$;
create function public.issue_rsvp_link(p_wedding_id uuid,p_guest_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare token text;
begin
 if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
 perform 1 from public.weddings where id=p_wedding_id for update;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 update public.guests set token_hash=encode(extensions.digest(token,'sha256'),'hex') where wedding_id=p_wedding_id and id=p_guest_id;
 if not found then raise exception 'NOT_FOUND'; end if;
 return jsonb_build_object('token',token);
end $$;
create function public.get_public_guest(p_token text) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 select jsonb_build_object('name',g.name,'party_size',g.party_size,'rsvp',g.rsvp,'attending_count',g.attending_count,'couple_name',w.couple_name,'start_date',w.start_date,'venue',w.venue) into result from public.guests g join public.weddings w on w.id=g.wedding_id where g.token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and w.status<>'completed' and (w.end_date+1)::timestamp at time zone 'Asia/Kolkata'>now();
 if result is null then raise exception 'INVALID_OR_EXPIRED_LINK'; end if;
 return result;
end $$;
create function public.set_rsvp(p_wedding_id uuid,p_guest_id uuid,p_input jsonb) returns public.guests language plpgsql security definer set search_path='' as $$
declare g public.guests;
begin
 if not public.is_staff() then raise exception 'FORBIDDEN'; end if;
 perform 1 from public.weddings where id=p_wedding_id for update;
 if coalesce(p_input->>'rsvp','') not in ('accepted','declined') then raise exception 'VALIDATION: response'; end if;
 update public.guests set rsvp=p_input->>'rsvp',attending_count=(p_input->>'attending_count')::int,meal_preference=coalesce(p_input->>'meal_preference',meal_preference) where wedding_id=p_wedding_id and id=p_guest_id returning * into g;
 if not found then raise exception 'NOT_FOUND'; end if;
 return g;
end $$;
create function public.submit_rsvp(p_token text,p_input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.guests; wid uuid;
begin
 select wedding_id into wid from public.guests where token_hash=encode(extensions.digest(p_token,'sha256'),'hex');
 perform 1 from public.weddings where id=wid for update;
 perform public.get_public_guest(p_token);
 if coalesce(p_input->>'rsvp','') not in ('accepted','declined') then raise exception 'VALIDATION: response'; end if;
 update public.guests set rsvp=p_input->>'rsvp',attending_count=(p_input->>'attending_count')::int,meal_preference=coalesce(p_input->>'meal_preference',meal_preference) where wedding_id=wid and token_hash=encode(extensions.digest(p_token,'sha256'),'hex') returning * into g;
 if not found then raise exception 'INVALID_OR_EXPIRED_LINK'; end if;
 return jsonb_build_object('rsvp',g.rsvp,'attending_count',g.attending_count);
end $$;
revoke all on function public.save_guest(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_guest(uuid,uuid,jsonb) to authenticated;
revoke all on function public.create_guest(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.create_guest(uuid,jsonb) to authenticated;
revoke all on function public.delete_guest(uuid,uuid) from public,anon,authenticated;
grant execute on function public.delete_guest(uuid,uuid) to authenticated;
revoke all on function public.issue_rsvp_link(uuid,uuid) from public,anon,authenticated;
grant execute on function public.issue_rsvp_link(uuid,uuid) to authenticated;
revoke all on function public.set_rsvp(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.set_rsvp(uuid,uuid,jsonb) to authenticated;
revoke all on function public.get_public_guest(text) from public,anon,authenticated;
grant execute on function public.get_public_guest(text) to authenticated,anon;
revoke all on function public.submit_rsvp(text,jsonb) from public,anon,authenticated;
grant execute on function public.submit_rsvp(text,jsonb) to authenticated,anon;
revoke update(name,phone,email,side,meal_preference,notes) on public.guests from authenticated;
