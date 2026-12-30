alter table moto.searches drop constraint searches_offer_check,add constraint searches_offer_check check(offer>0 and offer%10=0);
alter table moto.bids drop constraint bids_price_check,add constraint bids_price_check check(price>0 and price%10=0);
alter table moto.rides drop constraint rides_fare_check,add constraint rides_fare_check check(fare>0 and fare%10=0);
create function moto.km(x float8,y float8,target text) returns float8 language sql immutable strict set search_path='' as $$
 select 12742*asin(sqrt(least(1,power(sin(radians(p[1]::float8-x)/2),2)+cos(radians(x))*cos(radians(p[1]::float8))*power(sin(radians(p[2]::float8-y)/2),2))))
 from (select regexp_match(target,'[(](-?[0-9.]+), (-?[0-9.]+)[)]$') p) t where p is not null
$$;
revoke all on function moto.km(float8,float8,text) from public,anon,authenticated;
create or replace function moto.market(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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
   'model',(select model from moto.units where driver=t.driver),
   'name',(select given_name from moto.contacts where id=t.driver),
   'stars',(select round(avg(stars),2) from moto.ratings where recipient=t.driver and for_driver),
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
   round(moto.km((data->>'lat')::float8,(data->>'lon')::float8,s.pickup)::numeric,1) pickup_km,
   round(moto.km((regexp_match(s.pickup,'[(](-?[0-9.]+), (-?[0-9.]+)[)]$'))[1]::float8,
    (regexp_match(s.pickup,'[(](-?[0-9.]+), (-?[0-9.]+)[)]$'))[2]::float8,s.destination)::numeric,1) trip_km,
   2147483640 maximum,
   case when bb.expires>now() then bb.price end mine,bb.expires bid_end
   from moto.searches s left join moto.bids bb on bb.search_id=s.id and bb.driver=u
   where s.owner_id<>u and s.state='open' and s.expires>now() and moto.places(u,s)>0
   and (not(data?'near') or moto.km((data->>'lat')::float8,(data->>'lon')::float8,s.pickup)<=5) order by s.created_at desc limit 30)t),'[]');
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
  low:=ceil(q.suggested*0.08)*10;
  high:=2147483640;
  if op='preview' then return jsonb_build_object('low',low,'high',high,'price',q.suggested);end if;
  perform 1 from moto.testers where id=u for update;
  amount:=(data->>'price')::int;
  if amount not between low and high or amount%10<>0 then raise exception 'Oferta fuera de rango';end if;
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
  if cap<1 or amount<q.offer or (amount-q.offer)%50<>0 then raise exception 'Oferta fuera de rango';end if;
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
create or replace function moto.negotiation(op text,data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb; q moto.searches; cfg moto.market_settings; n int;
begin
 if op not in ('post','options','requests','raise','decline','cancel_search') then
  return moto.market(op,data);
 end if;
 if not moto.confirmed() or not exists(select from moto.testers where id=u) then raise insufficient_privilege;end if;
 select * into strict cfg from moto.market_settings;
 if op='post' then
  result:=moto.market('publish',data);
  update moto.searches set share_labels=true where id=(result->>'id')::uuid and owner_id=u;
  return result;
 elsif op='requests' then
  result:=moto.market('feed',data);
  return coalesce((select jsonb_agg(item||case when s.share_labels then jsonb_build_object(
   'from_label',regexp_replace(s.pickup,' [(][-0-9.]+, [-0-9.]+[)]$',''),
   'to_label',regexp_replace(s.destination,' [(][-0-9.]+, [-0-9.]+[)]$',''))
   else '{}'::jsonb end order by seq)
   from jsonb_array_elements(result) with ordinality as f(item,seq)
   join moto.searches s on s.id=(item->>'id')::uuid),'[]');
 elsif op='options' then
  result:=moto.market('mine',data);
  if not result?'id' then return result;end if;
  return result||jsonb_build_object('maximum',2147483640,
   'duration',cfg.search_sec,'bid_duration',cfg.bid_sec,'bids',coalesce((
    select jsonb_agg(item||jsonb_build_object(
      'stars',(select round(avg(stars),2) from moto.ratings where recipient=b.driver and for_driver),
      'trips',(select count(*) from moto.rides where driver=b.driver and status='completed')
    ) order by seq) from jsonb_array_elements(result->'bids') with ordinality as f(item,seq)
    join moto.bids b on b.id=(item->>'id')::uuid and b.search_id=(result->>'id')::uuid),'[]'));
 end if;
 select * into q from moto.searches where id=(data->>'id')::uuid and owner_id=u and state='open' for update;
 if not found then raise insufficient_privilege;end if;
 if op='cancel_search' then
  if data->>'reason' not in ('distance','price','accident','route','empty','other','skip') then raise insufficient_privilege;end if;
  update moto.searches set state='closed',cancel_reason=data->>'reason' where id=q.id;
 elsif op='decline' then
  delete from moto.bids where search_id=q.id and id=(data->>'bid')::uuid;
 elsif op='raise' then
  n:=(data->>'price')::int;
  if q.expires<=clock_timestamp() or n is null or n<=q.offer or n%10<>0 then
   raise exception 'Oferta vencida o fuera de rango';
  end if;
  delete from moto.bids where search_id=q.id and (price<n or (price-n)%50<>0);
  update moto.searches set offer=n where id=q.id;
 end if;
 return '{}';
end $$;
