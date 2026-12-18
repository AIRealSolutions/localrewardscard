-- Minimal stand-ins for objects a real Supabase project provides, so the
-- migrations can be applied to a plain local Postgres for integration tests.
-- NEVER run this against a real Supabase project.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
grant usage on schema public to anon, authenticated;
