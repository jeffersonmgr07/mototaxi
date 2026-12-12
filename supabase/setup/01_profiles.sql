-- Mototaxi | Instalacion manual 01: usuarios y permisos.
-- Ejecutar SOLO en el proyecto independiente Mototaxi, nunca en Pacha Eats.
-- Una sola vez, desde SQL Editor. No contiene credenciales ni datos reales.
begin;
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  role text not null default 'passenger' check (role in ('passenger','driver','association_admin','support','admin','superadmin')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant insert (user_id, display_name) on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;
create policy profiles_read_own on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy profiles_create_own on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id and role = 'passenger');
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
commit;
-- Comprobacion estructural (no sustituye pruebas con dos usuarios reales de prueba).
select schemaname, tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename = 'profiles';
select policyname, cmd, roles from pg_policies
where schemaname = 'public' and tablename = 'profiles' order by policyname;
select
 has_column_privilege('authenticated','public.profiles','role','UPDATE') as authenticated_can_change_role,
 has_column_privilege('authenticated','public.profiles','role','INSERT') as authenticated_can_insert_role,
 has_table_privilege('anon','public.profiles','SELECT') as anon_can_read_profiles;
