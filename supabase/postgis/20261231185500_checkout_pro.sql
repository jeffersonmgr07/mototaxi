-- Checkout Pro preferences are created only after live_order checks driver, plate, time and amount.
alter table moto.live_orders add column mp_preference text unique check(mp_preference ~ '^[0-9]{1,20}-[a-f0-9-]{36}$'),
 add constraint one_checkout_type check(mp_order_id is null or mp_preference is null);
create function public.moto_bind_preference(ref uuid,preference text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update moto.live_orders set mp_preference=preference
 where id=ref and payment_id is null and mp_order_id is null and preference is not null
  and (mp_preference is null or mp_preference=preference);
 return found;
end$$;
create function public.moto_credit_preference(ref uuid,preference text,paid int,provider_payment text) returns boolean
language plpgsql security definer set search_path='' as $$
declare v moto.live_orders;
begin
 if (provider_payment ~ '^[1-9][0-9]{0,19}$') is not true then return false;end if;
 select * into v from moto.live_orders where id=ref and cents=paid and mp_preference=preference and mp_order_id is null for update;
 if not found then return false;end if;
 if v.payment_id is not null then return v.payment_id=provider_payment;end if;
 update moto.live_orders set payment_id=provider_payment,paid_at=now() where id=v.id;
 insert into moto.entries(driver,event,identity_ref,promo,held) values(v.driver,'mp_recharge',v.id,v.cents+v.bonus,0);
 return true;
end$$;
revoke all on function public.moto_bind_preference(uuid,text),public.moto_credit_preference(uuid,text,int,text) from public,anon,authenticated;
grant execute on function public.moto_bind_preference(uuid,text),public.moto_credit_preference(uuid,text,int,text) to service_role;
