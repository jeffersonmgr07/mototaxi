-- Run inside a rolled-back transaction after the PostGIS migrations.
insert into moto.areas(code,kind,shape,priority,active,extra)
values ('fixture-X','pendiente',extensions.st_makeenvelope(-76.87,-12.24,-76.85,-12.21,4326),10000,true,0);
create temporary table test_service(pickup text,destination text,status text,driver uuid,riders int);
create trigger verify before insert or update of status on test_service for each row execute function moto.fleet_guard();
do $$
declare p text:='Plaza (-12.22991, -76.85946)';
begin
 assert (moto.at_area(p)).code='fixture-X';
 assert (moto.at_area('Plaza')).code is null;
 insert into test_service values(p,p,'requested',gen_random_uuid(),3);
 begin update test_service set status='accepted';raise exception 'bypass';
 exception when raise_exception then if sqlerrm<>'Falta verificar el vehículo' then raise;end if;end;
 begin insert into test_service values(p,'Otra','requested',null,1);raise exception 'bypass';
 exception when raise_exception then if sqlerrm<>'Punto fuera de cobertura' then raise;end if;end;
end $$;
