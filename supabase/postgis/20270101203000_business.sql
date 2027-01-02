-- Amounts in cents, commission in basis points. Existing rides retain their rate.
create table moto.commercial(
 singleton boolean primary key check(singleton),bps int not null check(bps between 100 and 3000),
 gift int not null check(gift between 0 and 10000),revision int not null default 1
);
insert into moto.commercial(singleton,bps,gift) values(true,1000,1000);
create table moto.business_log(
 id bigint generated always as identity primary key, actor uuid not null default auth.uid(),
 ts timestamptz not null default now(), reason text not null check(length(trim(reason)) between 5 and 250),
 before_value jsonb not null,after_value jsonb not null
);
create trigger permanent_log before update or delete on moto.business_log for each row execute function moto.immutable();
alter table moto.commercial enable row level security;
alter table moto.business_log enable row level security;
revoke all on moto.commercial,moto.business_log from public,anon,authenticated;
alter table moto.rides drop constraint rides_bps_check,add constraint rides_bps_check check(bps between 100 and 3000);
create function moto_internal.set_rate() returns trigger language plpgsql security definer set search_path='' as $$
begin
 select bps into strict new.bps from moto.commercial where singleton;
 return new;
end$$;
revoke all on function moto_internal.set_rate() from public,anon,authenticated;
create trigger set_rate before insert on moto.rides for each row execute function moto_internal.set_rate();
alter table moto.entries drop constraint entries_check,add constraint entries_check check(
 (event='welcome' and identity_ref is not null and ride is null and promo between 1 and 10000 and held=0)
 or (event='sandbox_recharge' and identity_ref is not null and ride is null and promo between 1000 and 100000 and held=0)
 or (event='mp_recharge' and identity_ref is not null and ride is null and promo between 200 and 100000 and held=0)
 or (ride is not null and identity_ref is null and
 ((event='hold' and promo=0 and held>0) or (event='release' and promo=0 and held<0)
 or (event='charge' and promo=held and held<0))));

do $$
declare src text; updated text;
begin
 src:=pg_get_functiondef('moto.journey(text,jsonb)'::regprocedure);
 updated:=replace(src,$old$if op='welcome' then return '{"pending":true}';end if;
  insert into moto.entries(driver,event,identity_ref,promo,held) values(u,'welcome',d.identity_ref,1000,0);
  return '{"credited":1000}';$old$,$new$declare amount int;
  begin
   select gift into strict amount from moto.commercial where singleton;
   if amount=0 then return '{"pending":false,"paused":true}';end if;
   if op='welcome' then return jsonb_build_object('pending',true,'amount',amount);end if;
   if data ? 'expected' and (data->>'expected')::int is distinct from amount then return '{"changed":true}';end if;
   insert into moto.entries(driver,event,identity_ref,promo,held) values(u,'welcome',d.identity_ref,amount,0);
   return jsonb_build_object('credited',amount);
  end;$new$);
 if updated=src then raise exception 'Unexpected claim';end if;
 execute updated;
 src:=pg_get_functiondef('moto.market(text,jsonb)'::regprocedure);
 updated:=replace(src,'low:=ceil(q.suggested*0.08)*10;','low:=ceil(q.suggested::numeric*(100-cfg.down_pct)/1000)*10;');
 if updated=src then raise exception 'Unexpected discount';end if;
 -- Require revision and audit for all console edits.
 updated:=replace(updated,'if op=''settings'' then','if op=''settings'' then raise exception ''Use commercial console'';');
 execute updated;
end$$;
create function moto_internal.business_snapshot() returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('revision',c.revision,'bps',c.bps,'gift',c.gift,'search',s.search_sec,'bid',s.bid_sec,
  'discount',s.down_pct,'rules',coalesce((select jsonb_agg(b order by minimum) from moto.bonus_rules b),'[]'::jsonb))
 from moto.commercial c cross join moto.market_settings s where c.singleton and s.singleton
$$;
revoke all on function moto_internal.business_snapshot() from public,anon,authenticated;
create function moto_internal.business(data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare prior jsonb;cfg jsonb:=data->'config';rule jsonb;
begin
 if moto.reviewer() is not true then raise insufficient_privilege;end if;
 if cfg is not null then
  perform 1 from moto.commercial where singleton for update;
  prior:=moto_internal.business_snapshot();
  if prior->'revision' is distinct from cfg->'revision' then return '{"error":"changed"}';end if;
  if jsonb_typeof(cfg->'rules') is distinct from 'array' or jsonb_array_length(cfg->'rules')>12
   or (cfg->>'bid')::int>(cfg->>'search')::int then raise exception 'Invalid rules';end if;
  update moto.commercial set gift=(cfg->>'gift')::int,bps=(cfg->>'bps')::int,revision=revision+1 where singleton;
  update moto.market_settings set search_sec=(cfg->>'search')::int,bid_sec=(cfg->>'bid')::int,down_pct=(cfg->>'discount')::int where singleton;
  delete from moto.bonus_rules b where not exists (select from jsonb_array_elements(cfg->'rules') x where (x->>'minimum')::int=b.minimum);
  for rule in select value from jsonb_array_elements(cfg->'rules') loop
   if (rule->>'minimum')::int>50000 or (rule->>'percent')::int<1 then raise exception 'Invalid promotion';end if;
   insert into moto.bonus_rules(minimum,percent,enabled) values((rule->>'minimum')::int,(rule->>'percent')::int,(rule->>'enabled')::boolean) on conflict(minimum) do update set percent=excluded.percent,enabled=excluded.enabled;
  end loop;
  insert into moto.business_log(reason,before_value,after_value) values(trim(data->>'reason'),prior,moto_internal.business_snapshot());
 end if;
 return jsonb_build_object('config',moto_internal.business_snapshot(),'history',coalesce((select jsonb_agg(x) from
  (select l.ts,l.reason,p.display_name as actor,l.before_value,l.after_value from moto.business_log l left join public.profiles p on p.user_id=l.actor order by l.id desc limit 15)x),'[]'));
end$$;
create function public.moto_business(data jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select moto_internal.business(data)
$$;
revoke all on function public.moto_business(jsonb),moto_internal.business(jsonb) from public,anon,authenticated;
grant execute on function public.moto_business(jsonb),moto_internal.business(jsonb) to authenticated;

