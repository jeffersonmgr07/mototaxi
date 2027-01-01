begin;
do $$
declare u uuid; p uuid:=gen_random_uuid();tag text; k int:=0; v jsonb; doc text; path text; docs jsonb:='{}';
begin
 insert into auth.users(id,email,email_confirmed_at) values(p,'check@example.invalid',now());
 insert into moto.contacts(id,given_name,surname,phone) values(p,'Test','User','+51910012340');
 foreach tag in array array['MDT001','MDT002','MDT003'] loop
  k:=k+1;u:=gen_random_uuid();
  perform set_config('request.jwt.claim.sub',u::text,true);
  insert into auth.users(id,email,email_confirmed_at) values(u,lower(tag)||'@example.invalid',now());
  insert into moto.trial_access(email,plate) values(lower(tag)||'@example.invalid',tag);
  insert into moto.contacts(id,given_name,surname,phone) values(u,'Test','Driver','+5191001234'||k);
  perform set_config('request.jwt.claim.sub',u::text,true);
  if k=1 then
   foreach doc in array array['vehicle','permit','insurance'] loop
    path:=u||'/'||doc||'/'||gen_random_uuid()||'.jpg';
    insert into storage.objects values('moto-evidence',path);
    docs:=docs||jsonb_build_object(doc,path);
   end loop;
  end if;
  set local role authenticated;
  begin perform public.moto_operations('{}');raise exception 'admin bypass';exception when insufficient_privilege then null;end;
  begin perform public.moto_fleet_map();raise exception 'fleet bypass';exception when insufficient_privilege then null;end;
  if k=1 then
   assert public.moto_request_phone_review();
   assert not public.moto_request_phone_review();
   perform public.moto_market('safety_help','{"description":"Caso simulado"}');
   assert public.moto_market('notices')#>>'{0,state}'='Pendiente';
   perform public.moto_market('change_submit',jsonb_build_object('reason','Renovación','plate','NEW987','vehicle','{"brand":"Bajaj","model":"Torito","color":"Rojo","year":"2024"}'::jsonb,'docs',docs));
   assert public.moto_market('my_vehicle')->>'change'='En revisión';
   assert public.moto_market('my_vehicle')->>'plate'='MDT001';
  end if;
  perform public.moto_market('presence','{"lat":-12.2301,"lon":-76.8601,"age":1}');
  assert public.moto_market('my_vehicle')->>'state'='pilot';
  if k<3 and (clock_timestamp() at time zone 'America/Lima')::date between date '2026-12-31' and date '2027-01-01' then
   assert public.moto_market('live_order','{"cents":200}')->>'cents'='200';
  else
   begin perform public.moto_market('live_order','{"cents":200}');raise exception 'trial';exception when insufficient_privilege then null;end;
  end if;
  begin perform public.moto_market('live_order','{"cents":201}');raise exception 'amount';exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claim.sub',p::text,true);
  v:=public.moto_market('nearby','{"lat":-12.23,"lon":-76.86}');
  assert jsonb_array_length(v->'vehicles')=k;
  assert v#>>'{vehicles,0,color}' in ('negro','blanco');
  reset role;
 end loop;
end$$;
rollback;
begin;
do $$
declare u uuid:=gen_random_uuid();a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();proof text:=repeat('1',64);
begin
 assert not has_function_privilege('authenticated','public.moto_phone_code(uuid,uuid,text,text,text)','execute');
 insert into auth.users(id,email,email_confirmed_at) values(u,'otp@example.invalid',now());
 insert into moto.contacts(id,given_name,surname,phone) values(u,'Test','Phone','+51910012640');
 assert public.moto_phone_code(u,a,'send','sms',proof)?'phone';
 assert public.moto_phone_code(u,b,'send','sms',proof)='{}';
 for n in 1..5 loop assert public.moto_phone_code(u,a,'check',null,repeat('2',64))='{}';end loop;
 assert public.moto_phone_code(u,a,'check',null,proof)='{}';
 update moto.phone_attempts set created_at=now()-interval '61 seconds' where owner_id=u;
 assert public.moto_phone_code(u,b,'send','whatsapp',proof)?'phone';
 update moto.phone_attempts set created_at=now()-interval '5 minutes' where owner_id=u;
 assert public.moto_phone_code(u,b,'check',null,proof)='{}';
 b:=gen_random_uuid();
 assert public.moto_phone_code(u,b,'send','whatsapp',proof)?'phone';
 assert public.moto_phone_code(u,b,'check',null,proof)?'verified';
 assert public.moto_phone_code(u,b,'check',null,proof)='{}';
end$$;
rollback;
