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
  insert into moto.preferences(id,city,share,yape,plin) values(d,'Lima',true,'911111111','922222222');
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
 begin perform public.moto_credit_live(k,1000,'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3');raise exception 'ACL';exception when insufficient_privilege then null;end;
 reset role;
 set local role service_role;
 assert public.moto_bind_order(k,'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3');
 assert not public.moto_bind_order(k,'ORD01JQ4S4KY8HWQ6NA5PXB65B3D4');
 assert not public.moto_credit_live(k,1000,'invalid');
 assert not public.moto_credit_live(k,1100,'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3');
 assert public.moto_credit_live(k,1000,'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3');
 assert public.moto_credit_live(k,1000,'ORD01JQ4S4KY8HWQ6NA5PXB65B3D3');
 reset role;
 assert (select count(*) from moto.entries where identity_ref=k)=1;
 set local role authenticated;
 k:=public.moto_market('live_order','{"cents":1000}')->>'id';
 assert not has_function_privilege('authenticated','public.moto_credit_preference(uuid,text,int,text)','execute');
 reset role;
 set local role service_role;
 assert public.moto_bind_preference(k,'12-'||k);
 assert not public.moto_credit_preference(k,'13-'||k,1000,'12345');
 assert not public.moto_credit_preference(k,'12-'||k,200,'12345');
 assert public.moto_credit_preference(k,'12-'||k,1000,'12345');
 assert public.moto_credit_preference(k,'12-'||k,1000,'12345');
 assert not public.moto_credit_preference(k,'12-'||k,1000,'12346');
 reset role;
 assert (select count(*) from moto.entries where identity_ref=k)=1;
 set local role authenticated;
 foreach n in array array[5,8,6] loop
  perform set_config('request.jwt.claim.sub',p::text,true);
  s:=public.moto_market('post',jsonb_build_object('pickup','A (-12.23000, -76.86000)','destination','B (-12.24000, -76.85000)','riders',n,'price',300))->>'id';
  perform public.moto_market('auto_offer',jsonb_build_object('id',s,'enabled',true,'price',300));
  assert public.moto_market('options')->>'automatic'='true';
  foreach d in array drivers[1:(n+2)/3] loop
   perform set_config('request.jwt.claim.sub',d::text,true);
   assert jsonb_array_length(public.moto_market('requests','{"near":true,"expand":true,"lat":-12.23,"lon":-76.86}'))=1;
   for i in 1..2 loop
    perform public.moto_market('presence',jsonb_build_object('viewing',s,'near',true,'expand',true,'lat',-12.23,'lon',-76.86,'age',100));
   end loop;
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert public.moto_market('options')->>'viewers'='1';
   v:=public.moto_market('nearby','{"lat":-12.23,"lon":-76.86}');
   assert jsonb_array_length(v->'vehicles')>0;
   assert not exists(select from jsonb_array_elements(v->'vehicles') e where e-array['lat','lon','color','remaining']<>'{}'::jsonb);
   perform set_config('request.jwt.claim.sub',d::text,true);
   perform public.moto_market('bid',jsonb_build_object('id',s,'price',300));
  end loop;
  perform set_config('request.jwt.claim.sub',p::text,true);
  assert public.moto_market('options')->>'viewers'='0';
  select jsonb_agg(b->>'id') into bids from jsonb_array_elements(public.moto_market('options')->'bids') b;
  for i in 0..jsonb_array_length(bids)-1 loop
   for j in 1..2 loop
    perform public.moto_market('confirm',jsonb_build_object('id',s,'bids',jsonb_build_array(bids->i)));
   end loop;
   assert jsonb_array_length(public.moto_market('tracking'))=i+1;
   if i=0 then
    reset role;
    update moto.searches set expires=now()-interval '1 second' where id=s;
    set local role authenticated;
    assert public.moto_market('options')->>'covered'='3';
    perform public.moto_market('renew',jsonb_build_object('id',s));
    assert public.moto_market('options')->>'assigned'='1';
   end if;
  end loop;
  rows:=public.moto_market('tracking');
  if n=5 then assert public.moto_market('nearby','{"lat":-12.23,"lon":-76.86}')->'vehicles'='[]'::jsonb;end if;
  assert jsonb_array_length(rows)=(n+2)/3;
  assert (select sum((j->>'riders')::int) from jsonb_array_elements(rows) j)=n;
  if n=6 then
   v:=rows->0;
   perform public.moto_market('cancel_unit',v||'{"reason":"Cambio de destino"}');
   assert jsonb_array_length(public.moto_market('tracking'))=1;
   perform set_config('request.jwt.claim.sub',drivers[right(v->>'plate',1)::int]::text,true);
   assert public.moto_market('cancellations')->>'ride'=v->>'ride';
   perform public.moto_market('ack_cancel',v);
   assert public.moto_market('cancellations')='{}'::jsonb;
   perform set_config('request.jwt.claim.sub',p::text,true);
   perform public.moto_market('cancel_group',v||'{"reason":"Ya no necesito el servicio"}');
   assert public.moto_market('tracking')='[]'::jsonb;
   reset role;
   assert (select count(*) from moto.rides where search_id=s and cancel_note is not null and cancelled_by=p)=2;
   assert (select sum(held) from moto.entries where driver=any(drivers))=0;
   set local role authenticated;
   continue;
  end if;
  for v in select * from jsonb_array_elements(rows) loop
   k:=v->>'ride';
   assert public.moto_market('details',v)?'phone';
   assert not public.moto_market('details',v)?'yape';
   assert not public.moto_service('contact',v)?'plin';
   assert (v->>'unit_no')::integer>=1;
   old:=public.moto_market('share',v)->>'token';
   perform public.moto_market('unshare',v);
   assert public.moto_follow(old)='{}'::jsonb;
   link:=public.moto_market('share',v)->>'token';
   perform set_config('request.jwt.claim.sub',drivers[right(v->>'plate',1)::int]::text,true);
   assert public.moto_market('details',v)?'phone';
   perform public.moto_market('gps',jsonb_build_object('ride',k,'lat',-12.23,'lon',-76.86,'accuracy',10));
   assert public.moto_follow(link)->'fix'->>'lat' is not null;
   perform public.mototaxi('arrive',k);
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert not public.moto_market('details',v)?'yape';
   perform set_config('request.jwt.claim.sub',drivers[right(v->>'plate',1)::int]::text,true);
   perform public.moto_market('depart',v);
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert public.moto_market('details',v)->>'yape'='911111111';
   perform set_config('request.jwt.claim.sub',drivers[right(v->>'plate',1)::int]::text,true);
   perform public.mototaxi('finish',k);
   assert public.moto_market('rating_info',v)->>'name'='Test';
   assert not public.moto_market('rating_info',v)?'phone';
   assert (public.moto_market('income','{"period":"today"}')->>'count')::int>=1;
   perform public.moto_market('report',jsonb_build_object('ride',k,'kind','found','category','Objeto','description','Llaves'));
   assert jsonb_array_length(public.moto_market('history'))>0;
   assert public.moto_follow(link)='{}'::jsonb;
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert public.moto_market('recover',v)='{}'::jsonb;
   perform set_config('request.jwt.claim.sub',drivers[right(v->>'plate',1)::int]::text,true);
   perform public.moto_market('recover_opt','{"allow":true}');
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert public.moto_market('recover',v)?'phone';
   perform set_config('request.jwt.claim.sub',drivers[right(v->>'plate',1)::int]::text,true);
   perform public.moto_market('recover_opt','{"allow":false}');
   perform set_config('request.jwt.claim.sub',p::text,true);
   assert public.moto_market('recover',v)='{}'::jsonb;
   perform public.moto_market('report',jsonb_build_object('ride',k,'kind','lost','category','Objeto','description','Llaves'));
   begin perform public.moto_market('report',jsonb_build_object('ride',k,'kind','found','category','Objeto','description','Llaves'));raise exception 'wrong role';exception when insufficient_privilege then null;end;
   assert public.moto_market('rating_info',v)#>>'{unit,plate}'=v->>'plate';
   assert jsonb_array_length(public.moto_market('notices'))>0;
   perform public.moto_market('report',jsonb_build_object('ride',k,'kind','incident','category','Otros','description','Prueba'));
   assert jsonb_array_length(public.moto_market('my_history'))>0;
   reset role;
   update moto.rides set updated_at=now()-interval '24 hours' where id=k;
   set local role authenticated;
   begin
    perform public.moto_market('report',jsonb_build_object('ride',k,'kind','incident','category','Vencido','description','Prueba'));
    raise exception 'accepted expired incident' using errcode='22000';
   exception when raise_exception then assert sqlerrm='El plazo del reporte terminó'; end;
   if jsonb_array_length(public.moto_market('tracking'))>0 then assert public.mototaxi('view')->>'status'='accepted';end if;
  end loop;
  assert public.moto_market('tracking')='[]'::jsonb;
 end loop;
