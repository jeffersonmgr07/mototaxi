create table moto.searches(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null references moto.testers,
 pickup text not null check(length(pickup) between 3 and 100),destination text not null check(length(destination) between 3 and 100),
 origin_area text,end_area text,people int not null check(people between 1 and 99),
 suggested int not null, offer int not null check(offer>=300 and offer%50=0),
 state text not null default 'open' check(state in ('open','closed','assigned')),
 created_at timestamptz default now(),expires timestamptz not null
);
create unique index one_search on moto.searches(owner_id) where state='open';
create table moto.bids(
 id uuid primary key default gen_random_uuid(),search_id uuid not null references moto.searches,
 driver uuid not null references moto.drivers,price int not null check(price>=300 and price%50=0),
 capacity int not null check(capacity between 1 and 3),expires timestamptz not null,
 unique(search_id,driver)
);
alter table moto.rides add column search_id uuid references moto.searches;
create index ride_search on moto.rides(search_id);
alter table moto.rides drop constraint rides_fare_check,add constraint rides_fare_check check(fare between 300 and 100000 and fare%50=0);
-- Legacy bookings still lock the passenger's tester row. Group rows are created in one locked transaction.
create unique index solo_passenger on moto.rides(passenger) where search_id is null and status not in ('completed','cancelled');
drop index moto.one_passenger;
create table moto.live_point(ride uuid primary key references moto.rides,lat double precision not null check(lat between -90 and 90),
 lon double precision not null check(lon between -180 and 180),accuracy int not null check(accuracy between 0 and 150),seen timestamptz not null);
create table moto.market_settings(singleton boolean primary key check(singleton),down_pct int not null check(down_pct between 0 and 20),
 up_pct int not null check(up_pct between 0 and 50),search_sec int not null check(search_sec between 30 and 600),bid_sec int not null check(bid_sec between 15 and 120));
insert into moto.market_settings values(true,20,50,60,30);
alter table moto.market_settings enable row level security;
alter table moto.live_point enable row level security;
alter table moto.searches enable row level security;
alter table moto.bids enable row level security;
revoke all on moto.searches,moto.bids,moto.live_point,moto.market_settings from public,anon,authenticated;
create function moto.end_tracking() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status in ('completed','cancelled') then delete from moto.live_point where ride=new.id;end if;
 return new;
end $$;
create trigger remove_fix after update of status on moto.rides for each row execute function moto.end_tracking();

