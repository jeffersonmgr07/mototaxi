alter table moto.rides add column accepted_bid uuid unique, add column unit_snapshot jsonb,
 add column cancelled_by uuid, add column cancel_note text, add column cancelled_at timestamptz, add column notified_at timestamptz;
create index group_units on moto.rides(search_id,driver);
create function moto.capture_unit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='accepted' and old.status='requested' then
  select jsonb_build_object('plate',v.plate,'model',v.model,'color',f.vehicle->>'color') into new.unit_snapshot
  from moto.units v left join moto.filesets f on v.driver=f.id where v.driver=new.driver;
 elsif new.status='cancelled' and old.status<>'cancelled' then
  new.cancelled_by:=auth.uid();new.cancelled_at:=clock_timestamp();
 end if;
 return new;
end$$;
revoke all on function moto.capture_unit() from public,anon,authenticated;
create trigger capture before update of status on moto.rides for each row execute function moto.capture_unit();
do $$
declare src text:=pg_get_functiondef('moto.market(text,jsonb)'::regprocedure);
begin
 src:=replace(src,'cnt:=cardinality(chosen);needed:=q.people;', $r$
 cnt:=cardinality(chosen);
 select q.people-coalesce(sum(riders),0) into needed from moto.rides where search_id=q.id and status<>'cancelled';
 $r$);
 src:=replace(src,'where u in(passenger,driver) and status','where u in(passenger,driver) and search_id is distinct from q.id and status');
 src:=replace(src,'set driver=b.driver,status=', 'set accepted_bid=b.id,driver=b.driver,status=');
 src:=replace(src,'cnt<>0 or needed<>0','cnt<>0');
 src:=replace(src,'update moto.searches set state=''assigned'' where id=q.id;', 'if needed=0 then update moto.searches set state=''assigned'' where id=q.id;end if;');
 if src not like '%if needed=0%' or src not like '%accepted_bid=b.id%' or src not like '%into needed%' or src like '%or needed<>0%' then raise exception 'Unexpected dispatch version';end if;
 execute src;
 src:=pg_get_functiondef('moto.places(uuid,moto.searches)'::regprocedure);
 execute replace(src,'id=q.replacement_of and driver=d','(id=q.replacement_of or search_id=q.id) and driver=d');
end$$;
create function moto.group_api(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s uuid; r moto.rides; v jsonb; note text:=btrim(data->>'reason');
begin
 if op in ('confirm','cancel_unit','cancel_group','ack_cancel','cancellations') then
  if u is null or not moto.confirmed() then raise insufficient_privilege;end if;
  if op='confirm' then
   select id into strict s from moto.searches where id=(data->>'id')::uuid and owner_id=u for update;
   if jsonb_array_length(data->'bids')>0 and not exists(select from jsonb_array_elements_text(data->'bids') x where not exists(select from moto.rides where search_id=s and passenger=u and accepted_bid=x::uuid)) then return '{}';end if;
  elsif op='ack_cancel' then
   update moto.rides set notified_at=now() where id=(data->>'ride')::uuid and driver=u and cancelled_by=passenger;return '{}';
  elsif op='cancellations' then
   return coalesce((select jsonb_build_object('ride',id) from moto.rides where driver=u and cancelled_by=passenger and notified_at is null and cancelled_at>now()-interval '24 hours' order by cancelled_at desc limit 1),'{}');
  else
   if coalesce(length(note),0) not between 3 and 400 then raise exception 'Indica el motivo';end if;
   select search_id into strict s from moto.rides where passenger=u and id=(data->>'ride')::uuid;
   perform 1 from moto.searches where id=s for update;
   if op='cancel_group' then
    if s is null or exists(select from moto.rides where search_id=s and status='started') then raise exception 'Viaje iniciado';end if;
    update moto.searches set state='closed' where id=s and state='open';
   end if;
   for r in select * from moto.rides where passenger=u and (id=(data->>'ride')::uuid or (op='cancel_group' and search_id=s)) and status in ('accepted','arrived') order by id for update loop
    perform public.mototaxi('cancel',r.id);
    update moto.rides set cancel_note=note where id=r.id and status='cancelled';
   end loop;
   return '{}';
  end if;
 end if;
 v:=moto.launch(op,data);
 if op='options' and v?'id' then
  s:=(v->>'id')::uuid;
  return v||(select jsonb_build_object('assigned',count(*),'covered',coalesce(sum(riders),0),'total',coalesce(sum(fare),0)) from moto.rides where search_id=s and status<>'cancelled')
  ||jsonb_build_object('bids',coalesce((select jsonb_agg(i||jsonb_build_object('color',f.vehicle->>'color') order by n) from jsonb_array_elements(v->'bids') with ordinality a(i,n) join moto.bids b on b.id=(i->>'id')::uuid left join moto.filesets f on f.id=b.driver and f.state='approved'),'[]'));
 elsif op='tracking' then
  return coalesce((select jsonb_agg(i||jsonb_build_object('group_id',q.id,'people',q.people,'searching',q.state='open') order by n) from jsonb_array_elements(v) with ordinality a(i,n) join moto.rides rr on rr.id=(i->>'ride')::uuid left join moto.searches q on q.id=rr.search_id),'[]');
 elsif op='requests' then
  return coalesce((select jsonb_agg(i||jsonb_build_object('people',q.people-(select coalesce(sum(riders),0) from moto.rides where search_id=q.id and status<>'cancelled')) order by n) from jsonb_array_elements(v) with ordinality a(i,n) join moto.searches q on q.id=(i->>'id')::uuid),'[]');
 end if;
 return v;
end$$;
revoke all on function moto.group_api(text,jsonb) from public,anon;
grant execute on function moto.group_api(text,jsonb) to authenticated;
create or replace function public.moto_market(op text,data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select moto.group_api(op,data)$$;
