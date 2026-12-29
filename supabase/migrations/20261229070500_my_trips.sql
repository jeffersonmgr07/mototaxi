-- No PIN, user IDs or contact details in history.
create function moto.my_trips() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(t order by t.created_at desc),'[]'::jsonb) from (
 select pickup,destination,fare,status,created_at,passenger=auth.uid() as passenger
 from moto.rides where moto.confirmed() and auth.uid() in (passenger,driver)
 order by created_at desc limit 30
 ) t
$$;
create function public.moto_my_trips() returns jsonb language sql stable security invoker set search_path='' as $$
 select moto.my_trips()
$$;
revoke all on function public.moto_my_trips(),moto.my_trips() from public,anon;
grant execute on function public.moto_my_trips(),moto.my_trips() to authenticated;
