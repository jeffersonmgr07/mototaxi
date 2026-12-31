-- Shared payment authorization, including legacy public.moto_service.
do $$
declare src text:=pg_get_functiondef('moto.service(text,jsonb)'::regprocedure);
begin
 if position('when passenger_side then p.yape' in src)=0 or position('when passenger_side then p.plin' in src)=0 then raise exception 'Review contact API';end if;
 execute replace(src,'when passenger_side then p.','when passenger_side and r.status=''started'' then p.');
end$$;

alter table moto.searches add column auto_offer integer;
alter table moto.rides add column unit_no integer;
with numbered as (select id,row_number() over(partition by search_id order by created_at,id) n from moto.rides where search_id is not null and driver is not null)
update moto.rides r set unit_no=n from numbered where r.id=numbered.id;
create unique index ride_group_position on moto.rides(search_id,unit_no) where unit_no is not null;
create function moto.number_unit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='accepted' and new.search_id is not null and new.unit_no is null then
  perform 1 from moto.searches where id=new.search_id for update;
  select coalesce(max(unit_no),0)+1 into new.unit_no from moto.rides where search_id=new.search_id;
 end if;
 return new;
end$$;
revoke all on function moto.number_unit() from public,anon,authenticated;
create trigger number_unit before update of status on moto.rides for each row execute function moto.number_unit();

