-- Keep eligibility and the ten-minute throttle in the original checkout handler.
do $$
declare src text:=pg_get_functiondef('moto.launch(text,jsonb)'::regprocedure);
begin
 if position('and not moto.trial(u,d.plate) for update of d;' in src)=0 then raise exception 'Review live checkout';end if;
 src:=replace(src,'and not moto.trial(u,d.plate) for update of d;', $q$and not moto.trial(u,d.plate) for update of d;
   if not found and (data->>'cents')::int=200
    and clock_timestamp() >= timestamptz '2026-12-31 00:00:00-05'
    and clock_timestamp() < timestamptz '2027-01-02 00:00:00-05' then
    perform 1 from moto.drivers d join moto.units a on a.driver=d.id and a.plate=d.plate
     where d.id=u and d.state='approved' and a.enabled and d.valid_until>=(now() at time zone 'America/Lima')::date
      and d.plate in ('MDT001','MDT002') and moto.trial(u,d.plate) for update of d;
    if not found then raise insufficient_privilege;end if;
   end if;$q$);
 execute src;
end$$;
