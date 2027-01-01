-- Keep existing authenticated/anonymous API contracts; isolate privileged implementations.
create schema moto_internal;
revoke all on schema moto_internal from public,anon,authenticated;
grant usage on schema moto_internal to anon,authenticated;
alter function public.moto_follow(uuid) set schema moto_internal;
alter function public.moto_request_phone_review() set schema moto_internal;
revoke all on function moto_internal.moto_request_phone_review() from public,anon;
revoke all on function moto_internal.moto_follow(uuid) from public;
create function public.moto_follow(code uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select moto_internal.moto_follow(code)
$$;
create function public.moto_request_phone_review() returns boolean language sql security invoker set search_path='' as $$
 select moto_internal.moto_request_phone_review()
$$;
revoke all on function public.moto_follow(uuid),public.moto_request_phone_review() from public,anon,authenticated;
grant execute on function public.moto_follow(uuid) to anon,authenticated;
grant execute on function public.moto_request_phone_review() to authenticated;

create function moto_internal.operations(data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg moto.options_v2; today timestamptz:=date_trunc('day',now() at time zone 'America/Lima') at time zone 'America/Lima';
begin
 if auth.uid() is null or moto.reviewer() is not true then raise insufficient_privilege;end if;
 if data->>'action'='map' then
  if (data->>'radius')::int not between 1 and 10 or (data->>'refresh')::int not in (10,15,20,30,45,60)
    or data->>'radius' is null or data->>'refresh' is null then raise exception 'Valores inválidos';end if;
  select * into strict cfg from moto.options_v2 where id for update;
  if cfg.radius is distinct from (data->>'was_radius')::numeric or cfg.refresh_sec is distinct from (data->>'was_refresh')::int then raise exception 'Actualiza antes de guardar';end if;
  update moto.options_v2 set radius=(data->>'radius')::int,refresh_sec=(data->>'refresh')::int where id;
  insert into moto.edits(actor,payload) values(auth.uid(),jsonb_build_object('map',jsonb_build_object('radius',(data->>'radius')::int,'refresh',(data->>'refresh')::int,'previous_radius',cfg.radius,'previous_refresh',cfg.refresh_sec)));
 elsif data<>'{}'::jsonb or data is null then raise exception 'Acción inválida';end if;
 select * into strict cfg from moto.options_v2 where id;
 return jsonb_build_object('at',now(),'radius',cfg.radius,'refresh',cfg.refresh_sec,
 'online',(select count(*) from moto.presence p join moto.units u on u.driver=p.driver and u.enabled where p.seen_at>now()-cfg.ttl and not exists(select from moto.rides r where r.driver=p.driver and r.status in ('accepted','arrived','started'))),
 'active',(select count(*) from moto.rides where status in ('accepted','arrived','started')),
 'trips',(select count(*) from moto.rides where status='completed' and updated_at>=today),
 'fees',(select coalesce(sum(fee),0) from moto.rides where status='completed' and updated_at>=today),
 'paid',(select coalesce(sum(cents),0) from moto.live_orders where paid_at>=today and payment_id is not null),
 'cases',(select count(*) from moto.support where state='Pendiente'),
 'files',(select count(*) from moto.filesets where state='pending_review'),
 'phones',(select count(*) from moto.contacts where verification='review'),
 'changes',coalesce((select jsonb_agg(t) from (select ts,payload#>>'{map,radius}' radius,payload#>>'{map,refresh}' refresh from moto.edits where payload ? 'map' order by ts desc limit 5)t),'[]'));
end$$;
create function public.moto_operations(data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select moto_internal.operations(data)
$$;
revoke all on function public.moto_operations(jsonb),moto_internal.operations(jsonb) from public,anon,authenticated;
grant execute on function public.moto_operations(jsonb),moto_internal.operations(jsonb) to authenticated;
