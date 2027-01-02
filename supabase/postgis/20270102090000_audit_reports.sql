-- Administrative events only. Do not copy documents, trip coordinates or authentication data.
create table moto.admin_events(
 id bigint generated always as identity primary key, ts timestamptz not null default clock_timestamp(),
 actor uuid not null, module text not null, action text not null, ref text, note text, detail jsonb
);
alter table moto.admin_events enable row level security;
revoke all on moto.admin_events from public,anon,authenticated;
create index admin_events_ts on moto.admin_events(ts desc);
create trigger immutable_admin_events before update or delete on moto.admin_events for each row execute function moto.immutable();
alter table moto.edits add column edit_no bigint generated always as identity;
create trigger immutable_edits before update or delete on moto.edits for each row execute function moto.immutable();

-- Capture adjudications in the transaction that changes the case. Ignore user submissions.
create function moto_internal.case_audit() returns trigger language plpgsql security definer set search_path='' as $$
declare item jsonb:=new.log->-1;
begin
 if item->>'actor' is not null and new.log is distinct from old.log then
  insert into moto.admin_events(actor,module,action,ref,note,detail)
  values((item->>'actor')::uuid,tg_table_name,item->>'state',new.id::text,item->>'note',
   jsonb_build_object('before',old.state,'after',new.state));
 end if;
 return new;
end$$;
revoke all on function moto_internal.case_audit() from public,anon,authenticated;
create trigger log_support after update of log on moto.support for each row execute function moto_internal.case_audit();
create trigger log_replacements after update of log on moto.replacements for each row execute function moto_internal.case_audit();
insert into moto.admin_events(ts,actor,module,action,ref,note)
 select (x->>'at')::timestamptz,(x->>'actor')::uuid,m,x->>'state',id::text,x->>'note'
 from (select 'support' m,id,log from moto.support union all select 'replacements',id,log from moto.replacements) t
 cross join lateral jsonb_array_elements(t.log) x where x ?& array['actor','at','state'] and x->>'actor' is not null;

-- The console calls this endpoint after the server has verified the administrator and MFA.
create function moto_internal.record_open() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if moto.reviewer() is not true then raise insufficient_privilege;end if;
 insert into moto.admin_events(actor,module,action) values(auth.uid(),'access','open');
 return true;
end$$;
create function public.moto_record_open() returns boolean language sql security invoker set search_path='' as $$
 select moto_internal.record_open()
$$;
revoke all on function public.moto_record_open(),moto_internal.record_open() from public,anon,authenticated;
grant execute on function public.moto_record_open(),moto_internal.record_open() to authenticated;

-- Reuse exactly the finance calculations. A private overload reads the full export in one snapshot.
do $$
declare src text:=pg_get_functiondef('moto_internal.finance(jsonb)'::regprocedure);
begin
 if strpos(src,'limit 30 offset skip')=0 or strpos(src,'finance(data jsonb)')=0 then raise exception 'Unexpected finance version';end if;
 execute replace(replace(src,'finance(data jsonb)','finance(data jsonb, page_size integer)'),'limit 30 offset skip','limit page_size offset skip');
end$$;
revoke all on function moto_internal.finance(jsonb,integer) from public,anon,authenticated;
create or replace function moto_internal.finance(data jsonb) returns jsonb language sql stable security definer set search_path='' as $$
 select moto_internal.finance(data,30)
$$;

create function moto_internal.reports(data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 book text:=data->>'book'; fmt text:=coalesce(data->>'format','screen');
 start_at timestamptz:=(data->>'from')::date::timestamp at time zone 'America/Lima';
 stop_at timestamptz:=((data->>'to')::date+1)::timestamp at time zone 'America/Lima';
 term text:=lower(trim(left(coalesce(data->>'q',''),100))); area text:=coalesce(data->>'module','');
 first_row int:=case when fmt='screen' then greatest(0,(data->>'offset')::int) else 0 end;
 page_size int:=case when fmt='screen' then 30 else 5000 end;
 result jsonb;
begin
 if moto.reviewer() is not true then raise insufficient_privilege;end if;
 if start_at is null or stop_at is null or stop_at<=start_at or stop_at-start_at>interval '366 days'
 or fmt not in ('screen','csv','print') then raise exception 'Invalid report';end if;
 if book='audit' then
  with events as (
   select 'E'||id as key,ts,actor,module,action,ref,note,detail from moto.admin_events
   union all
   select 'P'||id,ts,actor,'people',action,subject::text,reason,jsonb_build_object('before',before_state,'after',after_state) from moto.reviews
   union all
   select 'C'||id,ts,actor,'commercial','settings','v'||(after_value->>'revision'),reason,jsonb_build_object('before',before_value,'after',after_value) from moto.business_log
   union all
   select 'A'||edit_no,ts,actor,
    case when payload ? 'map' then 'map' when payload ? 'market' then 'commercial'
      when payload->>'op' in ('unit','model') then 'fleet' else 'zones' end,
    coalesce(payload->>'op',case when payload ? 'map' then 'radius' when payload ? 'benchmark' then 'benchmark' else 'settings' end),
    coalesce(payload#>>'{data,plate}',payload#>>'{data,code}',payload#>>'{data,model}',payload#>>'{benchmark,sector}',payload#>>'{data,origin}'),
    null::text,coalesce(payload->'map',payload->'market',payload->'benchmark',payload->'data')-array['geometry','attributes','specs','docs','source']
    from moto.edits
  ), selected as (
   select e.*,p.display_name as name from events e left join public.profiles p on p.user_id=e.actor
   where e.ts>=start_at and e.ts<stop_at and (area='' or module=area)
     and strpos(lower(concat_ws(' ',p.display_name,e.actor,e.ref,e.note,e.key,e.action)),term)>0
  )
  select jsonb_build_object('total',count(*),'rows',coalesce((select jsonb_agg(x) from
   (select * from selected order by ts desc,key desc limit page_size offset first_row)x),'[]')) into result from selected;
 elsif book='rides' then
  with selected as (
   select r.id ref,r.created_at ts,r.status,coalesce(r.unit_snapshot->>'plate',d.plate) plate,r.riders,r.fare,r.bps,
   case when r.status='completed' then r.fee end fee from moto.rides r left join moto.drivers d on d.id=r.driver
   where r.created_at>=start_at and r.created_at<stop_at
   and strpos(lower(concat_ws(' ',r.id,coalesce(r.unit_snapshot->>'plate',d.plate))),term)>0
  )
  select jsonb_build_object('total',count(*),'rows',coalesce((select jsonb_agg(x) from
   (select * from selected order by ts desc,ref limit page_size offset first_row)x),'[]')) into result from selected;
 elsif book in ('orders','fees','checks','ledger') then
  result:=moto_internal.finance(jsonb_build_object('tab',book,'q',term,'offset',first_row,'from',data->>'from','to',data->>'to','state',data->>'state'),page_size);
 else raise exception 'Invalid book';end if;
 if fmt<>'screen' and (result->>'total')::int>0 then
  if (result->>'total')::int>page_size then return '{"error":"limit"}';end if;
  insert into moto.admin_events(actor,module,action,ref,detail) values(auth.uid(),'exports',fmt,book,
   jsonb_build_object('from',data->>'from','to',data->>'to','rows',result->'total','module',area,'filtered',term<>''));
 end if;
 return result;
end$$;
create function public.moto_reports(data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select moto_internal.reports(data)
$$;
revoke all on function public.moto_reports(jsonb),moto_internal.reports(jsonb) from public,anon,authenticated;
grant execute on function public.moto_reports(jsonb),moto_internal.reports(jsonb) to authenticated;