end$$;
select '5 + 8 riders, phone, links and credit OK';

-- Freeze only the isolated test database's income function, never the deployed version.
reset role;
do $$
declare d uuid; p uuid; summary jsonb; original text:=pg_get_functiondef('moto.income(uuid,jsonb)'::regprocedure);
begin
 select driver,passenger into strict d,p from moto.rides where status='completed' limit 1;
 update moto.rides set updated_at='2019-01-01' where driver=d and status='completed';
 execute replace(original,'now()', $t$timestamptz '2024-03-04 00:05-05'$t$);
 insert into moto.rides(driver,passenger,pickup,destination,status,updated_at)
 select d,p,'Origen','Destino','completed',t::timestamptz from unnest(array['2024-01-31 23:59-05','2024-02-01 00:00-05','2024-02-29 23:59-05','2024-03-01 00:00-05','2024-03-03 23:59-05','2024-03-04 00:00-05'])t;
 assert moto.income(d,'{"period":"last_month"}')->>'count'='2';
 assert moto.income(d,'{"period":"month"}')->>'count'='3';
 assert moto.income(d,'{"period":"last_week"}')->>'count'='3';
 assert moto.income(d,'{"period":"week"}')->>'count'='1';
 assert moto.income(d,'{"period":"yesterday"}')->>'count'='1';
 assert moto.income(d,'{"period":"today"}')->>'count'='1';
 execute replace(original,'now()', $t$timestamptz '2027-01-01 00:00-05'$t$);
 assert moto.income(d,'{"period":"today"}')->>'count'='0';
 insert into moto.rides(driver,passenger,pickup,destination,status,updated_at)
 select d,p,'Origen','Destino','completed','2026-12-31 23:59-05'::timestamptz from generate_series(1,31);
 summary:=moto.income(d,'{"period":"last_month","offset":30}');
 assert summary->>'count'='31' and jsonb_array_length(summary->'rows')=1;
 assert summary->>'gross'='9300' and summary->>'fees'='930';
end$$;
rollback;
