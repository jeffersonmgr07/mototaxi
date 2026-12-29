-- Separate from trip history and the production corridor matrix.
create table moto.benchmarks(
 id bigint generated always as identity primary key,
 sector text not null check(sector in ('Pachacámac','Manchay','Lima')),
 origin text not null check(length(trim(origin)) between 2 and 80),arrival text not null check(length(trim(arrival)) between 2 and 80),
 min_price int check(min_price between 300 and 100000 and min_price%50=0),max_price int check(max_price between min_price and 100000 and max_price%50=0),
 km numeric(6,2) check(km>0 and km<1000),source text not null check(length(trim(source)) between 3 and 200),
 confidence text not null default 'preliminar' check(confidence in ('preliminar','observación de campo')),
 recorded_at timestamptz default now(),check((min_price is null)=(max_price is null)),check(km is not null or min_price is not null)
);
alter table moto.benchmarks enable row level security;
revoke all on moto.benchmarks from public,anon,authenticated;
insert into moto.benchmarks(sector,origin,arrival,min_price,max_price,km,source)
select 'Pachacámac',a,b,l,h,k,'Propietario · Prompt maestro §18 · Sin validación operativa' from (values
 ('Urbano','Trayecto corto',300,300,null::numeric),
 ('Plaza de Armas','Canal 4',300,400,null),
 ('Plaza de Armas','Posta médica · Jr. Paraíso',300,300,0.13),
 ('Plaza de Armas','Plaza de Quebrada Verde',600,600,3.57),
 ('Plaza de Armas','Rústica Puruhuay',700,700,2.62),
 ('Plaza de Armas','Los Algarrobos · Quebrada Verde',800,800,null),
 ('Referencia por confirmar','Cruce de Pachacámac',600,600,4),
 ('Plaza de Armas','Plaza de Armas de Lurín',null,null,7.60)
) v(a,b,l,h,k);
create function moto.calibration(data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not moto.reviewer() then raise insufficient_privilege; end if;
 if data ? 'source' then
  insert into moto.benchmarks(sector,origin,arrival,min_price,max_price,km,source,confidence)
  values(data->>'sector',trim(data->>'origin'),trim(data->>'arrival'),(data->>'price')::int,(data->>'price')::int,
  nullif(data->>'km','')::numeric,data->>'source','observación de campo');
  insert into moto.edits(actor,payload) values(auth.uid(),jsonb_build_object('benchmark',data));
 end if;
 return coalesce((select jsonb_agg(t) from (
 select sector,origin,arrival,confidence,min(min_price) as low,max(max_price) as high,count(*) as samples,
 round(avg(km),2) as km,case when count(min_price)>=3 and confidence='observación de campo'
 then 50*ceil((percentile_cont(0.5) within group(order by min_price))/50.0) end as median,
 (array_agg(source order by id desc))[1] as source
 from moto.benchmarks where sector=data->>'sector' group by sector,origin,arrival,confidence order by max(id) desc limit 100)t),'[]');
end $$;
create function public.moto_calibration(data jsonb) returns jsonb language sql security invoker set search_path='' as $$select moto.calibration(data)$$;
revoke all on function moto.calibration(jsonb),public.moto_calibration(jsonb) from public,anon;
grant execute on function moto.calibration(jsonb),public.moto_calibration(jsonb) to authenticated;
