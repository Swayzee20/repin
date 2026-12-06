-- Competitions M1: FORCE RLS and SELECT-only client access for competition_checkins.
-- Apply after Drizzle 0025_competition_checkins.sql.
--
-- The API uses a role that bypasses RLS. These policies close direct
-- PostgREST access with the publishable key.
--
-- competition_checkins: SELECT only when the viewer is not blocked from the
-- row's user, private.competition_visible_to is true, and the parent
-- competition is approved. Copied from competition_entries_select_member
-- so the whole crew can read check-in progress before joining (D7).
--
-- Writes stay on DATABASE_URL. authenticated is granted SELECT only; there
-- are no insert/update/delete policies. Never disable RLS. Never grant
-- BYPASSRLS.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
-- Insert verified API-role override here, if needed, before the preflight.
do $$
declare
  app_table text;
  required_column text;
  api_role_name text := coalesce(nullif(current_setting('repin.visibility_api_role',true),''),current_user);
  api_oid oid;
begin
  if to_regprocedure('auth.uid()') is null then
    raise exception
      'auth.uid() is required. Apply this migration on Supabase, where the auth schema already exists.';
  end if;

  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'anon')
     or not exists (select 1 from pg_catalog.pg_roles where rolname = 'authenticated') then
    raise exception
      'Supabase roles anon and authenticated are required before enabling row level security.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_roles
    where rolname = current_user and (rolsuper or rolbypassrls)
  ) then
    raise exception
      'Applying owner must already bypass FORCE RLS; do not add BYPASSRLS';
  end if;

  select oid into api_oid
  from pg_catalog.pg_roles
  where rolname = api_role_name and (rolsuper or rolbypassrls);
  if api_oid is null or api_role_name in ('anon', 'authenticated') then
    raise exception 'Verify existing privileged DATABASE_URL role';
  end if;
  if pg_catalog.pg_has_role('authenticated', api_oid, 'MEMBER')
     or pg_catalog.pg_has_role('anon', api_oid, 'MEMBER') then
    raise exception 'Client must not inherit/assume API role';
  end if;

  if to_regclass('public.competitions') is null
     or to_regclass('public.competition_entries') is null
     or to_regclass('public.competition_checkins') is null then
    raise exception
      'Apply Drizzle 0025_competition_checkins.sql first.';
  end if;

  foreach required_column in array array['goal_days', 'auto_credit', 'allow_manual'] loop
    if not exists (
      select 1 from pg_catalog.pg_attribute
      where attrelid = 'public.competitions'::regclass
        and attname = required_column
        and not attisdropped
    ) then
      raise exception
        'Apply Drizzle 0025_competition_checkins.sql including competitions.% first.',
        required_column;
    end if;
  end loop;

  foreach required_column in array array[
    'competition_id','user_id','group_id','local_date','source','workout_id','created_at'
  ] loop
    if not exists (
      select 1 from pg_catalog.pg_attribute
      where attrelid = 'public.competition_checkins'::regclass
        and attname = required_column
        and not attisdropped
    ) then
      raise exception
        'Apply Drizzle 0025_competition_checkins.sql including competition_checkins.% first.',
        required_column;
    end if;
  end loop;

  if to_regprocedure('private.competition_visible_to(uuid, uuid)') is null
     or to_regprocedure('private.is_blocked_between(uuid, uuid)') is null then
    raise exception
      'Competition visibility helpers are required. Apply 20261204020230_competitions.sql first.';
  end if;

  foreach app_table in array array['competitions', 'competition_entries', 'competition_checkins'] loop
    if exists (
      select 1 from pg_catalog.pg_class as c
      join pg_catalog.pg_roles as owner on owner.oid = c.relowner
      where c.oid = to_regclass('public.' || app_table)
        and (
          owner.rolname in ('anon', 'authenticated')
          or pg_catalog.pg_has_role('anon', owner.oid, 'MEMBER')
          or pg_catalog.pg_has_role('authenticated', owner.oid, 'MEMBER')
        )
    ) then
      raise exception
        'Table owner of % must not be a client role or assumable by anon/authenticated', app_table;
    end if;
  end loop;
end $$;

alter table public.competition_checkins enable row level security;
alter table public.competition_checkins force row level security;

revoke all on table public.competition_checkins from public, anon, authenticated;

grant select on table public.competition_checkins to authenticated;

drop policy if exists competition_checkins_select_member on public.competition_checkins;
create policy competition_checkins_select_member
on public.competition_checkins
for select
to authenticated
using (
  not private.is_blocked_between(auth.uid(), user_id)
  and private.competition_visible_to(auth.uid(), competition_id)
  and exists (
    select 1
    from public.competitions as parent
    where parent.id = competition_checkins.competition_id
      and parent.approval_status = 'approved'
  )
);

drop policy if exists competition_checkins_insert on public.competition_checkins;
drop policy if exists competition_checkins_update on public.competition_checkins;
drop policy if exists competition_checkins_delete on public.competition_checkins;

commit;
