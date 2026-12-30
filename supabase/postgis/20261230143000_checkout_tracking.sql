-- An active unit takes priority over one that just finished in the same group.
do $$
declare def text:=pg_get_functiondef('moto.pilot_internal(text,uuid,text,text)'::regprocedure);
begin
 if position('order by updated_at desc,id' in def)=0 then raise exception 'Review trip ordering';end if;
 execute replace(def,'order by updated_at desc,id','order by (status not in (''cancelled'',''completed'')) desc,updated_at desc,id');
end$$;

-- Existing permissions covered only verified numbers before departure.
-- New opt-in is bound to this exact number and only visible to an assigned peer.
alter table moto.preferences add column shared_number text;
create function moto.reset_number() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.phone<>new.phone then update moto.preferences set shared_number=null where id=new.id;end if;
 return new;
end$$;
revoke all on function moto.reset_number() from public,anon,authenticated;
create trigger phone_changed after update of phone on moto.contacts for each row execute function moto.reset_number();

-- Links reveal only a fresh vehicle position and expire on completion or revocation.
create table moto.vehicle_links(ride uuid primary key references moto.rides on delete cascade,
 token uuid unique not null default gen_random_uuid(), expires timestamptz not null);
alter table moto.vehicle_links enable row level security;
revoke all on moto.vehicle_links from public,anon,authenticated;
create function public.moto_follow(code uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('status',r.status,'fix',case when p.seen>now()-interval '45 seconds'
 then jsonb_build_object('lat',p.lat,'lon',p.lon,'seen',p.seen) end)
 from moto.vehicle_links l join moto.rides r on r.id=l.ride left join moto.live_point p on p.ride=l.ride
 where l.token=code and l.expires>now() and r.status in ('accepted','arrived','started')),'{}'::jsonb)
$$;
revoke all on function public.moto_follow(uuid) from public;
grant execute on function public.moto_follow(uuid) to anon,authenticated;

-- Separate orders and reference IDs for live checkout. Keep the existing ledger immutable.
create table moto.live_orders(id uuid primary key default gen_random_uuid(),driver uuid not null references moto.drivers,
 cents int not null check(cents between 1000 and 50000),bonus int not null check(bonus between 0 and cents),
 payment_id text unique,created_at timestamptz not null default now(),paid_at timestamptz);
create index live_by_driver on moto.live_orders(driver,created_at desc);
alter table moto.live_orders enable row level security;
revoke all on moto.live_orders from public,anon,authenticated;
alter table moto.entries drop constraint entries_check,add constraint entries_check check(
 (event='welcome' and identity_ref is not null and ride is null and promo=1000 and held=0)
 or (event in ('sandbox_recharge','mp_recharge') and identity_ref is not null and ride is null and promo between 1000 and 100000 and held=0)
 or (ride is not null and identity_ref is null and
 ((event='hold' and promo=0 and held>0) or (event='release' and promo=0 and held<0)
 or (event='charge' and promo=held and held<0))));
create function public.moto_credit_live(ref uuid,paid int,payment_id text) returns boolean
language plpgsql security definer set search_path='' as $$
declare v moto.live_orders;
begin
 if payment_id is null or payment_id!~'^[0-9]+$' then raise insufficient_privilege;end if;
 select * into v from moto.live_orders o where o.id=ref and o.cents=paid for update;
 if not found then return false;end if;
 if v.payment_id is not null then return v.payment_id=payment_id;end if;
 update moto.live_orders set payment_id=$3,paid_at=now() where id=ref;
 insert into moto.entries(driver,event,identity_ref,promo,held) values(v.driver,'mp_recharge',ref,v.cents+v.bonus,0);
 return true;
end$$;
revoke all on function public.moto_credit_live(uuid,int,text) from public,anon,authenticated;
grant execute on function public.moto_credit_live(uuid,int,text) to service_role;

create function moto.launch(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r moto.rides; v jsonb; l moto.vehicle_links; ord moto.live_orders; n int; rate int;
begin
 if op='profile' then
  v:=moto.experience(op,data);
  update moto.preferences set shared_number=case when share and data->>'share_active'='true' then (select phone from moto.contacts where id=u) end where id=u;
  return v;
 end if;
 if op not in ('share','unshare','details','live_order','live_status') then return moto.experience(op,data);end if;
 if u is null or not moto.confirmed() then raise insufficient_privilege;end if;
 if op in ('live_order','live_status') then
  if not moto.driver_access(false) then raise insufficient_privilege;end if;
  if op='live_status' then
   select * into strict ord from moto.live_orders where driver=u and id=(data->>'ref')::uuid;
  else
   perform 1 from moto.drivers d join moto.filesets f on f.id=d.id and f.plate=d.plate join moto.units a on a.driver=d.id and a.plate=d.plate
    where d.id=u and d.state='approved' and f.state='approved' and a.enabled and d.valid_until>=current_date and not moto.trial(u,d.plate) for update of d;
   if not found then raise insufficient_privilege;end if;
   if (select count(*) from moto.live_orders where driver=u and created_at>now()-interval '10 minutes')>=10 then raise exception 'Espera unos minutos';end if;
   n:=(data->>'cents')::int;
   select percent into rate from moto.bonus_rules where enabled and minimum<=n order by minimum desc limit 1;
   insert into moto.live_orders(driver,cents,bonus) values(u,n,n*coalesce(rate,0)/100) returning * into ord;
  end if;
  return to_jsonb(ord);
 end if;
 select * into strict r from moto.rides where id=(data->>'ride')::uuid and u in(passenger,driver) and status in ('accepted','arrived','started') for update;
 if op='details' then
  v:=moto.experience(op,data);
  return v||coalesce((select jsonb_strip_nulls(jsonb_build_object(
     'phone',case when p.share and p.shared_number=c.phone and c.verification<>'rejected'
       and not exists(select from moto.contacts x where x.phone=c.phone and x.id<>c.id and x.verification='verified') then c.phone end,
     'phone_pending',p.share and c.verification<>'verified'))
    from moto.contacts c join moto.preferences p using(id) where c.id=case when u=r.passenger then r.driver else r.passenger end and c.state='active'),'{}')
    ||jsonb_build_object('sharing',u=r.passenger and exists(select from moto.vehicle_links where ride=r.id and expires>now()));
 end if;
 if r.passenger<>u then raise insufficient_privilege;end if;
 delete from moto.vehicle_links where ride=r.id and (op='unshare' or expires<=now());
 if op='unshare' then return '{}';end if;
 insert into moto.vehicle_links(ride,expires) values(r.id,now()+interval '3 hours') on conflict do nothing;
 select * into strict l from moto.vehicle_links where ride=r.id;
 return jsonb_build_object('token',l.token);
end$$;
revoke all on function moto.launch(text,jsonb) from public,anon;
grant execute on function moto.launch(text,jsonb) to authenticated;
create or replace function public.moto_market(op text,data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select moto.launch(op,data)$$;
