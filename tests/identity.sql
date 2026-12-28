begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','a@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000002','b@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000003','c@example.invalid',null);
update public.profiles set role='admin' where user_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
declare u uuid:='10000000-0000-4000-8000-000000000001'; a text:='10000000-0000-4000-8000-000000000002'; j jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 begin perform public.moto_account();raise exception 'unconfirmed';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',u::text,true);
 j:=public.moto_account('save','{"first":"Ana","last":"Test","accept":true,"phone":"+51900000001","verification":"verified","state":"admin"}');
 assert j#>>'{contact,verification}'='pending' and j->>'staff'='false';
 begin perform public.moto_review('list');raise exception 'admin';exception when insufficient_privilege then null;end;
 perform public.moto_account('draft','{"plate":"TEST01","vehicle":{}}');
 begin perform public.moto_account('submit','{"plate":"TEST01","vehicle":{}}');raise exception 'empty';
 exception when raise_exception then if sqlerrm<>'Expediente incompleto' then raise; end if;end;
 perform set_config('request.jwt.claim.sub',a,true);
 assert public.moto_account()->>'contact' is null;
 begin perform public.moto_review('list');raise exception 'missing MFA';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'aal','aal2')::text,true);
 perform public.moto_review('verified',u,'prueba interna');
 perform public.moto_review('invite',u,'prueba interna');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'aal','aal1')::text,true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert public.moto_account()#>>'{contact,verification}'='verified';
 assert public.mototaxi('view')->>'available'='0';
 assert public.moto_account('save','{"first":"Ana","last":"Test","accept":true,"phone":"+51900000002"}')#>>'{contact,verification}'='changing';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'aal','aal2')::text,true);
 perform set_config('request.jwt.claim.sub',a,true);
 perform public.moto_review('suspended',u,'prueba interna');
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin perform public.mototaxi('view');raise exception 'suspended';exception when insufficient_privilege then null;end;
end $$;
reset role;
select count(*) as decisions from moto.reviews;
rollback;
