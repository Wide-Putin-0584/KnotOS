begin;
-- Stable fictional household IDs: re-running never updates existing responses.
insert into public.guests(id,wedding_id,name,party_size,side,category,meal_preference,rsvp,attending_count)
select v.id::uuid,w.id,v.name,v.size,v.side,v.category,v.diet,v.rsvp,v.attending
from public.weddings w cross join (values
('00000000-0000-4000-9000-000000000001','Sharma household',4,'bride','family','Vegetarian','accepted',4),
('00000000-0000-4000-9000-000000000002','Mehta household',3,'groom','family','Jain','pending',0),
('00000000-0000-4000-9000-000000000003','College friends',6,'other','friends','Vegetarian options','accepted',5),
('00000000-0000-4000-9000-000000000004','Kapoor household',2,'bride','vip','No nuts','pending',0),
('00000000-0000-4000-9000-000000000005','Sethi household',2,'groom','family','','declined',0),
('00000000-0000-4000-9000-000000000006','Udaipur friends',4,'other','friends','','pending',0)
) as v(id,name,size,side,category,diet,rsvp,attending)
where w.id='00000000-0000-4000-8000-000000000900' and w.couple_name='Aditi & Rohan'
on conflict(id) do nothing;
commit;
