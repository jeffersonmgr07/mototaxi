-- Local simulated Storage catalogue only. Never seed the hosted Storage system tables.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','a@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000002','b@example.invalid',now());
update public.profiles set role='admin' where user_id='10000000-0000-4000-8000-000000000002';
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant insert,select on storage.objects to authenticated;
set local role authenticated;
do $$
declare u uuid:='10000000-0000-4000-8000-000000000001'; a text:='10000000-0000-4000-8000-000000000002';
k text; path text; docs jsonb:='{}'; j jsonb;
begin
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.moto_account('save','{"first":"Ana","last":"Test","accept":true,"phone":"+51900000001"}');
 begin insert into storage.objects values('moto-evidence',a||'/identity/'||gen_random_uuid()||'.jpg');
 raise exception 'foreign upload';exception when insufficient_privilege then null;end;
 foreach k in array array['identity','license','portrait','vehicle','insurance','permit'] loop
  path:=u||'/'||k||'/'||gen_random_uuid()||'.jpg';
  insert into storage.objects values('moto-evidence',path);
  docs:=docs||jsonb_build_object(k,path);
 end loop;
 j:=public.moto_account('submit',jsonb_build_object('plate','ABC123','vehicle','{"brand":"Test","model":"Test","document":"TEST0001","license":"Test","color":"Azul"}'::jsonb,'docs',docs));
 assert j#>>'{file,state}'='pending_review';
 perform set_config('request.jwt.claim.sub',a,true);
 assert (select count(*)=0 from storage.objects);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'aal','aal2')::text,true);
 assert (select count(*)=6 from storage.objects);
 perform public.moto_review('verified',u,'test only');
 perform public.moto_review('approved',u,'test only',current_date+1);
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert public.mototaxi('view')->>'available'='1000';
end $$;
reset role;
select count(*) as mock_documents from storage.objects;
rollback;
