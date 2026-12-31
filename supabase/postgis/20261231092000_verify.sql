alter table moto.contacts drop constraint contacts_method_check,
 add constraint contacts_method_check check(method in ('manual','sms','whatsapp'));
create table moto.phone_attempts(
 challenge uuid primary key,owner_id uuid not null references moto.contacts(id) on delete cascade,
 phone text not null,channel text not null check(channel in ('sms','whatsapp')),
 digest text,tries int not null default 0,created_at timestamptz not null default now());
alter table moto.phone_attempts enable row level security;
revoke all on moto.phone_attempts from public,anon,authenticated;
create index phone_expiry on moto.phone_attempts(created_at);
create function moto.expire_phone() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.phone is distinct from old.phone or new.verification is distinct from old.verification then
  update moto.phone_attempts set digest=null where owner_id=new.id and digest is not null;
 end if;
 return new;
end$$;
revoke all on function moto.expire_phone() from public,anon,authenticated;
create trigger expire_phone after update of phone,verification on moto.contacts for each row execute function moto.expire_phone();
create function public.moto_phone_code(actor uuid,challenge_id uuid,operation text,via text,proof text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare mobile text; a moto.phone_attempts;
begin
 select phone into mobile from moto.contacts where id=actor and state='active' and verification<>'verified' for update;
 if not found or (proof ~ '^[0-9a-f]{64}$') is not true then return '{}'; end if;
 if operation='send' then
  perform pg_advisory_xact_lock(hashtext('moto-phone-budget'));
  delete from moto.phone_attempts where created_at<=now()-interval '24 hours';
  if exists(select from moto.phone_attempts where (owner_id=actor or phone=mobile) and created_at>now()-interval '60 seconds')
   or (select count(*) from moto.phone_attempts where owner_id=actor or phone=mobile)>=5
   or (select count(*) from moto.phone_attempts)>=200 then return '{}'; end if;
  update moto.phone_attempts set digest=null where owner_id=actor and digest is not null;
  insert into moto.phone_attempts(challenge,owner_id,phone,channel,digest) values(challenge_id,actor,mobile,via,proof);
  return jsonb_build_object('phone',mobile);
 elsif operation='check' then
  update moto.phone_attempts set tries=tries+1 where challenge=challenge_id and owner_id=actor and phone=mobile and digest is not null and tries<5 and created_at>now()-interval '5 minutes' returning * into a;
  if not found or a.digest<>proof then return '{}'; end if;
  update moto.contacts set verification='verified',verified_at=now(),method=a.channel,updated_at=now() where id=actor;
  return '{"verified":true}';
 end if;
 return '{}';
end$$;
revoke all on function public.moto_phone_code(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.moto_phone_code(uuid,uuid,text,text,text) to service_role;
