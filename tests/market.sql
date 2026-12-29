begin;
insert into auth.users(id,phone,phone_confirmed_at,raw_user_meta_data) values
 ('00000000-0000-4000-8000-000000000001','51900000001',now(),'{"role":"admin"}'),
 ('00000000-0000-4000-8000-000000000002','51900000002',now(),'{}'),
 ('00000000-0000-4000-8000-000000000003','51900000003',now(),'{}');
insert into moto.testers select user_id from public.profiles where user_id::text like '00000000-0000-4000-8000-00000000000_';
do $$
declare
 p uuid:='00000000-0000-4000-8000-000000000001';
 d uuid:='00000000-0000-4000-8000-000000000002';
 e uuid:='00000000-0000-4000-8000-000000000003';
 s uuid;t uuid;j jsonb;b uuid;c uuid;
begin
 perform set_config('request.jwt.claim.sub',p::text,true);
 insert into moto.contacts(id,given_name,surname,phone) select id,'Test','Mock','+'||phone from auth.users;
 foreach t in array array[d,e] loop
  insert into moto.drivers(id,plate) values(t,'MOCK0'||right(t::text,1));
  perform moto.verify_driver(t,gen_random_uuid(),current_date+1);
  insert into moto.filesets(id,plate,vehicle,state) values(t,'MOCK0'||right(t::text,1),'{}','approved');
  insert into moto.units values(t,'MOCK0'||right(t::text,1),'Torito',2,'{}','{}',true,t,now());
 end loop;
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',p::text,true);
 j:='{"pickup":"A (-12.23000, -76.86000)","destination":"B (-12.24000, -76.85000)","riders":4,"price":300}';
 assert public.moto_market('preview',j)->>'high'='450';
 s:=public.moto_market('publish',j)->>'id';
 j:=jsonb_build_object('id',s,'price',350);
 perform set_config('request.jwt.claim.sub',d::text,true);
 assert jsonb_array_length(public.moto_market('feed'))=1;
 perform public.moto_market('bid',j);
 perform set_config('request.jwt.claim.sub',p::text,true);
 b:=public.moto_market('mine')->'bids'->0->>'id';
 begin perform public.moto_market('confirm',j||jsonb_build_object('bids',array[b]));raise exception 'partial';
 exception when raise_exception then if sqlerrm<>'Faltan plazas u ofertas vigentes' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',e::text,true);
 perform public.moto_market('bid',j||'{"price":400}');
 perform set_config('request.jwt.claim.sub',p::text,true);
 c:=public.moto_market('mine')->'bids'->1->>'id';
 perform set_config('request.jwt.claim.sub',e::text,true);
 perform public.moto_market('bid',j||'{"price":450}');
 perform set_config('request.jwt.claim.sub',p::text,true);
 begin perform public.moto_market('confirm',j||jsonb_build_object('bids',array[b,c]));raise exception 'stale';
 exception when raise_exception then if sqlerrm<>'Faltan plazas u ofertas vigentes' then raise;end if;end;
 c:=public.moto_market('mine')->'bids'->1->>'id';
 reset role;
 update moto.bids set expires=now()-interval '1 minute' where id=c;
 set local role authenticated;
 begin perform public.moto_market('confirm',j||jsonb_build_object('bids',array[b,c]));raise exception 'expired';
 exception when raise_exception then if sqlerrm<>'Oferta no disponible' then raise;end if;end;
 reset role;
 update moto.bids set expires=now()+interval '1 minute' where id=c;
 set local role authenticated;
 perform public.moto_market('confirm',j||jsonb_build_object('bids',array[b,c]));
 assert jsonb_array_length(public.moto_market('tracking'))=2;
 perform set_config('request.jwt.claim.sub',d::text,true);
 t:=public.moto_market('tracking')->0->>'ride';
 j:=jsonb_build_object('ride',t,'lat',-12.23,'lon',-76.86,'accuracy',10);
 perform public.moto_market('gps',j);
 perform set_config('request.jwt.claim.sub',e::text,true);
 begin perform public.moto_market('gps',j);raise exception 'gps';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',p::text,true);
 assert public.moto_market('tracking')::text like '%-12.23%';
 perform public.mototaxi('cancel',t);
 assert jsonb_array_length(public.moto_market('tracking'))=1;
 reset role;
 assert not exists(select from moto.live_point);
 assert (select sum(held) from moto.entries)=45;
end $$;
select 'group + GPS OK' result;
rollback;
