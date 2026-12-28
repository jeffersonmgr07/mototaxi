-- Closed test environment. No public enrollment for dispatch or payments.
create schema moto;
revoke all on schema moto from public,anon,authenticated;
create function moto.profile_created() returns trigger language plpgsql security definer
set search_path='' as $$
begin
 insert into public.profiles(user_id,display_name)
 values(new.id,coalesce(nullif(left(trim(new.raw_user_meta_data->>'display_name'),100),''),'Pasajero'));
 return new;
end $$;
create trigger moto_signup after insert on auth.users for each row execute function moto.profile_created();
insert into public.profiles(user_id,display_name) select id,'Pasajero' from auth.users on conflict do nothing;

create table moto.testers(id uuid primary key references public.profiles(user_id));
create table moto.drivers(
 id uuid primary key references moto.testers, plate text not null check(plate ~ '^[A-Z0-9-]{5,10}$'),
 state text not null default 'submitted' check(state in ('submitted','approved','suspended','rejected')),
 identity_ref uuid unique, valid_until date, reviewed_at timestamptz,
 check(state <> 'approved' or (identity_ref is not null and valid_until is not null and reviewed_at is not null))
);
create unique index active_plate on moto.drivers(plate) where state='approved';
create table moto.rides(
 id uuid primary key default gen_random_uuid(), passenger uuid not null references moto.testers,
 driver uuid references moto.drivers, pickup text not null, destination text not null,
 fare int not null default 300 check(fare=300), bps int not null default 1000 check(bps=1000),
 fee int generated always as ((fare*bps+5000)/10000) stored,
 pin text not null default lpad(((('x'||substr(replace(gen_random_uuid()::text,'-',''),1,7))::bit(28)::int)%1000000)::text,6,'0'),
 attempts int not null default 0 check(attempts between 0 and 5),
 status text not null default 'requested' check(status in ('requested','accepted','arrived','started','completed','cancelled')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(driver is distinct from passenger),
 check(char_length(trim(pickup)) between 3 and 100 and char_length(trim(destination)) between 3 and 100)
);
create unique index one_passenger on moto.rides(passenger) where status not in ('completed','cancelled');
create unique index one_driver on moto.rides(driver) where status not in ('completed','cancelled');
create table moto.entries(
 id bigint generated always as identity primary key, driver uuid not null references moto.drivers,
 event text not null, ride uuid references moto.rides, identity_ref uuid,
 promo int not null, held int not null, currency text not null default 'PEN' check(currency='PEN'),
 actor uuid default auth.uid(), recorded_at timestamptz not null default now(),
 unique(ride,event),unique(identity_ref),
 check((event='welcome' and identity_ref is not null and ride is null and promo=1000 and held=0)
 or (ride is not null and identity_ref is null and
 ((event='hold' and promo=0 and held>0) or (event='release' and promo=0 and held<0)
 or (event='charge' and promo=held and held<0))))
);
create unique index one_welcome on moto.entries(driver) where event='welcome';
create unique index one_settlement on moto.entries(ride) where event in ('release','charge');
create index entries_driver on moto.entries(driver);
create table moto.audit(
 id bigint generated always as identity primary key, subject uuid not null, actor uuid default auth.uid(),
 event text not null, ts timestamptz not null default now()
);
create function moto.immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'append only'; end $$;
create trigger protect_ledger before update or delete on moto.entries for each row execute function moto.immutable();
create trigger protect_audit before update or delete on moto.audit for each row execute function moto.immutable();

-- Operator only. Reuse the same opaque verification reference for the same identity.
create function moto.verify_driver(who uuid, verified_ref uuid, expires date) returns void
language plpgsql set search_path='' as $$
begin
 if expires is null or expires < (now() at time zone 'America/Lima')::date then raise exception 'expired'; end if;
 update moto.drivers set identity_ref=verified_ref,valid_until=expires,reviewed_at=now(),state='approved'
 where id=who and state='submitted';
 if not found then raise exception 'application unavailable'; end if;
 insert into moto.entries(driver,event,identity_ref,promo,held) values(who,'welcome',verified_ref,1000,0);
 insert into moto.audit(subject,event) values(who,'test_approval');
end $$;

create function moto.pilot(action text, trip uuid, a text, b text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); r moto.rides; d moto.drivers; balance int; reserved int;
begin
 if not exists(select 1 from moto.testers where id=u) then raise exception 'Pruebas cerradas' using errcode='42501'; end if;
 if action in ('request','accept') then
  perform 1 from moto.testers where id=u for update;
  if exists(select 1 from moto.rides where (driver=u or passenger=u) and status not in ('completed','cancelled')) then raise exception 'Ya tienes un viaje activo'; end if;
 end if;
 if action='apply' then
  insert into moto.drivers(id,plate) values(u,upper(trim(a)));
  insert into moto.audit(subject,event) values(u,'submitted');
 elsif action='request' then
  insert into moto.rides(passenger,pickup,destination) values(u,trim(a),trim(b)) returning * into r;
  insert into moto.audit(subject,event) values(r.id,'requested');
 elsif action='view' then
  select * into r from moto.rides where passenger=u or driver=u order by updated_at desc,id limit 1;
 else
  select * into r from moto.rides where id=trip for update;
  if not found then raise exception 'Viaje no disponible'; end if;
  if action='accept' and r.status='requested' and u<>r.passenger then
   select * into d from moto.drivers where id=u and state='approved'
    and valid_until >= (now() at time zone 'America/Lima')::date for update;
   if not found then raise exception 'Conductor no habilitado'; end if;
   if coalesce((select sum(promo-held) from moto.entries where driver=u),0)<r.fee then raise exception 'Saldo insuficiente'; end if;
   r.driver:=u; r.status:='accepted';
   insert into moto.entries(driver,event,ride,promo,held) values(u,'hold',trip,0,r.fee);
  elsif u=r.driver and action='arrive' and r.status='accepted' then r.status:='arrived';
  elsif u=r.driver and action='start' and r.status='arrived' and r.attempts<5 then
   if r.pin is distinct from a then
    update moto.rides set attempts=attempts+1 where id=trip;
    insert into moto.audit(subject,event) values(trip,'invalid_pin');
    return jsonb_build_object('error','PIN incorrecto','remaining',4-r.attempts);
   end if;
   r.status:='started';
  elsif u=r.driver and action='finish' and r.status='started' then
   r.status:='completed';
   insert into moto.entries(driver,event,ride,promo,held) values(u,'charge',trip,-r.fee,-r.fee);
  elsif (u=r.passenger or u=r.driver) and action='cancel' and r.status in ('requested','accepted','arrived') then
   r.status:='cancelled';
   if r.driver is not null then
    insert into moto.entries(driver,event,ride,promo,held) values(r.driver,'release',trip,0,-r.fee);
   end if;
  elsif (action='finish' and u=r.driver and r.status='completed') or
   (action='cancel' and (u=r.driver or u=r.passenger) and r.status='cancelled') then null;
  else raise exception 'Acción no permitida'; end if;
  if not ((action='finish' or action='cancel') and exists(select 1 from moto.rides where id=trip and status=r.status)) then
   update moto.rides set status=r.status,driver=r.driver,updated_at=clock_timestamp() where id=trip;
   insert into moto.audit(subject,event) values(trip,r.status);
  end if;
 end if;
 select sum(promo),sum(held) into balance,reserved from moto.entries where driver=u;
 return jsonb_build_object('ride',r.id,'status',r.status,'pickup',r.pickup,'destination',r.destination,
  'passenger',u=r.passenger,'pin',case when u=r.passenger and r.status in ('accepted','arrived') then r.pin end,
  'fare',r.fare,'fee',r.fee,'promo',coalesce(balance,0),'held',coalesce(reserved,0),
  'available',coalesce(balance-reserved,0),'application',(select state from moto.drivers where id=u));
end $$;
revoke all on all tables in schema moto from public,anon,authenticated;
revoke execute on all functions in schema moto from public,anon,authenticated;
grant usage on schema moto to authenticated;
grant execute on function moto.pilot(text,uuid,text,text) to authenticated;
create function public.mototaxi(action text,trip uuid default null,a text default '',b text default '')
returns jsonb language sql security invoker set search_path='' as $$
 select moto.pilot(action,trip,a,b)
$$;
revoke all on function public.mototaxi from public,anon;
grant execute on function public.mototaxi to authenticated;
