create table moto.personal_data(owner_id uuid primary key references auth.users on delete cascade,addresses jsonb not null default '[]', emergency jsonb, recovery_phone text, revision int not null default 0);
create table moto.support(id uuid primary key default gen_random_uuid(),ride uuid not null references moto.rides,author uuid not null references auth.users,kind text not null check(kind in ('incident','lost','found')),category text not null check(length(category) between 2 and 90),description text not null check(length(description) between 3 and 1500),created_at timestamptz not null default now(),state text not null default 'Pendiente',log jsonb not null default '[]',unique(ride,author,kind,category));
create table moto.options_v2(id boolean primary key default true check(id),recent interval not null default '24 hours',radius numeric not null default 3,ttl interval not null default '60 seconds');
insert into moto.options_v2 default values;
alter table moto.personal_data enable row level security;
alter table moto.support enable row level security;
alter table moto.options_v2 enable row level security;
revoke all on moto.personal_data,moto.support,moto.options_v2 from public,anon,authenticated;
create function moto.care(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r moto.rides;v jsonb;k text;st text:=data->>'state';note text:=btrim(data->>'note');
begin
 if op not in ('my_data','addresses','emergency','recover_opt','my_history','rating_info','recover','report','notices','cases','resolve','groups','cancel_stats','history') then return moto.group_api(op,data);end if;
 if u is null or not moto.confirmed() then raise insufficient_privilege;end if;
 if op in ('cases','resolve','groups','cancel_stats') and not moto.reviewer() then raise insufficient_privilege;end if;
 if op in ('my_data','addresses','emergency','recover_opt') then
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
  return (select to_jsonb(p)-'owner_id' from moto.personal_data p where owner_id=u);
 elsif op='history' then
  v:=moto.group_api(op,data);
  return coalesce((select jsonb_agg(i||jsonb_build_object('updated_at',x.updated_at) order by n) from jsonb_array_elements(v) with ordinality a(i,n) join moto.rides x on x.id=(i->>'id')::uuid),'[]');
 elsif op='my_history' then
  return coalesce((select jsonb_agg(t) from (select id,pickup,destination,fare,status,created_at from moto.rides where passenger=u order by created_at desc,id limit 30 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op in ('rating_info','recover','report') then
  select * into strict r from moto.rides where id=(data->>'ride')::uuid and u in(passenger,driver) and driver is not null and status in ('completed','cancelled');
  if op='report' then
   k:=data->>'kind';
   if k<>'incident' and (r.status<>'completed' or k<>case when r.passenger=u then 'lost' else 'found' end) then raise insufficient_privilege;end if;
   insert into moto.support(ride,author,kind,category,description) values(r.id,u,k,btrim(data->>'category'),btrim(data->>'description')) on conflict do nothing;
   if not found then raise exception 'Ya existe un reporte de este tipo';end if;
   return '{}';
  end if;
  if r.passenger<>u or r.status<>'completed' then raise insufficient_privilege;end if;
  if op='rating_info' then
   return (select jsonb_build_object('name',a.given_name,'avatar',p.avatar,'unit',r.unit_snapshot) from moto.contacts a left join moto.preferences p using(id) where a.id=r.driver);
  end if;
  return coalesce((select jsonb_build_object('phone',a.phone) from moto.personal_data z join moto.contacts a on a.id=z.owner_id where a.id=r.driver and a.state='active' and a.verification='verified' and a.phone=z.recovery_phone and r.updated_at>now()-(select recent from moto.options_v2)),'{}');
 elsif op='notices' then
  return coalesce((select jsonb_agg(t) from (select b.ride,b.kind,b.state,b.created_at,x.destination,b.author=u as mine from moto.support b join moto.rides x on x.id=b.ride where b.author=u or (x.passenger=u and b.kind='found') or (x.driver=u and b.kind='lost') order by b.created_at desc limit 40)t),'[]');
 elsif op='cases' then
  return coalesce((select jsonb_agg(t) from (select b.*,x.driver,x.passenger,x.unit_snapshot from moto.support b join moto.rides x on x.id=b.ride order by b.state='Resuelto',b.created_at desc limit 50 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op='groups' then
  return coalesce((select jsonb_agg(t) from (select q.id,q.people,q.state,q.expires,q.created_at,(select jsonb_agg(jsonb_build_object('ride',x.id,'driver',x.driver,'status',x.status,'fare',x.fare,'seats',x.riders,'unit',x.unit_snapshot,'events',(select jsonb_agg(jsonb_build_array(event,ts) order by ts) from moto.audit where subject=x.id))) from moto.rides x where x.search_id=q.id) as units from moto.searches q where q.people>3 order by q.created_at desc limit 50 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op='cancel_stats' then
  return coalesce((select jsonb_agg(t) from (select id,cancelled_at,cancel_note,cancelled_by,status,count(*) over(partition by cancelled_by) as cancellations from moto.rides where cancelled_at is not null order by cancelled_at desc limit 50 offset greatest(0,(data->>'offset')::int))t),'[]');
 elsif op='resolve' then
  if coalesce(length(note),0) not between 3 and 1000 then raise exception 'Indica el resultado de la revisión';end if;
  update moto.support set state=st,log=log||jsonb_build_object('actor',u,'at',now(),'state',st,'note',note) where id=(data->>'id')::uuid and st in ('En revisión','Recuperado','Resuelto');
  if not found then raise insufficient_privilege;end if;return '{}';
 end if;
 raise insufficient_privilege;
end$$;
revoke all on function moto.care(text,jsonb) from public,anon;
grant execute on function moto.care(text,jsonb) to authenticated;
create or replace function public.moto_market(op text,data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select moto.care(op,data)$$;
