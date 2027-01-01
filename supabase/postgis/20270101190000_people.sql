-- Scoped console directory. The mobile contact screen and session checks stay unchanged.
create index if not exists moto_reviews_subject_id on moto.reviews(subject,id desc);
create index if not exists moto_rides_driver_updated on moto.rides(driver,updated_at desc);
create index if not exists moto_rides_passenger_updated on moto.rides(passenger,updated_at desc);

create function moto_internal.people(data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who uuid; act text:=data->>'action'; version jsonb; protected boolean;
 term text:=lower(trim(left(coalesce(data->>'q',''),100)));
 category text:=coalesce(data->>'category','all'); mode text:=coalesce(data->>'filter','all');
 skip int:=greatest(0,(data->>'offset')::int);
 today date:=(now() at time zone 'America/Lima')::date;
begin
 if moto.reviewer() is not true then raise insufficient_privilege;end if;
 who:=(data->>'id')::uuid;
 if act is not null and who is null then raise exception 'Missing subject';end if;
 if who is null then
  return (with directory as (
   select p.user_id id,coalesce(c.given_name||' '||c.surname,p.display_name) as name,
    u.email,c.phone,coalesce(c.state,'incomplete') as state,c.verification,
    d.id is not null as driver,f.state as dossier,coalesce(d.plate,f.plate) plate,d.valid_until,
    (d.id is null and f.id is null or exists(select from moto.rides r where r.passenger=p.user_id)) as passenger,
    p.created_at,p.role in ('admin','superadmin') as staff
   from public.profiles p join auth.users u on u.id=p.user_id
   left join moto.contacts c on c.id=p.user_id left join moto.drivers d on d.id=p.user_id
   left join moto.filesets f on f.id=p.user_id
  ), selected as (
   select * from directory where case category when 'all' then true when 'drivers' then driver or dossier is not null
    when 'passengers' then passenger else false end
   and case mode when 'all' then true when 'pending' then dossier='pending_review'
    when 'review' then verification='review' when 'unverified' then verification<>'verified'
    when 'expiring' then valid_until<=today+30 when 'restricted' then state in ('suspended','blocked')
    when 'corrections' then dossier='corrections_required' when 'approved' then dossier='approved'
    else state=mode end
   and strpos(lower(concat_ws(' ',name,email,phone,plate)),term)>0
  )
  select jsonb_build_object('total',(select count(*) from selected),
   'counts',(select jsonb_build_object('all',count(*),'drivers',count(*) filter(where driver or dossier is not null),
    'passengers',count(*) filter(where passenger),'pending',count(*) filter(where dossier='pending_review'),
    'review',count(*) filter(where verification='review')) from directory),
   'rows',coalesce((select jsonb_agg(to_jsonb(q)) from (select * from selected
     order by (dossier='pending_review') desc nulls last,created_at desc,id limit 20 offset skip) q),'[]'::jsonb)));
 end if;
 if act is not null then
  perform 1 from public.profiles where user_id=who for update;
  perform 1 from moto.contacts where id=who for update;
  perform 1 from moto.filesets where id=who for update;
 end if;
 select p.role in ('admin','superadmin') or who=auth.uid(),
  jsonb_build_array(c.updated_at,f.updated_at,c.state,c.verification,f.state,
    (select max(id) from moto.reviews where subject=who))
 into protected,version from public.profiles p left join moto.contacts c on c.id=p.user_id
 left join moto.filesets f on f.id=p.user_id where p.user_id=who;
 if not found then raise exception 'Unknown profile';end if;
 if act is not null then
  if protected or act not in ('verified','rejected_phone','invite','active','suspended','approved','rejected','corrections_required') then raise exception 'Protected';end if;
  if version is distinct from data->'version' then return '{"error":"changed"}';end if;
  if act='suspended' and exists(select from moto.rides where who in(passenger,driver) and status in ('accepted','arrived','started')) then return '{"error":"busy"}';end if;
  if act='approved' and (select verification from moto.contacts where id=who) is distinct from 'verified' then return '{"error":"phone"}';end if;
  return moto.review(act,who,trim(data->>'note'),(data->>'expires')::date);
 end if;
 return (select jsonb_build_object(
  'id',who,'name',coalesce(c.given_name||' '||c.surname,p.display_name),'phone',c.phone,'email',u.email,'since',p.created_at,
  'state',coalesce(c.state,'incomplete'),'verification',c.verification,'protected',protected,'version',version,
  'pilot',exists(select from moto.testers where id=who),'driver',d.state,'expires',d.valid_until,
  'plate',coalesce(d.plate,f.plate),'model',v.model,'seats',v.seats,'enabled',v.enabled,
  'dossier',f.state,'reason',f.reason,'vehicle',case when f.state='pending_review' then f.vehicle end,
  'docs',case when f.state='pending_review' then f.docs end,
  'metrics',(select jsonb_build_object('driven',count(*) filter(where driver=who and status='completed'),
    'taken',count(*) filter(where passenger=who and status='completed'),'cancelled',count(*) filter(where status='cancelled'),
    'live',count(*) filter(where status in ('accepted','arrived','started'))) from moto.rides where who in(passenger,driver)),
  'stars',(select jsonb_object_agg(kind,rating) from (select case when for_driver then 'driver' else 'passenger' end kind,
    round(avg(stars),2) rating from moto.ratings where recipient=who group by for_driver) x),
  'trips',(select jsonb_agg(to_jsonb(x)) from (select updated_at,status,driver=who as driving,fare from moto.rides
    where who in(passenger,driver) order by updated_at desc limit 10) x),
  'history',(select jsonb_agg(to_jsonb(x)) from (select r.ts,r.action,r.reason,a.display_name as actor
    from moto.reviews r left join public.profiles a on a.user_id=r.actor where r.subject=who order by r.id desc limit 30) x))
  from public.profiles p join auth.users u on u.id=p.user_id left join moto.contacts c on c.id=p.user_id
  left join moto.drivers d on d.id=p.user_id left join moto.filesets f on f.id=p.user_id
  left join moto.units v on v.driver=d.id and v.plate=d.plate where p.user_id=who);
end$$;
create function public.moto_people(data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select moto_internal.people(data)
$$;
revoke all on function moto_internal.people(jsonb),public.moto_people(jsonb) from public,anon,authenticated;
grant execute on function moto_internal.people(jsonb),public.moto_people(jsonb) to authenticated;
-- The directory is the only client entry point to the existing transactional reviewer.
revoke execute on function public.moto_review(text,uuid,text,date),moto.review(text,uuid,text,date) from public,anon,authenticated;
