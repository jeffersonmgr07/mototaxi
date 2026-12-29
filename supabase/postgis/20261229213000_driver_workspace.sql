alter table moto.bids add column minutes int check(minutes between 1 and 180);
create table moto.bonus_rules(
 minimum int primary key check(minimum>=1000),
 percent int not null check(percent between 0 and 100),
 enabled boolean not null default false
);
insert into moto.bonus_rules(minimum,percent) values(3000,50),(5000,100);
create table moto.recharges(
 id uuid primary key default gen_random_uuid(),driver uuid not null references moto.drivers,
 cents int not null check(cents between 1000 and 50000), bonus int not null check(bonus between 0 and cents),
 payment text unique, created_at timestamptz not null default now()
);
create index recharges_driver on moto.recharges(driver,created_at desc);
alter table moto.bonus_rules enable row level security;
alter table moto.recharges enable row level security;
revoke all on moto.bonus_rules,moto.recharges from public,anon,authenticated;
alter table moto.entries drop constraint entries_check,add constraint entries_check check(
 (event='welcome' and identity_ref is not null and ride is null and promo=1000 and held=0)
 or (event='sandbox_recharge' and identity_ref is not null and ride is null and promo between 1000 and 100000 and held=0)
 or (ride is not null and identity_ref is null and
 ((event='hold' and promo=0 and held>0) or (event='release' and promo=0 and held<0)
 or (event='charge' and promo=held and held<0))));
create function public.moto_credit_test(ref uuid,paid int,payment_id text,who uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare v moto.recharges;
begin
 if payment_id is null or payment_id!~'^[0-9]+$' then raise insufficient_privilege;end if;
 select * into strict v from moto.recharges where id=ref and driver=who and cents=paid for update;
 if v.payment is not null then return v.payment=payment_id;end if;
 update moto.recharges set payment=payment_id where id=ref;
 insert into moto.entries(driver,event,identity_ref,promo,held) values(who,'sandbox_recharge',ref,v.cents+v.bonus,0);
 return true;
end $$;
revoke all on function public.moto_credit_test(uuid,int,text,uuid) from public,anon,authenticated;
grant execute on function public.moto_credit_test(uuid,int,text,uuid) to service_role;
create function moto.workspace(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r jsonb;n int;k int;v moto.recharges;
begin
 if not moto.confirmed() then raise insufficient_privilege;end if;
 if op='options' then
  r:=moto.negotiation(op,data);
  if r?'id' then
   r:=jsonb_set(r,'{bids}',coalesce((select jsonb_agg(item||jsonb_build_object('minutes',b.minutes) order by seq)
    from jsonb_array_elements(r->'bids') with ordinality f(item,seq) join moto.bids b on b.id=(item->>'id')::uuid
    where b.search_id=(r->>'id')::uuid),'[]'));
  end if;
  return r;
 elsif op='bid' then
  r:=moto.negotiation(op,data);
  update moto.bids set minutes=(data->>'minutes')::int where driver=u and search_id=(data->>'id')::uuid;
  return r;
 elsif op='offline' then
  delete from moto.bids b using moto.searches s where b.driver=u and s.id=b.search_id and s.state='open';
  return '{}';
 elsif op='earnings' then
  return (select jsonb_build_object('count',count(*),'gross',coalesce(sum(fare),0),'fees',coalesce(sum(fee),0),
  'today',coalesce(sum(fare-fee) filter(where (updated_at at time zone 'America/Lima')::date=(now() at time zone 'America/Lima')::date),0))
  from moto.rides where driver=u and status='completed');
 elsif op='history' then
  return coalesce((select jsonb_agg(t order by t.created_at desc,t.id) from (
   select id,pickup,destination,status,fare,fee,created_at from moto.rides where driver=u order by created_at desc,id
    limit 30 offset greatest(0,(data->>'offset')::int)) t),'[]');
 elsif op in ('recharge','bonuses','pending') then
  if not exists(select from moto.drivers where id=u and state='approved' and valid_until>=current_date) then raise insufficient_privilege;end if;
  if op='bonuses' then return coalesce((select jsonb_agg(b order by minimum desc) from moto.bonus_rules b where enabled),'[]');end if;
  if op='pending' then
   select * into strict v from moto.recharges where id=(data->>'ref')::uuid and driver=u;
  else
   n:=(data->>'cents')::int;
   perform 1 from moto.drivers where id=u for update;
   if (select count(*) from moto.recharges where driver=u and created_at>now()-interval '10 minutes')>=10 then raise exception 'Espera unos minutos';end if;
   select percent into k from moto.bonus_rules where enabled and minimum<=n order by minimum desc limit 1;
   insert into moto.recharges(driver,cents,bonus) values(u,n,n*coalesce(k,0)/100) returning * into v;
  end if;
  return to_jsonb(v);
 end if;
 return moto.negotiation(op,data);
end $$;
revoke all on function moto.workspace(text,jsonb) from public,anon;
grant execute on function moto.workspace(text,jsonb) to authenticated;
create or replace function public.moto_market(op text,data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select moto.workspace(op,data)$$;
