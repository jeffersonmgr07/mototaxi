do $$
begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
  revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
 end if;
end $$;
-- Keep private data closed even if future grants are broadened.
alter table moto.testers enable row level security;
alter table moto.drivers enable row level security;
alter table moto.rides enable row level security;
alter table moto.entries enable row level security;
alter table moto.audit enable row level security;
create index rides_passenger_history on moto.rides(passenger,updated_at desc);
create index rides_driver_history on moto.rides(driver,updated_at desc);
