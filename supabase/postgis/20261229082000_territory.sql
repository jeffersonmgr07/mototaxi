create extension if not exists postgis with schema extensions;
create table moto.areas(
 code text primary key check(length(code) between 2 and 64),kind text not null check(kind in ('urbana','comercial','rural','alejada','pendiente','difícil','cerrada')),
 shape extensions.geometry(Polygon,4326) not null check(extensions.st_isvalid(shape) and extensions.st_npoints(shape)<=2000),
 priority int not null, active boolean not null, extra int not null check(extra between 0 and 3000),
 attributes jsonb not null default '{}', edited_at timestamptz default now()
);
create index areas_shape on moto.areas using gist(shape);
create table moto.prices(
 singleton boolean primary key default true check(singleton), base int not null check(base>=300 and base%50=0 and base<=10000),
 included numeric not null check(included between 0 and 3), rate1 int not null check(rate1 between 0 and 3000),
 rate2 int not null check(rate2 between 0 and 3000), rate3 int not null check(rate3 between 0 and 3000),
 max_km numeric not null check(max_km between 1 and 20)
);
insert into moto.prices values(true,300,2,100,150,90,15);
create table moto.corridors(
 origin text references moto.areas, destination text references moto.areas,
 km numeric check(km>0 and km<=100), fixed int check(fixed between 300 and 50000 and fixed%50=0),
 source text not null check(length(trim(source)) between 3 and 200),
 primary key(origin,destination),check(km is not null or fixed is not null)
);
create table moto.edits(actor uuid not null,ts timestamptz default clock_timestamp(),payload jsonb not null);
alter table moto.areas enable row level security;
alter table moto.prices enable row level security;
alter table moto.corridors enable row level security;
alter table moto.edits enable row level security;
revoke all on moto.areas,moto.prices,moto.corridors,moto.edits from public,anon,authenticated;

create function moto.estimate(km numeric, fixed int, extra int) returns int language sql stable set search_path='' as $$
 select (50*ceil((greatest(base,coalesce(fixed,base+
 greatest(0,least(km,3)-included)*rate1+greatest(0,least(km,5)-3)*rate2+greatest(0,km-5)*rate3))+extra)::numeric/50))::int
 from moto.prices where (km is null and fixed is not null) or km between 0 and max_km
$$;
create function moto.territory(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a moto.areas;b moto.areas;c moto.corridors; g extensions.geometry; h extensions.geometry; price int;
begin
 if not moto.confirmed() then raise insufficient_privilege; end if;
 if op='quote' then
  g:=extensions.st_setsrid(extensions.st_makepoint((data->>'x')::float8,(data->>'y')::float8),4326);
  h:=extensions.st_setsrid(extensions.st_makepoint((data->>'lon')::float8,(data->>'lat')::float8),4326);
  select * into a from moto.areas where active and extensions.st_covers(shape,g) order by priority desc,code limit 1;
  select * into b from moto.areas where active and extensions.st_covers(shape,h) order by priority desc,code limit 1;
  if a.code is null or b.code is null or 'cerrada' in(a.kind,b.kind) then return '{"state":"outside"}';end if;
  select * into c from moto.corridors where origin=a.code and destination=b.code;
  if not found then return '{"state":"unknown"}';end if;
  if extensions.st_distancesphere(g,h)>1000*(select max_km from moto.prices) then return '{"state":"far"}';end if;
  price:=moto.estimate(c.km,c.fixed,b.extra);
  return jsonb_build_object('state',case when price is null then 'far' else 'estimate' end,'price',price);
 end if;
 if not moto.reviewer() then raise insufficient_privilege; end if;
 if op='area' then
  g:=extensions.st_geomfromgeojson(data->'geometry');
  if extensions.st_isempty(g) or not extensions.st_coveredby(g,extensions.st_makeenvelope(-77.35,-12.65,-76.45,-11.6,4326)) then raise exception 'Cobertura inválida';end if;
  insert into moto.areas(code,kind,shape,priority,active,extra,attributes)
  values(trim(data->>'code'),data->>'kind',g,(data->>'priority')::int,(data->>'active')::boolean,(data->>'extra')::int,coalesce(data->'attributes','{}'))
  on conflict(code) do update set kind=excluded.kind,shape=excluded.shape,priority=excluded.priority,active=excluded.active,extra=excluded.extra,attributes=excluded.attributes,edited_at=now();
 elsif op='price' then
  update moto.prices set base=(data->>'base')::int,included=(data->>'included')::numeric,rate1=(data->>'rate1')::int,rate2=(data->>'rate2')::int,rate3=(data->>'rate3')::int,max_km=(data->>'max_km')::numeric;
 elsif op='pair' then
  insert into moto.corridors values(data->>'origin',data->>'destination',nullif(data->>'km','')::numeric,nullif(data->>'fixed','')::int,data->>'source')
  on conflict(origin,destination) do update set km=excluded.km,fixed=excluded.fixed,source=excluded.source;
 elsif op<>'list' then raise insufficient_privilege;
 end if;
 if op<>'list' then insert into moto.edits(actor,payload) values(auth.uid(),jsonb_build_object('op',op,'data',data)); end if;
 return jsonb_build_object('areas',(select jsonb_agg((to_jsonb(z)-'shape')||jsonb_build_object('geometry',extensions.st_asgeojson(shape)::jsonb)) from moto.areas z),
 'price',(select to_jsonb(p)-'singleton' from moto.prices p),'pairs',(select jsonb_agg(cor) from moto.corridors cor));
end $$;
create function public.moto_territory(op text,data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$ select moto.territory(op,data) $$;
revoke all on function public.moto_territory(text,jsonb),moto.territory(text,jsonb),moto.estimate(numeric,int,int) from public,anon,authenticated;
grant execute on function public.moto_territory(text,jsonb),moto.territory(text,jsonb) to authenticated;
