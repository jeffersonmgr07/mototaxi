-- Enrollment and contact verification are separate. Preserve the legacy SMS path.
create or replace function moto.mobile_enrollment() returns trigger language plpgsql set search_path='' as $$
begin
 if nullif(trim(new.email),'') is null and coalesce(new.phone,'') !~ '^[+]?519[0-9]{8}$' then
  raise exception 'Falta identidad' using errcode='23514';
 end if;
 return new;
end $$;

create table moto.contacts(
 id uuid primary key references public.profiles(user_id),
 given_name text not null check(length(trim(given_name)) between 1 and 48),
 surname text not null check(length(trim(surname)) between 1 and 48),
 phone text not null check(phone ~ '^[+]519[0-9]{8}$'),
 verification text not null default 'pending' check(verification in ('pending','verified','rejected','changing')),
 verified_at timestamptz, method text check(method in ('manual','sms')),
 check((verification='verified')=(verified_at is not null and method is not null)),
 state text not null default 'active' check(state in ('active','blocked','suspended')),
 accepted_at timestamptz not null default now(), terms text not null default 'pilot-04',
 updated_at timestamptz not null default now()
);
create unique index confirmed_mobile on moto.contacts(phone) where verification='verified';
create index mobile_review on moto.contacts(phone);
create table moto.filesets(
 id uuid primary key references moto.contacts, plate text not null check(plate ~ '^[A-Z0-9-]{5,10}$'),
 vehicle jsonb not null check(jsonb_typeof(vehicle)='object' and octet_length(vehicle::text)<2000),
 docs jsonb not null default '{}', state text not null default 'draft'
 check(state in ('draft','pending_review','approved','rejected','corrections_required','suspended','blocked')),
 reason text, updated_at timestamptz default now()
);
create table moto.reviews(
 id bigint generated always as identity primary key, actor uuid not null default auth.uid(), subject uuid not null,
 action text not null, reason text not null, before_state text, after_state text, ts timestamptz default now()
);
create trigger immutable_review before update or delete on moto.reviews for each row execute function moto.immutable();
alter table moto.contacts enable row level security;
alter table moto.filesets enable row level security;
alter table moto.reviews enable row level security;
revoke all on moto.contacts,moto.filesets,moto.reviews from public,anon,authenticated;
create index audit_subject_time on moto.audit(subject,ts desc);
create function moto.confirmed() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users where id=auth.uid() and (email_confirmed_at is not null or
 (phone_confirmed_at is not null and phone ~ '^[+]?519[0-9]{8}$')))
 and not exists(select 1 from moto.contacts where id=auth.uid() and state<>'active')
$$;
create function moto.reviewer() returns boolean language sql stable security definer set search_path='' as $$
 select moto.confirmed() and coalesce(auth.jwt()->>'aal'='aal2',false)
 and exists(select 1 from public.profiles where user_id=auth.uid() and role in ('admin','superadmin'))