create function moto.places(d uuid,q moto.searches) returns int language plpgsql stable set search_path='' as $$
declare v moto.units;m moto.models;z moto.areas;pt text;
begin
 select * into v from moto.units where driver=d and enabled;
 if not found or not exists(select from moto.drivers a join moto.filesets f on a.id=f.id join moto.contacts c on c.id=a.id
 where a.id=d and a.plate=v.plate and f.plate=v.plate and a.state='approved' and f.state='approved'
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
create function moto.market(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();q moto.searches;b moto.bids;r moto.rides;cfg moto.market_settings; a moto.areas;z moto.areas;
 amount int;cap int;needed int;chosen uuid[];cnt int;res jsonb;low int;high int;x text[];y text[];n int;
begin
 if not moto.confirmed() then raise insufficient_privilege;end if;
 select * into strict cfg from moto.market_settings;
 if op in ('stats','settings') then
  if not moto.reviewer() then raise insufficient_privilege;end if;
  if op='settings' then
   update moto.market_settings set down_pct=(data->>'down_pct')::int,up_pct=(data->>'up_pct')::int,
   bid_sec=(data->>'bid_sec')::int,search_sec=(data->>'search_sec')::int returning * into cfg;
   insert into moto.edits(actor,payload) values(u,jsonb_build_object('market',data));
  end if;
  return jsonb_build_object('config',to_jsonb(cfg)-'singleton','rows',coalesce((select jsonb_agg(t) from (
   select s.origin_area,s.end_area,count(distinct s.id) searches,count(distinct s.id) filter(where s.state='assigned') assigned,
   count(r1.id) filter(where r1.status='completed') finished,round(avg(r1.fare) filter(where r1.status='completed')) paid,
   round(avg(r1.fare-s.suggested) filter(where r1.status='completed')) difference
   from moto.searches s left join moto.rides r1 on r1.search_id=s.id where s.created_at>now()-interval '30 days'
   group by s.origin_area,s.end_area order by 3 desc limit 100)t),'[]'));
 end if;
 if not exists(select from moto.testers where id=u) then raise insufficient_privilege;end if;
 if op in ('gps','stop') then
  select * into r from moto.rides where id=(data->>'ride')::uuid and driver=u and status in ('accepted','arrived','started') for update;
  if not found then raise insufficient_privilege;end if;
  if op='stop' then delete from moto.live_point where ride=r.id;
  else
   insert into moto.live_point values(r.id,(data->>'lat')::float8,(data->>'lon')::float8,(data->>'accuracy')::int,clock_timestamp())
   on conflict(ride) do update set lat=excluded.lat,lon=excluded.lon,accuracy=excluded.accuracy,seen=excluded.seen
   where moto.live_point.seen<clock_timestamp()-interval '3 seconds';
  end if;
  return '{}';
 elsif op='tracking' then
  return coalesce((select jsonb_agg(jsonb_build_object('ride',t.id,'status',t.status,'fare',t.fare,'riders',t.riders,'plate',d.plate,
   'pickup',t.pickup,'destination',t.destination,'me',t.driver=u,'pin',case when t.passenger=u and t.status<>'started' then t.pin end,
   'fix',case when p.seen>now()-interval '45 seconds' then to_jsonb(p)-'ride' end))
   from moto.rides t join moto.drivers d on t.driver=d.id left join moto.live_point p on p.ride=t.id
   where u in(t.passenger,t.driver) and t.status in ('accepted','arrived','started')),'[]');
 elsif op='feed' then
  return coalesce((select jsonb_agg(t) from (
   select s.id,s.origin_area,s.end_area,
   round((regexp_match(s.pickup,'[(](-?[0-9.]+), (-?[0-9.]+)[)]$'))[1]::numeric,2) as lat,
   round((regexp_match(s.pickup,'[(](-?[0-9.]+), (-?[0-9.]+)[)]$'))[2]::numeric,2) as lon,
   round((regexp_match(s.destination,'[(](-?[0-9.]+), (-?[0-9.]+)[)]$'))[1]::numeric,2) as endlat,
   round((regexp_match(s.destination,'[(](-?[0-9.]+), (-?[0-9.]+)[)]$'))[2]::numeric,2) as endlon,
   s.people,s.offer,s.suggested,s.expires,
   floor(s.suggested*(100+cfg.up_pct)/5000.0)*50 maximum,
   case when bb.expires>now() then bb.price end mine,bb.expires bid_end
   from moto.searches s left join moto.bids bb on bb.search_id=s.id and bb.driver=u
   where s.owner_id<>u and s.state='open' and s.expires>now() and moto.places(u,s)>0 order by s.created_at desc limit 30)t),'[]');
 elsif op='mine' then
  select * into q from moto.searches where owner_id=u and state='open';
  if not found then return '{}';end if;
  return to_jsonb(q)||jsonb_build_object('bids',coalesce((select jsonb_agg(jsonb_build_object(
   'id',bb.id,'price',bb.price,'capacity',bb.capacity,'expires',bb.expires,'model',v.model,'name',c.given_name) order by bb.price)
   from moto.bids bb join moto.units v on bb.driver=v.driver join moto.contacts c on c.id=v.driver
   where bb.search_id=q.id and bb.expires>now() and moto.places(bb.driver,q)>=bb.capacity),'[]'));
 elsif op in ('preview','publish') then
  q.pickup:=data->>'pickup';q.destination:=data->>'destination';q.people:=(data->>'riders')::int;
  x:=regexp_match(q.pickup,'[(](-?[0-9]{1,3}[.][0-9]{5}), (-?[0-9]{1,3}[.][0-9]{5})[)]$');
  y:=regexp_match(q.destination,'[(](-?[0-9]{1,3}[.][0-9]{5}), (-?[0-9]{1,3}[.][0-9]{5})[)]$');
  if x is null or y is null or x=y or x[1]::numeric not between -12.65 and -11.6 or y[1]::numeric not between -12.65 and -11.6 or x[2]::numeric not between -77.35 and -76.45 or y[2]::numeric not between -77.35 and -76.45 or q.people not between 1 and 99 then raise exception 'Revisa los puntos';end if;
  a:=moto.at_area(q.pickup);z:=moto.at_area(q.destination);
  q.origin_area:=a.code;q.end_area:=z.code;
  if exists(select from moto.areas where active) then
   res:=moto.territory('quote',jsonb_build_object('x',x[2],'y',x[1],'lon',y[2],'lat',y[1]));
   if res->>'state'<>'estimate' then raise exception 'Ruta sin calibrar';end if;
   q.suggested:=(res->>'price')::int;
  else q.suggested:=300;end if;
  low:=greatest(300,ceil(q.suggested*(100-cfg.down_pct)/5000.0)*50);
  high:=floor(q.suggested*(100+cfg.up_pct)/5000.0)*50;
  if op='preview' then return jsonb_build_object('low',low,'high',high,'price',q.suggested);end if;
  perform 1 from moto.testers where id=u for update;
  amount:=(data->>'price')::int;
  if amount not between low and high or amount%50<>0 then raise exception 'Oferta fuera de rango';end if;
  if not exists(select from moto.contacts where id=u) or exists(select from moto.rides where u in(driver,passenger) and status not in ('completed','cancelled')) then raise insufficient_privilege;end if;
  update moto.searches set state='closed' where owner_id=u and state='open' and expires<=now();
  insert into moto.searches(owner_id,pickup,destination,origin_area,end_area,people,suggested,offer,expires)
  values(u,q.pickup,q.destination,a.code,z.code,q.people,q.suggested,amount,clock_timestamp()+make_interval(secs=>cfg.search_sec)) returning id into q.id;
  return jsonb_build_object('id',q.id);
 end if;
 select * into q from moto.searches where id=(data->>'id')::uuid and state='open' for update;
 if not found then raise exception 'Búsqueda cerrada';end if;
 if op='close' and q.owner_id=u then update moto.searches set state='closed' where id=q.id;return '{}';end if;
 if op='renew' and q.owner_id=u and q.expires<=clock_timestamp() then
  update moto.searches set expires=clock_timestamp()+make_interval(secs=>cfg.search_sec) where id=q.id;return '{}';end if;
 if q.expires<=clock_timestamp() then raise exception 'Búsqueda vencida';end if;
 if op='withdraw' then delete from moto.bids where driver=u and search_id=q.id;return '{}';end if;
 if op='bid' and q.owner_id<>u then
  cap:=moto.places(u,q);amount:=(data->>'price')::int;
  if cap<1 or amount<q.offer or amount>floor(q.suggested*(100+cfg.up_pct)/5000.0)*50 or amount%50<>0 then raise exception 'Oferta fuera de rango';end if;
  insert into moto.bids(search_id,driver,capacity,price,expires) values(q.id,u,cap,amount,least(q.expires,clock_timestamp()+make_interval(secs=>cfg.bid_sec)))
  on conflict(search_id,driver) do update set id=gen_random_uuid(),price=excluded.price,capacity=excluded.capacity,expires=excluded.expires;
  return '{}';
 end if;
 if op is distinct from 'confirm' or q.owner_id<>u then raise insufficient_privilege;end if;
 chosen:=array(select distinct jsonb_array_elements_text(data->'bids')::uuid);
 cnt:=cardinality(chosen);needed:=q.people;
 if cnt<1 or cnt>needed then raise exception 'Selección inválida';end if;
 perform 1 from moto.testers where id=u or id in(select driver from moto.bids where search_id=q.id and id=any(chosen)) order by id for update;
 if exists(select from moto.rides where u in(passenger,driver) and status not in ('completed','cancelled')) then raise exception 'Viaje activo';end if;
 for b in select * from moto.bids where search_id=q.id and id=any(chosen) order by driver for update loop
  if b.expires<=clock_timestamp() or moto.places(b.driver,q)<b.capacity then raise exception 'Oferta no disponible';end if;
  cnt:=cnt-1;n:=least(needed-cnt,b.capacity);needed:=needed-n;
  insert into moto.rides(passenger,pickup,destination,search_id,riders,fare) values(u,q.pickup,q.destination,q.id,n,b.price) returning * into r;
  if coalesce((select sum(promo-held) from moto.entries where driver=b.driver),0)<r.fee then raise exception 'Saldo insuficiente';end if;
  update moto.rides set driver=b.driver,status='accepted' where id=r.id;
  insert into moto.entries(driver,event,ride,promo,held) values(b.driver,'hold',r.id,0,r.fee);
  insert into moto.audit(subject,event) values(r.id,'accepted');
 end loop;
 if exists(select from moto.bids where id=any(chosen) and expires<=clock_timestamp()) then raise exception 'Oferta no disponible';end if;
 if cnt<>0 or needed<>0 then raise exception 'Faltan plazas u ofertas vigentes';end if;
 update moto.searches set state='assigned' where id=q.id;
 return '{}';
end $$;
create function public.moto_market(op text,data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select moto.market(op,data)$$;
revoke all on function moto.market(text,jsonb),moto.end_tracking(),moto.places(uuid,moto.searches),public.moto_market(text,jsonb) from public,anon,authenticated;
grant execute on function moto.market(text,jsonb),public.moto_market(text,jsonb) to authenticated;
