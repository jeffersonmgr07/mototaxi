begin;
do $$
declare p uuid:=gen_random_uuid(); drivers uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
 d uuid; n int; i int:=0; k uuid; link uuid; old uuid; s uuid; rows jsonb; bids jsonb; v jsonb;
begin
 foreach d in array array_append(drivers,p) loop
  i:=i+1;
  perform set_config('request.jwt.claim.sub',d::text,true);
  insert into auth.users(id,email,email_confirmed_at) values(d,'mock'||i||'@example.invalid',now());
  insert into moto.contacts(id,given_name,surname,phone,verification,method,verified_at) values(d,'Test','Group','+5190000012'||i,'verified','manual',now());
  insert into moto.preferences(id,city,share) values(d,'Lima',true);
  perform moto.enroll(d);
  if d=p then continue;end if;
  insert into moto.drivers(id,plate) values(d,'ABC00'||i);
  perform moto.verify_driver(d,gen_random_uuid(),current_date+2);
  insert into moto.filesets(id,plate,vehicle,state) values(d,'ABC00'||i,'{}','approved');
  insert into moto.units values(d,'ABC00'||i,'Torito',3,'{}','{}',true,d,now());
  perform set_config('request.jwt.claim.sub',d::text,true);
  perform public.moto_market('claim');
 end loop;
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',drivers[1]::text,true);
 k:=public.moto_market('live_order','{"cents":1000}')->>'id';
 begin perform public.moto_credit_live(k,1000,'123');raise exception 'ACL';exception when insufficient_privilege then null;end;
 reset role;
 set local role service_role;
 assert not public.moto_credit_live(k,1100,'123');
 assert public.moto_credit_live(k,1000,'123');
 assert public.moto_credit_live(k,1000,'123');
 reset role;
 assert (select count(*) from moto.entries where identity_ref=k)=1;
 set local role authenticated;
 foreach n in array array[5,8] loop
  perform set_config('request.jwt.claim.sub',p::text,true);
  s:=public.moto_market('post',jsonb_build_object('pickup','A (-12.23000, -76.86000)','destination','B (-12.24000, -76.85000)','riders',n,'price',300))->>'id';
  foreach d in array drivers[1:(n+2)/3] loop
   perform set_config('request.jwt.claim.sub',d::text,true);
   assert jsonb_array_length(public.moto_market('requests','{"near":true,"expand":true,"lat":-12.23,"lon":-76.86}'))=1;
   perform public.moto_market('bid',jsonb_build_object('id',s,'price',300));
  end loop;
  perform set_config('request.jwt.claim.sub',p::text,true);
  select jsonb_agg(b->>'id') into bids from jsonb_array_elements(public.moto_market('options')->'bids') b;
  perform public.moto_market('confirm',jsonb_build_object('id',s,'bids',bids));
  rows:=public.moto_market('tracking');
  assert jsonb_array_length(rows)=(n+2)/3;
  assert (select sum((j->>'riders')::int) from jsonb_array_elements(rows) j)=n;
  for v in select * from jsonb_array_elements(rows) loop
   k:=v->>'ride';
   assert public.moto_market('details',v)?'phone';
   old:=public.moto_market('share',v)->>'token';
   perform public.moto_market('unshare',v);
   assert public.moto_follow(old)='{}'::jsonb;
   link:=public.moto_market('share',v)->>'token';
   perform set_config('request.jwt.claim.sub',drivers[right(v->>'plate',1)::int]::text,true);
   assert public.moto_market('details',v)?'phone';
   perform public.moto_market('gps',jsonb_build_object('ride',k,'lat',-12.23,'lon',-76.86,'accuracy',10));
   assert public.moto_follow(link)->'fix'->>'lat' is not null;
   perform public.mototaxi('arrive',k);
   perform public.moto_market('depart',v);
   perform public.mototaxi('finish',k);
   assert public.moto_follow(link)='{}'::jsonb;
   perform set_config('request.jwt.claim.sub',p::text,true);
   if jsonb_array_length(public.moto_market('tracking'))>0 then assert public.mototaxi('view')->>'status'='accepted';end if;
  end loop;
  assert public.moto_market('tracking')='[]'::jsonb;
 end loop;
end$$;
select '5 + 8 riders, phone, links and credit OK';
rollback;
