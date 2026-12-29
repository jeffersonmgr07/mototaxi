-- Fleet permissions are bound to a reviewed plate, never inferred from a model.
create table moto.models(
 model text primary key check(length(trim(model)) between 2 and 60),
 brand text not null, kind text not null, seats int not null check(seats between 1 and 3),
 specs jsonb not null check(jsonb_typeof(specs)='object'), enabled boolean not null
);
insert into moto.models values
 ('Torito','Bajaj','Mototaxi',3,'{}',true),
 ('Convencional de cadena','Por especificar','Mototaxi',3,'{"transmision":"cadena"}',true);
create table moto.units(
 driver uuid primary key references moto.drivers, plate text not null,model text not null references moto.models,
 seats int not null check(seats between 1 and 3), approved_areas text[] not null, blocked_areas text[] not null,
 enabled boolean not null, reviewed_by uuid not null, reviewed_at timestamptz default now()
);
alter table moto.models enable row level security;
alter table moto.units enable row level security;
revoke all on moto.models,moto.units from public,anon,authenticated;
alter table moto.rides add column riders smallint not null default 1 check(riders between 1 and 3);
create function moto.at_area(label text) returns moto.areas language sql stable set search_path='' as $$
 with coord as (select regexp_match(label,'[(](-?[0-9]{1,3}[.][0-9]{5}), (-?[0-9]{1,3}[.][0-9]{5})[)]$') as xy)
 select z.* from moto.areas z,coord where z.active and extensions.st_covers(z.shape,
 extensions.st_setsrid(extensions.st_makepoint(xy[2]::float8,xy[1]::float8),4326)) order by z.priority desc,z.code limit 1
$$;
create function moto.fleet_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare z moto.areas; u moto.units; m moto.models; label text; regulated boolean;
begin
 if tg_op='UPDATE' and not (old.status='requested' and new.status='accepted') then return new; end if;
 regulated:=exists(select from moto.areas where active);
 if tg_op='UPDATE' then
  select * into u from moto.units where driver=new.driver for share;
  if found then
   select * into strict m from moto.models where model=u.model for share;
   if not u.enabled or not m.enabled or new.riders>least(u.seats,m.seats) or not exists(
    select from moto.drivers d join moto.filesets f on f.id=d.id and f.plate=d.plate
    where d.id=u.driver and d.plate=u.plate and f.state='approved'
   ) then raise exception 'Vehículo sin capacidad o autorización';end if;
  elsif regulated or new.riders>1 then raise exception 'Falta verificar el vehículo';end if;
 end if;
 if not regulated then return new;end if;
 foreach label in array array[new.pickup,new.destination] loop
  z:=moto.at_area(label);
  if z.code is null or z.kind='cerrada' then raise exception 'Punto fuera de cobertura';end if;
  if tg_op='UPDATE' and (
   z.code=any(u.blocked_areas) or (z.attributes->'bloquear_modelos') ? m.model or
   (z.attributes->'bloquear_tipos') ? m.kind or
   ((z.kind in ('pendiente','difícil') or z.attributes->>'requiere_permiso'='true') and not z.code=any(u.approved_areas))
  ) then raise exception 'Vehículo sin permiso para esta zona';end if;
 end loop;
 return new;
end $$;
create trigger check_unit before insert or update of status on moto.rides for each row execute function moto.fleet_guard();

create function moto.fleet(op text,data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; n int; plate_id uuid; model_cap int; area text; z moto.areas; warn boolean:=false; covered boolean:=true;
begin
 if not moto.confirmed() then raise insufficient_privilege;end if;
 if op='state' then
  result:=moto.pilot(data->>'action',(data->>'trip')::uuid,coalesce(data->>'a',''),coalesce(data->>'b',''));
  return result||jsonb_build_object('riders',(select riders from moto.rides where id=(result->>'ride')::uuid and auth.uid() in(passenger,driver)));
 end if;
 if op='book' then
  n:=(data->>'riders')::int;
  if n is null or n not between 1 and 3 then raise exception 'Capacidad excedida';end if;
  result:=moto.pilot('request',null,data->>'pickup',data->>'destination');
  update moto.rides set riders=n where id=(result->>'ride')::uuid;
  return result||jsonb_build_object('riders',n);
 elsif op='plan' then
  n:=(data->>'riders')::int;
  if n is null or n not between 1 and 99 then raise exception 'Cantidad inválida';end if;
  if exists(select from moto.areas where active) then
   foreach area in array array[data->>'pickup',data->>'destination'] loop
    z:=moto.at_area(area);
    if z.code is null or z.kind='cerrada' then covered:=false;end if;
    if z.kind in ('pendiente','difícil') or z.attributes->>'requiere_permiso'='true' then warn:=true;end if;
   end loop;
  end if;
  return jsonb_build_object('covered',covered,'warn',warn,'vehicles',(n+2)/3);
 end if;
 if not moto.reviewer() then raise insufficient_privilege;end if;
 if op='model' then
  insert into moto.models values(trim(data->>'model'),trim(data->>'brand'),trim(data->>'kind'),(data->>'seats')::int,data->'specs',(data->>'enabled')::boolean)
  on conflict(model) do update set brand=excluded.brand,kind=excluded.kind,seats=excluded.seats,specs=excluded.specs,enabled=excluded.enabled;
 elsif op='unit' then
  select d.id into strict plate_id from moto.drivers d join moto.filesets f on f.id=d.id and f.plate=d.plate
  where d.state='approved' and f.state='approved' and d.plate=upper(trim(data->>'plate')) for update;
  select seats into strict model_cap from moto.models where model=data->>'model' for share;
  if (data->>'seats')::int>model_cap then raise exception 'Capacidad excedida';end if;
  insert into moto.units values(plate_id,upper(trim(data->>'plate')),data->>'model',(data->>'seats')::int,
   array(select jsonb_array_elements_text(data->'approved_areas')),array(select jsonb_array_elements_text(data->'blocked_areas')),
   (data->>'enabled')::boolean,auth.uid(),now())
  on conflict(driver) do update set plate=excluded.plate,model=excluded.model,seats=excluded.seats,approved_areas=excluded.approved_areas,
   blocked_areas=excluded.blocked_areas,enabled=excluded.enabled,reviewed_by=auth.uid(),reviewed_at=now();
 elsif op is distinct from 'list' then raise insufficient_privilege;
 end if;
 if op<>'list' then insert into moto.edits(actor,payload) values(auth.uid(),jsonb_build_object('op',op,'data',data));end if;
 return jsonb_build_object('models',(select jsonb_agg(m order by model) from moto.models m),
 'units',(select jsonb_agg(to_jsonb(v)-'driver'-'reviewed_by') from moto.units v));
end $$;
create function public.moto_fleet(op text,data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$ select moto.fleet(op,data) $$;
revoke all on function moto.at_area(text),moto.fleet_guard(),public.moto_fleet(text,jsonb),moto.fleet(text,jsonb) from public,anon,authenticated;
grant execute on function public.moto_fleet(text,jsonb),moto.fleet(text,jsonb) to authenticated;
