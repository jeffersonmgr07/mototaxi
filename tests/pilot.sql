begin;
do $$ begin
 begin insert into auth.users(id) values(gen_random_uuid()); raise exception 'phone missing';
 exception when check_violation then null; end;
end $$;
insert into auth.users(id,phone,phone_confirmed_at,raw_user_meta_data) values
 ('00000000-0000-4000-8000-000000000001','51900000001',now(),'{"role":"admin"}'),
 ('00000000-0000-4000-8000-000000000002','51900000002',now(),'{}'),
 ('00000000-0000-4000-8000-000000000003','51900000003',now(),'{}');
insert into moto.testers select user_id from public.profiles where user_id::text like '00000000-0000-4000-8000-00000000000_';
update auth.users set phone_confirmed_at=null where id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 begin perform public.mototaxi('view'); raise exception 'unverified user';
 exception when insufficient_privilege then if sqlerrm<>'Celular sin verificar' then raise; end if; end;
 begin perform moto.pilot_internal('view',null,'',''); raise exception 'bypass';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
update auth.users set phone_confirmed_at=now() where id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$
declare
 p uuid:='00000000-0000-4000-8000-000000000001';
 d uuid:='00000000-0000-4000-8000-000000000002';
 t uuid; j jsonb; code text;
begin
 perform set_config('request.jwt.claim.sub',p::text,true);
 assert (select count(*)=1 and min(role)='passenger' from public.profiles);
 begin update public.profiles set role='admin'; raise exception 'role writable'; exception when insufficient_privilege then null; end;
 begin perform 1 from moto.entries; raise exception 'ledger visible'; exception when insufficient_privilege then null; end;
 j:=public.mototaxi('request',null,'Paradero','Mercado'); t:=j->>'ride';
 perform set_config('request.jwt.claim.sub',d::text,true);
 perform public.mototaxi('apply',null,'TEST01');
 begin perform public.mototaxi('accept',t); raise exception 'unchecked'; exception when raise_exception then if sqlerrm<>'Conductor no habilitado' then raise; end if; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 perform public.mototaxi('apply',null,'TEST02');
 perform set_config('moto.test_trip',t::text,true);
end $$;
reset role;
select moto.verify_driver('00000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4000-8000-000000000001',current_date+1);
do $$ begin
 begin perform moto.verify_driver('00000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4000-8000-000000000001',current_date+1);
 raise exception 'duplicate identity'; exception when unique_violation then null; end;
end $$;
set local role authenticated;
do $$
declare p text:='00000000-0000-4000-8000-000000000001'; d text:='00000000-0000-4000-8000-000000000002';
 t uuid:=current_setting('moto.test_trip'); j jsonb; code text;
begin
 perform set_config('request.jwt.claim.sub',d,true);
 j:=public.mototaxi('accept',t);
 assert j->>'held'='30' and j->>'available'='970' and j->>'pin' is null;
 begin perform public.moto_service('rate',jsonb_build_object('ride',t,'stars',5));raise exception 'early';exception when insufficient_privilege then null;end;
 perform public.moto_service('profile','{"first":"Test","last":"Driver","phone":"+51900000002","city":"Lima","share":true,"accept":true,"yape":"900000002"}');
 assert public.moto_service('settings')->>'city'='Lima';
 perform set_config('request.jwt.claim.sub',p,true);
 j:=public.moto_service('contact',jsonb_build_object('ride',t));
 assert j->>'yape'='900000002' and not j?'phone';
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 begin perform public.moto_service('contact',jsonb_build_object('ride',t));raise exception 'outsider';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',d,true);
 j:=public.mototaxi('arrive',t);
 assert public.mototaxi('start',t,'bad')->>'remaining'='4';
 perform set_config('request.jwt.claim.sub',p,true);
 code:=public.mototaxi('view')->>'pin'; assert length(code)=6;
 perform set_config('request.jwt.claim.sub',d,true);
 assert public.mototaxi('start',t,code)->>'status'='started';
 perform public.mototaxi('finish',t);
 j:=public.mototaxi('finish',t); assert j->>'available'='970' and j->>'held'='0';
 perform set_config('request.jwt.claim.sub',p,true);
 assert jsonb_array_length(public.moto_service('pending'))=1;
 begin perform public.moto_service('contact',jsonb_build_object('ride',t));raise exception 'late';exception when insufficient_privilege then null;end;
 begin perform public.moto_service('rate',jsonb_build_object('ride',t,'stars',5,'note','test'));raise exception 'five';exception when check_violation then null;end;
 perform public.moto_service('rate',jsonb_build_object('ride',t,'stars',5,'badges',array['Buena conducción']));
 begin perform public.moto_service('rate',jsonb_build_object('ride',t,'stars',4));raise exception 'duplicate';exception when unique_violation then null;end;
 perform set_config('request.jwt.claim.sub',d,true);
 perform public.moto_service('rate',jsonb_build_object('ride',t,'stars',4,'badges',array['Buen pasajero']));
 assert public.moto_service('course')->>'count'='1';
 assert public.moto_service('pending')='[]';
 perform set_config('request.jwt.claim.sub',p,true);
 t:=public.mototaxi('request',null,'Paradero','Mercado')->>'ride';
 perform set_config('request.jwt.claim.sub',d,true);
 reset role;
 delete from moto.preferences where id=d::uuid;
 delete from moto.contacts where id=d::uuid;
 set local role authenticated;
 assert public.mototaxi('accept',t)->>'available'='940';
 perform public.mototaxi('cancel',t);
 assert public.mototaxi('cancel',t)->>'available'='970';
 assert jsonb_array_length(public.moto_my_trips())>=2;
 assert not ((public.moto_my_trips()->0) ? 'pin');
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 assert public.moto_my_trips()='[]'::jsonb;
end $$;
reset role;
select event,count(*) from moto.entries group by event;
rollback;
