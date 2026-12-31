-- Only a display color is returned to the client. Preserve actual vehicle data.
create function moto.marker_color(who uuid) returns text language sql stable set search_path='' as $$
 with cfg as (
  select coalesce((select gender from moto.preferences where id=who),'N') as g,
   (now() at time zone 'America/Lima')::date as d
 )
 select (case g when 'F' then array['amarillo','rosado','morado']
  when 'M' then array['rojo','azul','verde']
  else array['azul','amarillo','verde','rosado','rojo','morado'] end)
   [1+((hashtextextended(who::text||d::text,57) & 2147483647) % case when g in ('M','F') then 3 else 6 end)::integer] from cfg
$$;
revoke all on function moto.marker_color(uuid) from public,anon,authenticated;
do $$
declare src text:=pg_get_functiondef('moto.care(text,jsonb)'::regprocedure);
begin
 if position('fs.vehicle->>''color'' as color' in src)=0 or position('''unit_no'',coalesce(x.unit_no,1)' in src)=0 then raise exception 'Review map contract';end if;
 src:=replace(src,'fs.vehicle->>''color'' as color','moto.marker_color(p.driver) as color');
 execute replace(src,'''unit_no'',coalesce(x.unit_no,1)','''unit_no'',coalesce(x.unit_no,1),''map_color'',moto.marker_color(x.driver)');
end$$;
