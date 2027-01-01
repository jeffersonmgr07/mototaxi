-- The console never takes ownership of the mobile session.
create function moto_internal.console_staff() returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select from auth.sessions s join auth.users u on u.id=s.user_id
  join public.profiles p on p.user_id=u.id
  where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
  and p.role in ('admin','superadmin') and (u.email_confirmed_at is not null or
   (u.phone_confirmed_at is not null and u.phone ~ '^[+]?519[0-9]{8}$'))
  and not exists(select from moto.contacts where id=u.id and state<>'active'))
$$;
revoke all on function moto_internal.console_staff() from public,anon,authenticated;
create or replace function moto.reviewer() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'aal'='aal2',false) and moto_internal.console_staff()
$$;
create function moto_internal.console_access() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('staff',moto_internal.console_staff(),'admin',moto.reviewer())
$$;
create function public.moto_console_access() returns jsonb language sql stable security invoker set search_path='' as $$
 select moto_internal.console_access()
$$;
revoke all on function public.moto_console_access(),moto_internal.console_access() from public,anon,authenticated;
grant execute on function public.moto_console_access(),moto_internal.console_access() to authenticated;

-- Keep the mobile session check everywhere except these explicitly administrative operations.
do $$
declare item record; src text; next_src text;
begin
 for item in select * from (values
  ('care',array['cases','resolve','groups','cancel_stats','changes','change_review']),
  ('market',array['stats','settings']),
  ('territory',array['list','area','price','pair']),
  ('fleet',array['list','model','unit'])
 ) a(fn,ops) loop
  src:=pg_get_functiondef(format('moto.%I(text,jsonb)',item.fn)::regprocedure);
  next_src:=replace(src,'not moto.confirmed() then',format('not moto.confirmed() and (op=any(%L::text[]) and moto.reviewer()) is not true then',item.ops));
  if src=next_src then raise exception 'Missing guard in %',item.fn;end if;
  if item.fn='care' then
   next_src:=replace(next_src,'if op not in (''safety_help''','if op in (''stats'',''settings'') then return moto.market(op,data);end if;
 if op not in (''safety_help''');
   if position('return moto.market(op,data)' in next_src)=0 then raise exception 'Unexpected care router';end if;
  end if;
  execute next_src;
 end loop;
end$$;
