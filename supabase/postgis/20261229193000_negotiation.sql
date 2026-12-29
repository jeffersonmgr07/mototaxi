-- Extend only the new negotiation operations. Keep existing mobile clients compatible.
alter table moto.searches add column share_labels boolean not null default false,
 add column cancel_reason text;
create function moto.negotiation(op text,data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb; q moto.searches; cfg moto.market_settings; n int;
begin
 if op not in ('post','options','requests','raise','decline','cancel_search') then
  return moto.market(op,data);
 end if;
 if not moto.confirmed() or not exists(select from moto.testers where id=u) then raise insufficient_privilege;end if;
 select * into strict cfg from moto.market_settings;
 if op='post' then
  result:=moto.market('publish',data);
  update moto.searches set share_labels=true where id=(result->>'id')::uuid and owner_id=u;
  return result;
 elsif op='requests' then
  result:=moto.market('feed',data);
  return coalesce((select jsonb_agg(item||case when s.share_labels then jsonb_build_object(
   'from_label',regexp_replace(s.pickup,' [(][-0-9.]+, [-0-9.]+[)]$',''),
   'to_label',regexp_replace(s.destination,' [(][-0-9.]+, [-0-9.]+[)]$',''))
   else '{}'::jsonb end order by seq)
   from jsonb_array_elements(result) with ordinality as f(item,seq)
   join moto.searches s on s.id=(item->>'id')::uuid),'[]');
 elsif op='options' then
  result:=moto.market('mine',data);
  if not result?'id' then return result;end if;
  return result||jsonb_build_object('maximum',floor((result->>'suggested')::int*(100+cfg.up_pct)/5000.0)*50,
   'duration',cfg.search_sec,'bid_duration',cfg.bid_sec,'bids',coalesce((
    select jsonb_agg(item||jsonb_build_object(
      'stars',(select round(avg(stars),2) from moto.ratings where recipient=b.driver and for_driver),
      'trips',(select count(*) from moto.rides where driver=b.driver and status='completed')
    ) order by seq) from jsonb_array_elements(result->'bids') with ordinality as f(item,seq)
    join moto.bids b on b.id=(item->>'id')::uuid and b.search_id=(result->>'id')::uuid),'[]'));
 end if;
 select * into q from moto.searches where id=(data->>'id')::uuid and owner_id=u and state='open' for update;
 if not found then raise insufficient_privilege;end if;
 if op='cancel_search' then
  if data->>'reason' not in ('distance','price','accident','route','empty','other','skip') then raise insufficient_privilege;end if;
  update moto.searches set state='closed',cancel_reason=data->>'reason' where id=q.id;
 elsif op='decline' then
  delete from moto.bids where search_id=q.id and id=(data->>'bid')::uuid;
 elsif op='raise' then
  n:=(data->>'price')::int;
  if q.expires<=clock_timestamp() or n is null or n<=q.offer or n%50<>0 or n>floor(q.suggested*(100+cfg.up_pct)/5000.0)*50 then
   raise exception 'Oferta vencida o fuera de rango';
  end if;
  delete from moto.bids where search_id=q.id and price<n;
  update moto.searches set offer=n where id=q.id;
 end if;
 return '{}';
end $$;
revoke all on function moto.negotiation(text,jsonb) from public,anon,authenticated;
grant execute on function moto.negotiation(text,jsonb) to authenticated;
create or replace function public.moto_market(op text,data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select moto.negotiation(op,data)$$;