$$;
create function moto.account(op text, data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c moto.contacts; f moto.filesets; k text; path text; v jsonb:=data->'vehicle';
begin
 if not moto.confirmed() then raise exception 'Cuenta no disponible' using errcode='42501'; end if;
 perform 1 from public.profiles where user_id=u for update;
 if op in ('save','draft','submit') and (select count(*) from moto.audit where subject=u and ts>now()-interval '10 minutes' and event in ('save','draft','submit'))>=12 then raise exception 'Espera unos minutos'; end if;
 if op='save' then
  if (data->>'accept') is distinct from 'true' then raise exception 'Acepta las condiciones'; end if;
  insert into moto.contacts as old(id,given_name,surname,phone) values(u,trim(data->>'first'),trim(data->>'last'),data->>'phone')
  on conflict(id) do update set given_name=excluded.given_name,surname=excluded.surname,phone=excluded.phone,
   verification=case when old.phone=excluded.phone then old.verification else 'changing' end,
   method=case when old.phone=excluded.phone then old.method end,
   verified_at=case when old.phone=excluded.phone then old.verified_at end,updated_at=now();
  update public.profiles set display_name=trim(data->>'first')||' '||trim(data->>'last') where user_id=u;
  insert into moto.audit(subject,event) values(u,'save');
 elsif op in ('draft','submit') then
  if not exists(select 1 from moto.contacts where id=u) then raise exception 'Completa tu perfil'; end if;
  if exists(select 1 from moto.filesets where id=u and state not in ('draft','corrections_required')) then raise exception 'Expediente cerrado'; end if;
  if op='submit' then
   foreach k in array array['identity','license','portrait','vehicle','insurance','permit'] loop
    path:=data->'docs'->>k;
    if path is null or path !~ ('^'||u||'/'||k||'/[a-f0-9-]{36}[.](jpg|png|pdf)$') or not exists(
      select 1 from storage.objects where bucket_id='moto-evidence' and name=path) then raise exception 'Expediente incompleto'; end if;
   end loop;
   foreach k in array array['brand','model','color','document','license'] loop
    if length(trim(coalesce(v->>k,''))) not between 2 and 60 then raise exception 'Faltan datos'; end if;
   end loop;
  end if;
  insert into moto.filesets(id,plate,vehicle,docs,state) values(u,upper(trim(data->>'plate')),v,coalesce(data->'docs','{}'),
    case when op='submit' then 'pending_review' else 'draft' end)
  on conflict(id) do update set plate=excluded.plate,vehicle=excluded.vehicle,docs=excluded.docs,state=excluded.state,updated_at=now();
  insert into moto.audit(subject,event) values(u,op);
 elsif op<>'view' then raise exception 'Operación desconocida'; end if;
 select * into c from moto.contacts where id=u;
 select * into f from moto.filesets where id=u;
 return jsonb_build_object('contact',case when c.id is not null then to_jsonb(c) end,'file',case when f.id is not null then to_jsonb(f) end,'tester',exists(select 1 from moto.testers where id=u),
 'admin',moto.reviewer(),'staff',exists(select 1 from public.profiles where user_id=u and role in ('admin','superadmin')));
end $$;

create or replace function moto.pilot(action text,trip uuid,a text,b text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not moto.confirmed() then raise exception 'Celular sin verificar' using errcode='42501'; end if;
 if not exists(select 1 from moto.contacts where id=auth.uid()) and not exists(
 select 1 from auth.users where id=auth.uid() and phone_confirmed_at is not null and phone ~ '^[+]?519[0-9]{8}$')
 then raise exception 'Completa tu perfil' using errcode='42501'; end if;
 if action='apply' and exists(select 1 from moto.contacts where id=auth.uid()) then raise exception 'Usa el expediente'; end if;
 if action='accept' and exists(select 1 from moto.contacts where id=auth.uid()) and not exists(
 select 1 from moto.filesets where id=auth.uid() and state='approved') then raise exception 'Revisión pendiente'; end if;
 return moto.pilot_internal(action,trip,a,b);
end $$;
create function public.moto_account(op text default 'view',data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$ select moto.account(op,data) $$;
revoke all on function moto.confirmed(),moto.reviewer(),moto.account(text,jsonb),public.moto_account(text,jsonb) from public,anon;
grant execute on function moto.confirmed(),moto.reviewer(),moto.account(text,jsonb),public.moto_account(text,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('moto-evidence','moto-evidence',false,4194304,array['image/jpeg','image/png','application/pdf']);
create policy moto_evidence_insert on storage.objects for insert to authenticated with check(
 bucket_id='moto-evidence' and (select moto.confirmed()) and split_part(name,'/',1)=(select auth.uid())::text
 and name ~ '^[a-f0-9-]{36}/(identity|license|portrait|vehicle|insurance|permit)/[a-f0-9-]{36}[.](jpg|png|pdf)$');
create policy moto_evidence_read on storage.objects for select to authenticated using(
 bucket_id='moto-evidence' and ((select moto.reviewer()) or ((select moto.confirmed()) and split_part(name,'/',1)=(select auth.uid())::text)));

create unique index approved_doc on moto.filesets(upper(regexp_replace(vehicle->>'document','[^a-zA-Z0-9]','','g'))) where state='approved';
create function moto.review(op text, target uuid, note text, expires date) returns jsonb language plpgsql security definer set search_path='' as $$
declare f moto.filesets; c moto.contacts; was text; final_state text;
begin
 if not moto.reviewer() then raise exception 'Acceso restringido' using errcode='42501'; end if;
 if op='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('person',to_jsonb(p),'file',to_jsonb(fx),'pilot',t.id is not null))
   from moto.contacts p left join moto.filesets fx on p.id=fx.id left join moto.testers t on t.id=p.id),'[]');
 end if;
 if op='history' then return coalesce((select jsonb_agg(to_jsonb(r) order by ts desc) from moto.reviews r where subject=target),'[]'); end if;
 if target=auth.uid() or coalesce(length(trim(note)),0) not between 5 and 250 then raise exception 'Revisa el motivo o el usuario'; end if;
 perform 1 from public.profiles where user_id=target for update;
 select * into strict c from moto.contacts where id=target for update;
 select * into f from moto.filesets where id=target for update;
 final_state:=op;
 if op in ('suspended','active','blocked') then
  was:=c.state; update moto.contacts set state=op,updated_at=now() where id=target;
 elsif op in ('verified','rejected_phone') then
  was:=c.verification;
  final_state:=case when op='verified' then 'verified' else 'rejected' end;
  update moto.contacts set verification=final_state,method=case when op='verified' then 'manual' end,
   verified_at=case when op='verified' then now() end where id=target;
 elsif op='invite' and c.state='active' then
  insert into moto.testers(id) values(target) on conflict do nothing;
 elsif op in ('approved','rejected','corrections_required') and f.state='pending_review' and c.state='active' then
  was:=f.state;
  if op='approved' then
   if c.verification<>'verified' or upper(regexp_replace(f.vehicle->>'document','[^a-zA-Z0-9]','','g')) !~ '^[A-Z0-9]{8,15}$'
   then raise exception 'Identidad pendiente'; end if;
   insert into moto.testers(id) values(target) on conflict do nothing;
   insert into moto.drivers(id,plate) values(target,f.plate);
   perform moto.verify_driver(target,gen_random_uuid(),expires);
  end if;
  update moto.filesets set state=op,reason=trim(note),updated_at=now() where id=target;
 else raise exception 'Transición inválida'; end if;
 insert into moto.reviews(subject,action,reason,before_state,after_state) values(target,op,trim(note),was,final_state);
 return jsonb_build_object('result',final_state);
end $$;
create function public.moto_review(op text,target uuid default null,note text default '',expires date default null)
returns jsonb language sql security invoker set search_path='' as $$select moto.review(op,target,note,expires)$$;
revoke execute on function moto.review(text,uuid,text,date),public.moto_review(text,uuid,text,date) from public,anon;
grant execute on function moto.review(text,uuid,text,date),public.moto_review(text,uuid,text,date) to authenticated;
