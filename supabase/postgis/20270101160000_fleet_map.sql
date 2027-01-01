-- Operational snapshot. Idle presence is rounded at collection. Never fall back to a previous ride.
create function moto_internal.fleet_map() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or moto.reviewer() is not true then raise insufficient_privilege; end if;
 return (with fleet as (
  select u.plate,u.model,u.seats,
   (u.enabled and d.state='approved' and d.plate=u.plate and d.valid_until>=(now() at time zone 'America/Lima')::date
    and c.state='active' and (f.id is not null or moto.trial(u.driver,u.plate))) is true as enabled,
   r.status as trip,
   case when r.id is null then p.seen_at else g.seen end as seen,
   case when r.id is null then p.lat else g.lat end as lat,
   case when r.id is null then p.lon else g.lon end as lon,
   case when r.id is null then least(o.ttl,interval '60 seconds') else interval '45 seconds' end as lifetime
  from moto.units u cross join moto.options_v2 o
  left join moto.drivers d on d.id=u.driver
  left join moto.contacts c on c.id=u.driver
  left join moto.filesets f on f.id=u.driver and f.state='approved' and f.plate=u.plate
  left join lateral (select id,status from moto.rides where driver=u.driver and status in ('accepted','arrived','started') order by updated_at desc limit 1) r on true
  left join moto.live_point g on g.ride=r.id
  left join moto.presence p on p.driver=u.driver where o.id
 ), current_fleet as (
  select *,enabled and seen>now()-lifetime and seen<=now() and lat between -90 and 90 and lon between -180 and 180 as fresh from fleet
 )
 select jsonb_build_object('at',now(),'units',coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
  'plate',plate,'model',model,'seats',seats,'trip',trip,
  'state',case when not enabled then 'disabled' when trip is not null then trip when fresh then 'available' when seen>now()-interval '10 minutes' then 'stale' else 'offline' end,
  'lat',case when fresh then lat end,'lon',case when fresh then lon end,
  'age',case when fresh then floor(extract(epoch from now()-seen)) end,
  'remaining',case when fresh then floor(extract(epoch from seen+lifetime-now())) end
 )) order by plate),'[]'::jsonb)) from current_fleet);
end$$;
create function public.moto_fleet_map() returns jsonb language sql stable security invoker set search_path='' as $$
 select moto_internal.fleet_map()
$$;
revoke all on function public.moto_fleet_map(),moto_internal.fleet_map() from public,anon,authenticated;
grant execute on function public.moto_fleet_map(),moto_internal.fleet_map() to authenticated;