create function moto.income(u uuid,data jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare day0 date:=(now() at time zone 'America/Lima')::date;
 mon date:=date_trunc('week',day0::timestamp)::date; first_day date:=date_trunc('month',day0::timestamp)::date;
 start_date date; stop_date date:=day0+1;
begin
 case data->>'period'
 when 'today' then start_date:=day0;
 when 'yesterday' then start_date:=day0-1;stop_date:=day0;
 when 'week' then start_date:=mon;
 when 'last_week' then start_date:=mon-7;stop_date:=mon;
 when 'month' then start_date:=first_day;
 when 'last_month' then start_date:=first_day-interval '1 month';stop_date:=first_day;
 else raise exception 'Periodo inválido';
 end case;
 return (with trips as (select id,updated_at,pickup,destination,fee,fare from moto.rides
   where driver=u and status='completed' and updated_at>=start_date::timestamp at time zone 'America/Lima'
   and updated_at<stop_date::timestamp at time zone 'America/Lima')
  select jsonb_build_object('count',count(*),'gross',coalesce(sum(fare),0),'fees',coalesce(sum(fee),0),
    'rows',coalesce((select jsonb_agg(t) from (select * from trips order by updated_at desc,id limit 30 offset greatest(0,(data->>'offset')::int))t),'[]')) from trips);
end$$;
revoke all on function moto.income(uuid,jsonb) from public,anon,authenticated;
create or replace function moto.care(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r moto.rides;v jsonb;f moto.filesets;c moto.replacements;k text;path text;
 st text:=data->>'state';note text:=btrim(data->>'note');item jsonb;recent interval;
begin
 if op not in ('my_data','addresses','emergency','recover_opt','my_history','rating_info','recover','report','notices',
 'auto_offer','requests','tracking','income','payments','options','presence','nearby','offline','history','cases','resolve','groups','cancel_stats','changes','change_request','change_submit','change_review','my_vehicle') then return moto.group_api(op,data);end if;
 if u is null or not moto.confirmed() then raise insufficient_privilege;end if;
 if op in ('payments','income','my_vehicle','change_request','change_submit','recover_opt') and not moto.driver_access(false) then raise insufficient_privilege;end if;
 if op in ('cases','resolve','groups','cancel_stats','changes','change_review') and not moto.reviewer() then raise insufficient_privilege;end if;
 select o.recent into recent from moto.options_v2 o;
 if op='auto_offer' then
  update moto.searches set auto_offer=case when data->>'enabled'='true' then offer end
   where id=(data->>'id')::uuid and owner_id=u and offer=(data->>'price')::integer and state='open' and expires>now();
  if not found then raise insufficient_privilege;end if;return '{}';
 elsif op='requests' then
  v:=moto.group_api(op,data);
  return coalesce((select jsonb_agg(i||jsonb_build_object('automatic',coalesce(q.auto_offer=q.offer,false)) order by n)
   from jsonb_array_elements(v) with ordinality a(i,n) join moto.searches q on q.id=(i->>'id')::uuid),'[]');
 elsif op='payments' then
  if not exists(select from moto.drivers where id=u and state='approved') then raise insufficient_privilege;end if;
  update moto.preferences set yape=nullif(data->>'yape',''),plin=nullif(data->>'plin','') where id=u;
  if not found then raise exception 'Completa tu perfil';end if;
  return '{}';
 elsif op='income' then
  if not exists(select from moto.drivers where id=u) then raise insufficient_privilege;end if;
  return moto.income(u,data);
 elsif op='tracking' then
  v:=moto.group_api(op,data);
  return coalesce((select jsonb_agg(i||jsonb_build_object('unit_no',coalesce(x.unit_no,1)) order by x.unit_no,x.id)
     from jsonb_array_elements(v) i join moto.rides x on x.id=(i->>'ride')::uuid),'[]');
 elsif op in ('my_data','addresses','emergency','recover_opt') then
  insert into moto.personal_data(owner_id) values(u) on conflict do nothing;
  if op='addresses' then
   v:=data->'items';
   if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v)>100 or octet_length(v::text)>64000 or exists(
    select from jsonb_array_elements(v) a where coalesce(length(btrim(a->>'name')),0) not between 1 and 100 or
    (jsonb_typeof(a->'lat')='number' and (a->>'lat')::numeric between -90 and 90 and jsonb_typeof(a->'lng')='number' and (a->>'lng')::numeric between -180 and 180) is not true)
    then raise exception 'Revisa las direcciones';end if;
   update moto.personal_data set addresses=v,revision=revision+1 where owner_id=u and revision=(data->>'revision')::int;
   if not found then raise exception 'Vuelve a abrir Mis direcciones';end if;
  elsif op='emergency' then
   v:=data->'contact';
   if v is not null and (octet_length(v::text)>500 or (length(trim(v->>'name')) between 1 and 60 and v->>'phone' ~ '^[+][1-9][0-9]{6,14}$' and v->>'country' ~ '^[A-Z]{2}$' and v->>'relation' in ('Papá','Mamá','Hermano','Hermana','Amigo','Amiga','Familiar','Pareja','Otro')) is not true) then raise exception 'Revisa el contacto';end if;
   update moto.personal_data set emergency=v where owner_id=u;
  elsif op='recover_opt' then
   update moto.personal_data set recovery_phone=case when data->>'allow'='true' then (select phone from moto.contacts where id=u and verification='verified') end where owner_id=u;
  end if;
  return (select (to_jsonb(p)-'owner_id')||jsonb_build_object('hours',extract(epoch from recent)/3600) from moto.personal_data p where owner_id=u);
 elsif op='history' then
  v:=moto.group_api(op,data);
  return coalesce((select jsonb_agg(i||jsonb_build_object('updated_at',x.updated_at,'report_until',x.updated_at+recent) order by n) from jsonb_array_elements(v) with ordinality a(i,n) join moto.rides x on x.id=(i->>'id')::uuid),'[]');
 elsif op='options' then
  v:=moto.group_api(op,data);
  if v?'id' then
   return v||jsonb_build_object('automatic',(select coalesce(q.auto_offer=q.offer,false) from moto.searches q where q.id=(v->>'id')::uuid and q.owner_id=u),'viewers',(select count(*) from moto.presence p
    join moto.searches q on q.id=p.viewing and q.owner_id=u and q.state='open' and q.expires>now()
    where q.id=(v->>'id')::uuid and p.viewed_at>now()-interval '15 seconds'
    and not exists(select from moto.bids b where b.driver=p.driver and b.search_id=q.id and b.expires>now())));
  end if;
  return v;
 elsif op='offline' then
  v:=moto.group_api(op,data);delete from moto.presence where driver=u;return v;
 elsif op='presence' then
  if not moto.driver_access(false) or not exists(select from moto.drivers where id=u and state='approved') then raise insufficient_privilege;end if;
  if data->>'viewing' is not null then
   v:=moto.group_api('requests',data);
   if not exists(select from jsonb_array_elements(v) i where i->>'id'=data->>'viewing' and i->>'mine' is null) then raise insufficient_privilege;end if;
  end if;
  if ((data->>'lat')::numeric between -90 and 90 and (data->>'lon')::numeric between -180 and 180 and (data->>'age')::int between 0 and 60000) is not true then raise insufficient_privilege;end if;
  delete from moto.presence where seen_at<now()-interval '10 minutes';
  insert into moto.presence as p values(u,round((data->>'lat')::numeric,3),round((data->>'lon')::numeric,3),
   now()-(data->>'age')::int*interval '1 millisecond',(data->>'viewing')::uuid,now())
   on conflict(driver) do update set lat=excluded.lat,lon=excluded.lon,seen_at=excluded.seen_at,viewing=excluded.viewing,viewed_at=excluded.viewed_at;
  return '{}';
 elsif op='nearby' then
  if not exists(select from moto.testers where id=u) then raise insufficient_privilege;end if;
  return (select jsonb_build_object('refresh',o.refresh_sec,'vehicles',coalesce((select jsonb_agg(t) from (
   select p.lat,p.lon,fs.vehicle->>'color' as color,extract(epoch from (p.seen_at+o.ttl-now())) as remaining
   from moto.presence p join moto.units a on a.driver=p.driver and a.enabled
   join moto.contacts ct on ct.id=p.driver and ct.state='active' join moto.drivers z on z.id=p.driver and z.plate=a.plate and z.state='approved' and z.valid_until>=(now() at time zone 'America/Lima')::date
   left join moto.filesets fs on fs.id=p.driver and fs.state='approved' and fs.plate=a.plate
   where (fs.id is not null or moto.trial(p.driver,a.plate)) and p.driver<>u and p.seen_at>now()-o.ttl
   and ((p.lat-(data->>'lat')::numeric)*111)^2+((p.lon-(data->>'lon')::numeric)*109)^2<=o.radius^2
   and not exists(select from moto.rides x where x.driver=p.driver and x.status in ('accepted','arrived','started'))
   limit 60)t),'[]')) from moto.options_v2 o);
 elsif op='my_history' then
  return coalesce((select jsonb_agg(t) from (select id,pickup,destination,fare,status,driver is not null as assigned,created_at,updated_at,updated_at+recent as report_until,updated_at>now()-recent as recent_trip
   from moto.rides where passenger=u order by created_at desc,id limit 30 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op in ('rating_info','recover','report') then
  select * into strict r from moto.rides where id=(data->>'ride')::uuid and u in(passenger,driver) and driver is not null and status in ('completed','cancelled');
  if op='rating_info' and r.status='completed' and u=r.driver then
   return (select jsonb_build_object('name',a.given_name,'avatar',p.avatar) from moto.contacts a left join moto.preferences p using(id) where a.id=r.passenger);
  end if;
  if op='report' then
   if r.updated_at+recent<=clock_timestamp() then raise exception 'El plazo del reporte terminó';end if;
   k:=data->>'kind';
   if k is null or k<>'incident' and (r.status<>'completed' or k<>case when r.passenger=u then 'lost' else 'found' end) then raise insufficient_privilege;end if;
   insert into moto.support(ride,author,kind,category,description) values(r.id,u,k,btrim(data->>'category'),btrim(data->>'description')) on conflict do nothing;
   if not found then raise exception 'Ya existe un reporte de este tipo';end if;
   return '{}';
  end if;
  if r.passenger<>u or r.status<>'completed' then raise insufficient_privilege;end if;
  if op='rating_info' then
   return (select jsonb_build_object('name',a.given_name,'avatar',p.avatar,'unit',r.unit_snapshot) from moto.contacts a left join moto.preferences p using(id) where a.id=r.driver);
  end if;
  return coalesce((select jsonb_build_object('phone',a.phone) from moto.personal_data z join moto.contacts a on a.id=z.owner_id where a.id=r.driver and a.state='active' and a.verification='verified' and a.phone=z.recovery_phone and r.updated_at>now()-recent),'{}');
 elsif op='notices' then
  return coalesce((select jsonb_agg(t) from (select b.ride,b.kind,b.state,b.created_at,x.destination,b.author=u as mine from moto.support b join moto.rides x on x.id=b.ride where b.author=u or (x.passenger=u and b.kind='found') or (x.driver=u and b.kind='lost') order by b.created_at desc limit 40)t),'[]');
 elsif op='cases' then
  return coalesce((select jsonb_agg(t) from (select b.*,x.driver,x.passenger,x.unit_snapshot from moto.support b join moto.rides x on x.id=b.ride order by b.state='Resuelto',b.created_at desc limit 50 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op='groups' then
  return coalesce((select jsonb_agg(t) from (select q.id,q.people,q.state,q.expires,q.created_at,(select jsonb_agg(jsonb_build_object('ride',x.id,'driver',x.driver,'status',x.status,'fare',x.fare,'seats',x.riders,'unit',x.unit_snapshot,'events',(select jsonb_agg(jsonb_build_array(event,ts) order by ts) from moto.audit where subject=x.id))) from moto.rides x where x.search_id=q.id) as units from moto.searches q where q.people>3 order by q.created_at desc limit 50 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op='cancel_stats' then
  return coalesce((select jsonb_agg(t) from (select id,cancelled_at,cancel_note,cancelled_by,status,count(*) over(partition by cancelled_by) as cancellations from moto.rides where cancelled_at is not null order by cancelled_at desc limit 50 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op in ('resolve','change_review') then
  if coalesce(length(note),0) not between 3 and 1000 then raise exception 'Indica el resultado de la revisión';end if;
  item:=jsonb_build_object('actor',u,'at',now(),'state',st,'note',note);
  if op='resolve' then
   update moto.support set state=st,log=log||item where id=(data->>'id')::uuid and state<>'Resuelto' and (st<>'Recuperado' or kind<>'incident') and st in ('En revisión','Recuperado','Resuelto');
   if not found then raise insufficient_privilege;end if;return '{}';
  end if;
  select * into strict c from moto.replacements where id=(data->>'id')::uuid and driver<>u and state in ('Solicitada','Autorizada','En revisión','Observada') for update;
  if st='Aprobada' and c.state='En revisión' then
   perform 1 from moto.testers where id=c.driver for update;
   if moto.trial(c.driver,c.prior->>'plate') then raise exception 'Completa la verificación del expediente y retira el acceso piloto antes de aprobar una unidad real';end if;
   select * into strict f from moto.filesets where id=c.driver and state='approved' and plate=c.prior->>'plate' for update;
   if exists(select from moto.rides where driver=c.driver and status not in ('completed','cancelled')) then raise exception 'Tiene un servicio en curso';end if;
   v:=c.proposal;
   update moto.drivers set plate=v->>'plate' where id=c.driver and state='approved' and plate=f.plate and valid_until>=(now() at time zone 'America/Lima')::date;
   if not found then raise insufficient_privilege;end if;
   update moto.filesets set plate=v->>'plate',vehicle=vehicle||(v->'vehicle'),docs=docs||(v->'docs'),updated_at=now() where id=c.driver;
   delete from moto.presence where driver=c.driver;
   update moto.units set plate=v->>'plate',model=v->'vehicle'->>'model',seats=(data->>'seats')::int,approved_areas='{}',reviewed_by=u,reviewed_at=now()
    where driver=c.driver and enabled and plate=f.plate and exists(select from moto.models m where m.enabled and m.model=v->'vehicle'->>'model' and m.seats>=(data->>'seats')::int);
   if not found then raise exception 'Verifica el modelo, la habilitación y las plazas';end if;
   delete from moto.bids where driver=c.driver;
  elsif (st='Autorizada' and c.state='Solicitada') or (st='Observada' and c.state='En revisión') or st='Rechazada' then null;
  else raise insufficient_privilege;end if;
  update moto.replacements set state=st,log=log||item where id=c.id;return '{}';
 elsif op='changes' then
  return coalesce((select jsonb_agg(t) from (select * from moto.replacements order by state in ('Aprobada','Rechazada'),created_at desc limit 50 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op='my_vehicle' then
  return coalesce((select jsonb_build_object('plate',a.plate,'model',a.model,'year',b.vehicle->>'year','state',case when moto.trial(u,a.plate) and a.enabled then 'pilot' else b.state end,'brand',coalesce(b.vehicle->>'brand',(select brand from moto.models where model=a.model)),
    'models',(select jsonb_agg(jsonb_build_object('brand',brand,'model',model) order by model) from moto.models where enabled),
    'note',(select log->-1->>'note' from moto.replacements where driver=u order by created_at desc,id limit 1),'color',b.vehicle->>'color',
    'change',(select state from moto.replacements where driver=u order by created_at desc,id limit 1)) from moto.units a left join moto.filesets b on b.id=a.driver and b.plate=a.plate where a.driver=u),'{}');
 elsif op='change_request' then
  insert into moto.replacements(driver,prior) select u,jsonb_build_object('plate',a.plate,'vehicle',jsonb_build_object('brand',b.vehicle->>'brand','model',a.model,'color',b.vehicle->>'color'),'docs',b.docs)
   from moto.units a join moto.filesets b on b.id=a.driver and a.plate=b.plate where a.driver=u and b.state='approved' and a.enabled;
  if not found then raise insufficient_privilege;end if;return '{}';
 elsif op='change_submit' then
  perform 1 from moto.drivers where id=u and state='approved' and valid_until>=current_date for update;
  if not found then raise exception 'Conductor no habilitado';end if;
  select * into c from moto.replacements where driver=u and state not in ('Aprobada','Rechazada') for update;
  if not found then
   if not data?'reason' then raise no_data_found;end if;
   insert into moto.replacements(driver,prior,state)
    select u,jsonb_build_object('plate',a.plate,'vehicle',jsonb_build_object('brand',b.vehicle->>'brand','model',a.model,'year',b.vehicle->>'year','color',b.vehicle->>'color'),'docs',b.docs),'Solicitada'
    from moto.units a join moto.drivers z on z.id=a.driver and z.plate=a.plate
    left join moto.filesets b on b.id=a.driver and a.plate=b.plate
    where a.driver=u and a.enabled and (b.state='approved' or moto.trial(u,a.plate)) returning * into c;
   if not found then raise exception 'Falta un expediente aprobado o una unidad habilitada';end if;
  elsif c.state='En revisión' then raise exception 'Ya hay una solicitud en revisión';end if;
  if c.state<>'Autorizada' and coalesce(length(trim(data->>'reason')),0) not between 3 and 400 then raise exception 'Indica el motivo del cambio';end if;
  if c.proposal is not null then
   update moto.replacements set log=log||jsonb_build_object('state','Corregida','at',now(),'proposal',c.proposal) where id=c.id;
  end if;
  v:=data->'vehicle';
  if (data->>'plate' ~ '^[A-Z0-9-]{5,10}$' and data->>'plate'<>c.prior->>'plate' and v->>'year' ~ '^[0-9]{4}$' and (v->>'year')::int between 1900 and extract(year from now())+1) is not true then raise exception 'Revisa placa y año';end if;
  foreach k in array array['vehicle','permit','insurance'] loop
   path:=data->'docs'->>k;
   if path is null or exists(select from moto.replacements h where h.driver=u and h.proposal->'docs'->>k=path) or path=c.prior->'docs'->>k or path !~ ('^'||u||'/'||k||'/[a-f0-9-]{36}[.](jpg|png|pdf)$') or not exists(select from storage.objects where bucket_id='moto-evidence' and name=path) then raise exception 'Documento faltante';end if;
  end loop;
  foreach k in array array['brand','model','color'] loop
   if coalesce(length(trim(v->>k)),0) not between 2 and 60 then raise exception 'Revisa la unidad';end if;
  end loop;
  if not exists(select from moto.models where model=v->>'model' and enabled and lower(brand)=lower(v->>'brand')) then raise exception 'Elige un modelo registrado';end if;
  update moto.replacements set proposal=jsonb_build_object('reason',left(trim(data->>'reason'),400),'plate',data->>'plate','vehicle',jsonb_build_object('brand',v->>'brand','model',v->>'model','color',v->>'color','year',v->>'year'),
  'docs',jsonb_build_object('vehicle',data->'docs'->>'vehicle','permit',data->'docs'->>'permit','insurance',data->'docs'->>'insurance')),state='En revisión' where id=c.id;return '{}';
 end if;
 raise insufficient_privilege;
end$$;
revoke all on function moto.care(text,jsonb) from public,anon;
grant execute on function moto.care(text,jsonb) to authenticated;
create or replace function public.moto_market(op text,data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select moto.care(op,data)$$;
