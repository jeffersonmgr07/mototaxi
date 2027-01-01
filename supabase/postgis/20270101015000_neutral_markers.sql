create or replace function moto.marker_color(who uuid) returns text language sql stable set search_path='' as $$
 with cfg as (
  select coalesce((select gender from moto.preferences where id=who),'N') as g,
   (now() at time zone 'America/Lima')::date as d
 )
 select (case g when 'F' then array['amarillo','rosado','morado']
  when 'M' then array['rojo','azul','verde']
  else array['negro','blanco'] end)
   [1+((hashtextextended(who::text||d::text,57) & 2147483647) % case when g in ('M','F') then 3 else 2 end)::integer] from cfg
$$;
revoke all on function moto.marker_color(uuid) from public,anon,authenticated;
