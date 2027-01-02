create index if not exists entries_recorded on moto.entries(recorded_at);
create index if not exists live_order_effective on moto.live_orders((coalesce(paid_at,created_at)));
create index if not exists rides_closed on moto.rides(updated_at) where status='completed';

-- Reconcile server-confirmed provider orders and service fees with the immutable balance ledger.
create function moto_internal.finance(data jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 start_at timestamptz; stop_at timestamptz;
 tab text:=coalesce(data->>'tab','orders'); term text:=lower(trim(left(coalesce(data->>'q',''),100)));
 skip int:=greatest(0,(data->>'offset')::int);
begin
 if moto.reviewer() is not true then raise insufficient_privilege;end if;
 start_at:=(data->>'from')::date::timestamp at time zone 'America/Lima';
 stop_at:=((data->>'to')::date+1)::timestamp at time zone 'America/Lima';
 if start_at is null or stop_at is null or stop_at<=start_at or stop_at-start_at>interval '366 days' or tab not in ('orders','fees','ledger','checks') then raise exception 'Invalid report';end if;
 return (with payments as (
  select o.driver,coalesce(o.paid_at,o.created_at) ts,'orders' kind,o.id::text ref,
   coalesce(o.payment_id,o.mp_order_id,o.mp_preference) provider,o.cents amount,o.bonus,
   null::int fare,null::int bps,null::int held,e.promo posted,'mp_recharge' event,
   case when o.paid_at is null and o.payment_id is null and e.id is null then 'pending'
    when o.paid_at is not null and o.payment_id is not null and e.driver=o.driver and e.promo=o.cents+o.bonus then 'ok'
    else 'difference' end state,(o.paid_at is not null and o.payment_id is not null) paid
  from moto.live_orders o left join moto.entries e on e.identity_ref=o.id and e.event='mp_recharge'
  where coalesce(o.paid_at,o.created_at)>=start_at and coalesce(o.paid_at,o.created_at)<stop_at
 ), fees as (
  select r.driver,r.updated_at,'fees',r.id::text,null::text,r.fee,0,r.fare,r.bps,null::int,e.promo,'charge',
   case when e.driver=r.driver and e.promo=-r.fee then 'ok' else 'difference' end,true
  from moto.rides r left join moto.entries e on e.ride=r.id and e.event='charge'
  where r.status='completed' and r.updated_at>=start_at and r.updated_at<stop_at
 ), ledger as (
  select e.driver,e.recorded_at,'ledger',coalesce(e.ride,e.identity_ref)::text,null::text,e.promo-e.held,0,null::int,null::int,e.held,e.promo,e.event,
    case when (e.event='mp_recharge' and o.id is null) or (e.event='charge' and r.id is null) then 'orphan' else 'movement' end,false
  from moto.entries e left join moto.live_orders o on o.id=e.identity_ref left join moto.rides r on r.id=e.ride and r.status='completed'
  where e.recorded_at>=start_at and e.recorded_at<stop_at
 ), combined as (
  select * from payments union all select * from fees union all select * from ledger
 ), matches as (
  select t.*,d.plate,concat_ws(' ',c.given_name,c.surname) as name
  from combined t left join moto.drivers d on d.id=t.driver left join moto.contacts c on c.id=t.driver
  where strpos(lower(concat_ws(' ',c.given_name,c.surname,d.plate,t.ref,t.provider)),term)>0
 ), selected as (
  select * from matches where (kind=tab or (tab='checks' and state<>'movement'))
   and (coalesce(data->>'state','')='' or state=data->>'state')
 )
 select jsonb_build_object(
  'paid',coalesce(sum(amount) filter(where kind='orders' and paid),0),
  'extra',coalesce(sum(bonus) filter(where kind='orders' and paid),0),
  'welcome',coalesce(sum(posted) filter(where event='welcome'),0),
  'fees',coalesce(-sum(posted) filter(where kind='ledger' and event='charge'),0),
  'pending',count(*) filter(where state='pending'),'differences',count(*) filter(where state in ('orphan','difference')),
  'total',(select count(*) from selected),
  'rows',coalesce((select jsonb_agg(to_jsonb(x)-'driver') from (select * from selected order by ts desc,ref,event,kind limit 30 offset skip)x),'[]'))
 from matches);
end$$;
create function public.moto_finance(data jsonb) returns jsonb language sql stable security invoker set search_path='' as $$
 select moto_internal.finance(data)
$$;
revoke all on function public.moto_finance(jsonb),moto_internal.finance(jsonb) from public,anon,authenticated;
grant execute on function public.moto_finance(jsonb),moto_internal.finance(jsonb) to authenticated;
