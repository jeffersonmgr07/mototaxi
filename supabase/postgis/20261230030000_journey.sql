update moto.market_settings set search_sec=120,bid_sec=15;
create table moto.messages(
 id bigint generated always as identity primary key,
 ride uuid not null references moto.rides, author uuid not null references moto.contacts,
 body text not null check(length(trim(body)) between 1 and 350), sent timestamptz default now());
create index messages_by_ride on moto.messages(ride,id desc);
create table moto.declines(driver uuid,search_id uuid references moto.searches on delete cascade,bid uuid,price int,primary key(driver,search_id));
alter table moto.messages enable row level security;
alter table moto.declines enable row level security;
revoke all on moto.messages,moto.declines from public,anon,authenticated;

-- Reserve the welcome gift for newly approved drivers. Existing credits remain intact.
create or replace function moto.verify_driver(who uuid, verified_ref uuid, expires date) returns void
language plpgsql set search_path='' as $$
begin
 if expires is null or expires < (now() at time zone 'America/Lima')::date then raise exception 'expired'; end if;
 update moto.drivers set identity_ref=verified_ref,valid_until=expires,reviewed_at=now(),state='approved'
 where id=who and state='submitted';
 if not found then raise exception 'application unavailable'; end if;
 insert into moto.audit(subject,event) values(who,'test_approval');
end $$;

create table moto.driver_session(driver uuid primary key references moto.drivers, sid uuid not null, since timestamptz not null);
alter table moto.driver_session enable row level security;
revoke all on moto.driver_session from public,authenticated,anon;
create function moto.driver_access(register boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s uuid:=(auth.jwt()->>'session_id')::uuid; created timestamptz;
begin
 if register then
  select created_at into strict created from auth.sessions where id=s and user_id=u;
  insert into moto.driver_session values(u,s,created)
  on conflict(driver) do update set sid=excluded.sid,since=excluded.since where excluded.since>moto.driver_session.since;
 end if;
 return not exists(select from moto.driver_session where driver=u and sid is distinct from s);
end $$;
revoke all on function moto.driver_access(boolean) from public,authenticated,anon;
create function moto.journey(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r moto.rides; v jsonb; d moto.drivers; b moto.bids;
begin
 if not moto.confirmed() or u is null then raise insufficient_privilege;end if;
 if op='driver_login' then
  if not exists(select from moto.drivers where id=u and state='approved') then raise insufficient_privilege;end if;
  return jsonb_build_object('allowed',moto.driver_access(true));
 end if;
 if (op in ('bid','requests','feed','claim','welcome','gps','depart','earnings','history','recharge','offline','withdraw')
     or (op in ('chat','send','details','tracking') and exists(select from moto.rides where driver=u and status in ('accepted','arrived','started'))))
    and not moto.driver_access(false) then raise exception 'Sesión reemplazada';end if;
 if op in ('welcome','claim') then
  select * into strict d from moto.drivers where id=u and state='approved' and valid_until>=current_date for update;
  if exists(select from moto.entries where event='welcome' and (driver=u or identity_ref=d.identity_ref)) then return '{"pending":false}';end if;
  if op='welcome' then return '{"pending":true}';end if;
  insert into moto.entries(driver,event,identity_ref,promo,held) values(u,'welcome',d.identity_ref,1000,0);
  return '{"credited":1000}';
 elsif op='decline' then
  perform 1 from moto.searches where id=(data->>'id')::uuid and owner_id=u and state='open' and expires>clock_timestamp() for update;
  if not found then raise insufficient_privilege;end if;
  select * into b from moto.bids where search_id=(data->>'id')::uuid and id=(data->>'bid')::uuid and expires>clock_timestamp() for update;
  if found then
   insert into moto.declines values(b.driver,b.search_id,b.id,b.price)
   on conflict(driver,search_id) do update set bid=excluded.bid,price=excluded.price;
  end if;
 elsif op='tracking' then
  v:=moto.workspace(op,data);
  return coalesce((select jsonb_agg(item||jsonb_build_object('last_message',(select max(m.id) from moto.messages m
   where m.ride=(item->>'ride')::uuid and m.author<>u)) order by seq)
   from jsonb_array_elements(v) with ordinality f(item,seq)),'[]');
 elsif op='requests' then
  v:=moto.workspace(op,data);
  return coalesce((select jsonb_agg(item||jsonb_build_object('declined',x.bid,'rejected_price',x.price) order by seq)
   from jsonb_array_elements(v) with ordinality f(item,seq) left join moto.declines x on x.driver=u and x.search_id=(item->>'id')::uuid),'[]');
 elsif op='bid' then
  v:=moto.workspace(op,data);
  delete from moto.declines where driver=u and search_id=(data->>'id')::uuid;
  return v;
 elsif op in ('details','chat','send','depart') then
  select * into r from moto.rides where id=(data->>'ride')::uuid and u in(driver,passenger) and status in('accepted','arrived','started') for update;
  if not found then raise insufficient_privilege;end if;
  if op='depart' then
   if r.driver<>u or r.status<>'arrived' then raise insufficient_privilege;end if;
   perform moto.pilot('start',r.id,r.pin,'');
   return '{}';
  elsif op='details' then
   return moto.service('contact',data)||jsonb_build_object(
    'color',(select vehicle->>'color' from moto.filesets where id=r.driver and state='approved'),
    'avatar',(select avatar from moto.preferences where id=case when u=r.driver then r.passenger else r.driver end));
  end if;
  if op='send' then
   if (select count(*) from moto.messages where ride=r.id and author=u and sent>now()-interval '1 minute')>=25 then raise exception 'Espera un momento';end if;
   insert into moto.messages(ride,author,body) values(r.id,u,trim(data->>'body'));
  end if;
  return coalesce((select jsonb_agg(t order by t.id) from
   (select id,body,author=u as mine,sent from moto.messages where ride=r.id order by id desc limit 60)t),'[]');
 end if;
 return moto.workspace(op,data);
end $$;
revoke all on function moto.journey(text,jsonb) from public,anon;
grant execute on function moto.journey(text,jsonb) to authenticated;
create or replace function public.moto_market(op text,data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select moto.journey(op,data)$$;

-- Keep the rest of the dispatch rules as deployed. Only expand opt-in searches.
do $$
declare src text:=pg_get_functiondef('moto.market(text,jsonb)'::regprocedure);
begin
 if strpos(src,'s.pickup)<=5)')=0 then raise exception 'Unknown dispatch version';end if;
 execute replace(src,'s.pickup)<=5)','s.pickup)<=case when data->>''expand''=''true'' and now()-s.created_at>=interval ''45 seconds'' then 10 else 5 end)');
end $$;
