alter table moto.contacts drop constraint contacts_verification_check,
 add constraint contacts_verification_check check(verification in ('pending','verified','rejected','changing','review'));
create function public.moto_request_phone_review() returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not moto.confirmed() then raise insufficient_privilege;end if;
 update moto.contacts set verification='review',updated_at=now()
 where id=auth.uid() and state='active' and verification in ('pending','changing');
 return found;
end$$;
revoke all on function public.moto_request_phone_review() from public,anon;
grant execute on function public.moto_request_phone_review() to authenticated;
