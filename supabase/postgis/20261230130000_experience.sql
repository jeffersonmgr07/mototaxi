alter table moto.contacts drop constraint contacts_phone_check,
 add constraint contacts_phone_check check(phone ~ '^[+][1-9][0-9]{6,14}$' and (phone !~ '^[+]51' or phone ~ '^[+]519[0-9]{8}$'));
alter table moto.preferences add column country text check(country ~ '^[A-Z]{2}$'), add column gender text check(gender in ('F','M','N'));
alter table moto.rides add column on_way timestamptz;
create table moto.passes(driver uuid, search_id uuid references moto.searches on delete cascade, amount int, primary key(driver,search_id));
create table moto.app_session(owner_id uuid primary key references auth.users on delete cascade,sid uuid not null,since timestamptz not null);
alter table moto.app_session enable row level security;
alter table moto.passes enable row level security;
revoke all on moto.passes,moto.app_session from public,anon,authenticated;

create or replace function moto.confirmed() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users where id=auth.uid() and (email_confirmed_at is not null or
 (phone_confirmed_at is not null and phone ~ '^[+]?519[0-9]{8}$')))
 and not exists(select 1 from moto.contacts where id=auth.uid() and state<>'active')
 and not exists(select from moto.app_session where owner_id=auth.uid() and sid is distinct from (auth.jwt()->>'session_id')::uuid)
$$;

create function moto.experience(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s uuid:=(auth.jwt()->>'session_id')::uuid; ts timestamptz; v jsonb; k uuid;
begin
 if u is null then raise insufficient_privilege;end if;
 if op='login' then
  select created_at into strict ts from auth.sessions where user_id=u and id=s;
  insert into moto.app_session values(u,s,ts) on conflict(owner_id) do update set sid=excluded.sid,since=excluded.since where excluded.since>moto.app_session.since;
 end if;
 if op in ('login','current') then
  return jsonb_build_object('allowed',exists(select from moto.app_session where owner_id=u and sid=s));
 end if;
 if not moto.confirmed() then raise insufficient_privilege;end if;
 if op='profile' then
  v:=moto.service('profile',data);
  update moto.preferences set country=data->>'country',gender=coalesce(data->>'gender',gender) where id=u;
  return v;
 elsif op='on_way' then
  update moto.rides set on_way=coalesce(on_way,now()) where id=(data->>'ride')::uuid and passenger=u and status='arrived';
  if not found then raise insufficient_privilege;end if;
  return '{}';
 elsif op='pass' then
  k:=(data->>'id')::uuid;
  perform 1 from moto.searches where id=k and offer=(data->>'amount')::int and state='open' and expires>now() for update;
  if not found or not exists(select from jsonb_array_elements(moto.journey('requests',data)) i where i->>'id'=k::text and i->>'mine' is null) then raise insufficient_privilege;end if;
  insert into moto.passes values(u,k,(data->>'amount')::int) on conflict do nothing;
  return '{}';
 end if;
 if op='bid' and data?'amount' then
  perform 1 from moto.searches where id=(data->>'id')::uuid and offer=(data->>'amount')::int for update;
  if not found then raise exception 'La tarifa cambió';end if;
 end if;
 v:=moto.journey(op,data);
 if op='options' and v?'id' then
  return v||jsonb_build_object('passes',(select count(*) from moto.passes where search_id=(v->>'id')::uuid),
   'bids',coalesce((select jsonb_agg(i||jsonb_build_object('avatar',p.avatar,'shade',get_byte(uuid_send(b.driver),0)%6) order by n)
    from jsonb_array_elements(v->'bids') with ordinality a(i,n) join moto.bids b on b.id=(i->>'id')::uuid left join moto.preferences p on p.id=b.driver),'[]'));
 elsif op='tracking' then
  return coalesce((select jsonb_agg(i||jsonb_build_object('on_way',r.on_way,'boarding',r.updated_at+interval '3 minutes') order by n)
   from jsonb_array_elements(v) with ordinality a(i,n) join moto.rides r on r.id=(i->>'ride')::uuid),'[]');
 elsif op='raise' then
  k:=(data->>'id')::uuid;
  delete from moto.bids where search_id=k;
  delete from moto.declines where search_id=k;
  delete from moto.passes where search_id=k;
 elsif op='requests' then
  return coalesce((select jsonb_agg(i order by n) from jsonb_array_elements(v) with ordinality a(i,n)
    where not exists(select from moto.passes where driver=u and search_id=(i->>'id')::uuid and amount=(i->>'offer')::int)),'[]');
 end if;
 return v;
end$$;
revoke all on function moto.experience(text,jsonb) from public,anon;
grant execute on function moto.experience(text,jsonb) to authenticated;
create or replace function public.moto_market(op text,data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select moto.experience(op,data)$$;
