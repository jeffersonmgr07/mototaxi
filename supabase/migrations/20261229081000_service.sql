create table moto.preferences(
 id uuid primary key references moto.contacts, share boolean not null default false,
 yape text check(yape ~ '^9[0-9]{8}$'), plin text check(plin ~ '^9[0-9]{8}$'),
 city text not null check(length(trim(city)) between 1 and 48),
 avatar text check(length(avatar)<90000 and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')
);
create table moto.ratings(
 ride uuid references moto.rides, author uuid references moto.testers, recipient uuid not null references moto.testers,
 for_driver boolean not null, stars int not null check(stars between 1 and 5), badges text[] not null,
 note text check(note is null or (length(note)<=350 and stars<5)), rated_at timestamptz default now(), primary key(ride,author)
);
create index ratings_year on moto.ratings(recipient,rated_at) where for_driver;
create table moto.seasons(
 yr int primary key, minimum int not null default 5000 check(minimum>0),
 floor_star int not null default 4 check(floor_star between 1 and 5),
 live boolean not null default false, benefits jsonb not null default '[]'
);
insert into moto.seasons(yr) values(extract(year from now() at time zone 'America/Lima'));
create table moto.lessons(
 id uuid primary key default gen_random_uuid(), yr int references moto.seasons, title text not null,
 body text not null, published boolean default false
);
insert into moto.lessons(yr,title,body) select yr,title,body from moto.seasons cross join
(values ('Conducción tranquila','Evita aceleraciones bruscas. Antes de partir, confirma que todos estén sentados.'),
('Respeto en la vía','Respeta los cruces peatonales y evita adelantar en intersecciones.'),
('Recojo responsable','Coordina una parada segura sin bloquear el tránsito.')) as t(title,body);
create table moto.learning(
 learner uuid references moto.contacts, lesson uuid references moto.lessons, done_at timestamptz default now(),primary key(learner,lesson)
);
alter table moto.preferences enable row level security;
alter table moto.ratings enable row level security;
alter table moto.seasons enable row level security;
alter table moto.lessons enable row level security;
alter table moto.learning enable row level security;
revoke all on moto.preferences,moto.ratings,moto.seasons,moto.lessons,moto.learning from public,anon,authenticated;

create function moto.service(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r moto.rides; passenger_side boolean; tags text[]; allowed text[]; season moto.seasons;
 n int; low int; lessons jsonb; peer jsonb;
begin
 if not moto.confirmed() then raise insufficient_privilege; end if;
 if op='profile' then
  perform moto.account('save',data);
  insert into moto.preferences values(u,coalesce((data->>'share')::boolean,false),nullif(data->>'yape',''),nullif(data->>'plin',''),trim(data->>'city'),nullif(data->>'avatar',''))
  on conflict(id) do update set share=excluded.share,yape=excluded.yape,plin=excluded.plin,city=excluded.city,avatar=excluded.avatar;
  return '{}';
 elsif op='settings' then
  return coalesce((select to_jsonb(p)-'id' from moto.preferences p where id=u),'{}');
 elsif op in ('course','learn') then
  select * into season from moto.seasons where yr=extract(year from now() at time zone 'America/Lima');
  if not found then return '{}'; end if;
  if op='learn' then
   insert into moto.learning(learner,lesson) select u,id from moto.lessons where published and yr=season.yr and id=(data->>'lesson')::uuid on conflict do nothing;
  end if;
  select jsonb_agg(jsonb_build_object('id',l.id,'title',title,'body',body,'done',a.learner is not null) order by title)
  into lessons from moto.lessons l left join moto.learning a on l.id=a.lesson and a.learner=u where l.published and l.yr=season.yr;
  select count(*),min(stars) into n,low from moto.ratings where recipient=u and for_driver and extract(year from rated_at at time zone 'America/Lima')=season.yr;
  return jsonb_build_object('year',season.yr,'minimum',season.minimum,'floor',season.floor_star,'count',n,'lessons',lessons,
   'eligible',season.live and n>=season.minimum and low>=season.floor_star and lessons is not null and not lessons @> '[{"done":false}]');
 elsif op='pending' then
  return coalesce((select jsonb_agg(t) from (select id,passenger=u as passenger,destination from moto.rides
   where status='completed' and u in(passenger,driver) and not exists(select from moto.ratings where ride=id and author=u)
   order by updated_at desc limit 10)t),'[]');
 end if;
 select * into r from moto.rides where id=(data->>'ride')::uuid and u in(passenger,driver);
 if not found then raise insufficient_privilege; end if;
 passenger_side:=u=r.passenger;
 if op='contact' and r.status in ('accepted','arrived','started') then
  select jsonb_strip_nulls(jsonb_build_object('name',c.given_name,
   'phone',case when r.status<>'started' and p.share and c.verification='verified' then c.phone end,
   'yape',case when passenger_side then p.yape end,'plin',case when passenger_side then p.plin end))
  into peer from moto.contacts c left join moto.preferences p on p.id=c.id where c.state='active' and c.id=case when passenger_side then r.driver else r.passenger end;
  return coalesce(peer,'{}');
 elsif op='rate' and r.status='completed' then
  tags:=array(select distinct jsonb_array_elements_text(data->'badges'));
  allowed:=case when passenger_side then array['Buena conducción','Vehículo limpio','Respetuoso','Puntual'] else array['Buen pasajero','Respetuoso','Puntual','Buena comunicación'] end;
  if not tags <@ allowed then raise exception 'Insignia inválida'; end if;
  insert into moto.ratings(ride,author,recipient,for_driver,stars,badges,note)
  values(r.id,u,case when passenger_side then r.driver else r.passenger end,passenger_side,(data->>'stars')::int,tags,nullif(trim(data->>'note'),''));
  return '{}';
 end if;
 raise insufficient_privilege;
end $$;
create function public.moto_service(op text,data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$ select moto.service(op,data) $$;
revoke all on function public.moto_service(text,jsonb),moto.service(text,jsonb) from public,anon;
grant execute on function public.moto_service(text,jsonb),moto.service(text,jsonb) to authenticated;
