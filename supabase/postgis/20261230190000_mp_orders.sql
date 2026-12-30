alter table moto.live_orders add column mp_order_id text unique
 check(mp_order_id ~ '^ORD[A-Z0-9]{20,50}$' and mp_order_id not like 'ORDTST%');

create function public.moto_bind_order(ref uuid, provider_id text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update moto.live_orders set mp_order_id=provider_id
 where id=ref and payment_id is null and provider_id is not null
 and (mp_order_id is null or mp_order_id=provider_id);
 return found;
end$$;
revoke all on function public.moto_bind_order(uuid,text) from public,anon,authenticated;
grant execute on function public.moto_bind_order(uuid,text) to service_role;

create or replace function public.moto_credit_live(ref uuid,paid int,payment_id text) returns boolean
language plpgsql security definer set search_path='' as $$
declare v moto.live_orders;
begin
 select * into v from moto.live_orders o where o.id=ref and o.cents=paid for update;
 if not found or v.mp_order_id is null or v.mp_order_id is distinct from $3 then return false;end if;
 if v.payment_id is not null then return v.payment_id=$3;end if;
 update moto.live_orders set payment_id=$3,paid_at=now() where id=ref;
 insert into moto.entries(driver,event,identity_ref,promo,held) values(v.driver,'mp_recharge',ref,v.cents+v.bonus,0);
 return true;
end$$;
revoke all on function public.moto_credit_live(uuid,int,text) from public,anon,authenticated;
grant execute on function public.moto_credit_live(uuid,int,text) to service_role;
