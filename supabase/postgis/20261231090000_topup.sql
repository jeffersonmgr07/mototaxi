-- Preserve earlier discounted orders. Creation time, not payment time, determines eligibility.
alter table moto.live_orders drop constraint live_orders_cents_check,
 add constraint live_orders_cents_check check(cents between
 case when (created_at at time zone 'America/Lima')::date between date '2026-12-30' and date '2027-01-01'
 then 200 else 1000 end and 50000);
