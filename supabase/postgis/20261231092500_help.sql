-- General safety cases are independent of the time-limited ride flow.
alter table moto.support alter column ride drop not null;
alter table moto.support add constraint general_kind check(ride is not null or kind='incident');
do $$
declare src text:=pg_get_functiondef('moto.care(text,jsonb)'::regprocedure);
begin
 if position('from moto.support b join moto.rides' in src)=0 then raise exception 'Review support API';end if;
 src:=replace(src,'from moto.support b join moto.rides','from moto.support b left join moto.rides');
 src:=replace(src,'if op not in (''my_data''','if op not in (''safety_help'',''my_data''');
 execute replace(src,'if op=''auto_offer'' then',$q$if op='safety_help' then
  perform 1 from moto.contacts where id=u and state='active' for update;
  if not found then raise insufficient_privilege;end if;
  if exists(select from moto.support where author=u and ride is null and created_at>now()-interval '1 minute') then raise exception 'Ya recibimos tu solicitud. Consulta Notificaciones.';end if;
  insert into moto.support(author,kind,category,description) values(u,'incident','Ayuda de seguridad',trim(data->>'description'));
  return '{}';
 elsif op='auto_offer' then$q$);
end$$;

create or replace function moto.reset_number() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.phone<>new.phone then
  update moto.preferences set shared_number=null where id=new.id;
  update moto.personal_data set recovery_phone=null where owner_id=new.id;
 end if;
 return new;
end$$;
