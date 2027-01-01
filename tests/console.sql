begin;
do $$
declare u uuid:=gen_random_uuid(); mobile uuid:=gen_random_uuid(); desktop uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email,email_confirmed_at) values(u,'console@example.invalid',now());
 insert into auth.sessions values(mobile,u,now()),(desktop,u,now());
 insert into moto.app_session values(u,mobile,now());
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',desktop,'aal','aal1')::text,true);
 assert public.moto_console_access()->>'staff'='false';
 update public.profiles set role='admin' where user_id=u;
 assert public.moto_console_access()='{"staff":true,"admin":false}'::jsonb;
 begin perform public.moto_fleet_map();raise exception 'missing MFA';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',desktop,'aal','aal2')::text,true);
 assert public.moto_console_access()->>'admin'='true';
 assert not moto.confirmed();
 perform public.moto_fleet_map();
 perform public.moto_fleet('list','{}');
 perform public.moto_market('stats');
 perform public.moto_market('cases');
 assert (select sid=mobile from moto.app_session where owner_id=u);
 delete from auth.sessions where id=desktop;
 assert not moto.reviewer();
end$$;
rollback;
