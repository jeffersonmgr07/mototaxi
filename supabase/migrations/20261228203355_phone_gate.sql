-- Require a Peruvian mobile number at enrollment. Confirmation happens later via Auth.
create function moto.mobile_enrollment() returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(new.phone,'') !~ '^[+]?519[0-9]{8}$' then
   raise exception 'Número móvil peruano requerido' using errcode='23514';
 end if;
 return new;
end $$;
revoke execute on function moto.mobile_enrollment() from public,anon,authenticated;
create trigger moto_require_phone before insert on auth.users for each row execute function moto.mobile_enrollment();

alter function moto.pilot(text,uuid,text,text) rename to pilot_internal;
revoke execute on function moto.pilot_internal(text,uuid,text,text) from authenticated,anon,public;
create function moto.pilot(action text,trip uuid,a text,b text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from auth.users where id=auth.uid() and phone_confirmed_at is not null
               and phone ~ '^[+]?519[0-9]{8}$') then
   raise exception 'Celular sin verificar' using errcode='42501';
 end if;
 return moto.pilot_internal(action,trip,a,b);
end $$;
revoke execute on function moto.pilot(text,uuid,text,text) from public,anon;
grant execute on function moto.pilot(text,uuid,text,text) to authenticated;
create or replace function public.mototaxi(action text,trip uuid default null,a text default '',b text default '')
returns jsonb language sql security invoker set search_path='' as $$
 select moto.pilot(action,trip,a,b)
$$;
