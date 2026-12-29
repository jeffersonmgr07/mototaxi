-- Isolated test fleet. No identity documents or verified phone claims are created.
create table moto.trial_access(
 email text primary key check(email=lower(email)), plate text unique not null check(plate ~ '^MDT[0-9]{3}$'),
 bound uuid unique references moto.contacts, enabled boolean not null default true
);
alter table moto.trial_access enable row level security;
revoke all on moto.trial_access from public,authenticated,anon;
create function moto.enroll(u uuid) returns void language plpgsql security definer set search_path='' as $$
declare mail text; tag text;
begin
 select lower(a.email) into mail from auth.users a join moto.contacts c on c.id=a.id
 where a.id=u and a.email_confirmed_at is not null and c.state='active';
 if mail is null then return; end if;
 insert into moto.testers values(u) on conflict do nothing;
 update moto.trial_access set bound=u where email=mail and enabled and (bound is null or bound=u) returning plate into tag;
 if tag is null then return;end if;
 insert into moto.drivers(id,plate) values(u,tag) on conflict do nothing;
 if not found then return;end if;
 perform moto.verify_driver(u,gen_random_uuid(),current_date+90);
 insert into moto.units(driver,plate,model,seats,approved_areas,blocked_areas,enabled,reviewed_by)
 values(u,tag,'Torito',3,'{}','{}',true,u);
 insert into moto.audit(subject,event) values(u,'synthetic_trial_unit');
end $$;
create function moto.auto_enroll() returns trigger language plpgsql security definer set search_path='' as $$
begin perform moto.enroll(new.id);return new;end $$;
create trigger auto_enroll after insert or update of given_name,surname,phone on moto.contacts for each row execute function moto.auto_enroll();
create function moto.trial(d uuid,tag text) returns boolean language sql stable set search_path='' as $$
 select exists(select from moto.trial_access t join auth.users a on t.bound=a.id and t.email=lower(a.email)
 where t.bound=d and t.plate=tag and t.enabled and a.email_confirmed_at is not null)
$$;
alter table moto.searches add column replacement_of uuid unique references moto.rides;
create function moto.replace_cancelled() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='cancelled' and old.status in ('accepted','arrived') and old.driver=auth.uid() and old.search_id is not null then
  perform 1 from moto.testers where id=old.passenger for update;
  if not exists(select from moto.rides where passenger=old.passenger and status not in ('cancelled','completed')) then
   update moto.searches set state='closed' where owner_id=old.passenger and state='open' and expires<=now();
   insert into moto.searches(owner_id,pickup,destination,origin_area,end_area,people,suggested,offer,expires,replacement_of)
   select owner_id,pickup,destination,origin_area,end_area,old.riders,suggested,offer,now()+make_interval(secs=>search_sec),old.id
   from moto.searches cross join moto.market_settings where id=old.search_id on conflict do nothing;
  end if;
 end if;
 return new;
end $$;
create trigger replace_cancelled after update of status on moto.rides for each row execute function moto.replace_cancelled();
revoke all on function moto.enroll(uuid),moto.auto_enroll(),moto.trial(uuid,text),moto.replace_cancelled() from public,anon,authenticated;
create or replace function moto.places(d uuid,q moto.searches) returns int language plpgsql stable set search_path='' as $$
declare v moto.units;m moto.models;z moto.areas;pt text;
begin
 if exists(select from moto.rides where id=q.replacement_of and driver=d) then return 0;end if;
 select * into v from moto.units where driver=d and enabled;
 if not found or not exists(select from moto.drivers a left join moto.filesets f on a.id=f.id join moto.contacts c on c.id=a.id
 where a.id=d and a.plate=v.plate and a.state='approved' and ((f.plate=v.plate and f.state='approved') or moto.trial(a.id,v.plate))
 and c.state='active' and a.valid_until>=(now() at time zone 'America/Lima')::date)
 or exists(select from moto.rides where d in(passenger,driver) and status not in ('completed','cancelled')) then return 0;end if;
 select * into m from moto.models where model=v.model and enabled;
 if not found then return 0;end if;
 if exists(select from moto.areas where active) then
  foreach pt in array array[q.pickup,q.destination] loop
   z:=moto.at_area(pt);
   if z.code is null or z.kind='cerrada' or z.code=any(v.blocked_areas) or (z.attributes->'bloquear_modelos') ? m.model
   or (z.attributes->'bloquear_tipos') ? m.kind or ((z.kind in ('pendiente','difícil') or z.attributes->>'requiere_permiso'='true') and not z.code=any(v.approved_areas)) then return 0;end if;
  end loop;
 end if;
 return least(v.seats,m.seats);
end $$;
create or replace function moto.fleet_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare z moto.areas; u moto.units; m moto.models; label text; regulated boolean;
begin
 if tg_op='UPDATE' and not (old.status='requested' and new.status='accepted') then return new; end if;
 regulated:=exists(select from moto.areas where active);
 if tg_op='UPDATE' then
  select * into u from moto.units where driver=new.driver for share;
  if found then
   select * into strict m from moto.models where model=u.model for share;
   if not u.enabled or not m.enabled or new.riders>least(u.seats,m.seats) or not exists(
    select from moto.drivers d left join moto.filesets f on f.id=d.id and f.plate=d.plate
    where d.id=u.driver and d.plate=u.plate and (f.state='approved' or moto.trial(d.id,u.plate))
   ) then raise exception 'Vehículo sin capacidad o autorización';end if;
  elsif regulated or new.riders>1 then raise exception 'Falta verificar el vehículo';end if;
 end if;
 if not regulated then return new;end if;
 foreach label in array array[new.pickup,new.destination] loop
  z:=moto.at_area(label);
  if z.code is null or z.kind='cerrada' then raise exception 'Punto fuera de cobertura';end if;
  if tg_op='UPDATE' and (
   z.code=any(u.blocked_areas) or (z.attributes->'bloquear_modelos') ? m.model or
   (z.attributes->'bloquear_tipos') ? m.kind or
   ((z.kind in ('pendiente','difícil') or z.attributes->>'requiere_permiso'='true') and not z.code=any(u.approved_areas))
  ) then raise exception 'Vehículo sin permiso para esta zona';end if;
 end loop;
 return new;
end $$;
