alter table moto.live_orders drop constraint live_orders_cents_check,
 add constraint live_orders_cents_check check(cents between
 case when (created_at at time zone 'America/Lima')::date=date '2026-12-30' then 200 else 1000 end and 50000);
alter table moto.entries drop constraint entries_check,add constraint entries_check check(
 (event='welcome' and identity_ref is not null and ride is null and promo=1000 and held=0)
 or (event='sandbox_recharge' and identity_ref is not null and ride is null and promo between 1000 and 100000 and held=0)
 or (event='mp_recharge' and identity_ref is not null and ride is null and promo between 200 and 100000 and held=0)
 or (ride is not null and identity_ref is null and
 ((event='hold' and promo=0 and held>0) or (event='release' and promo=0 and held<0)
 or (event='charge' and promo=held and held<0))));
