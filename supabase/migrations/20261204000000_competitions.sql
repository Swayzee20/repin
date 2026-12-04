-- Competitions M-C1: helpers, FORCE RLS, and SELECT-only client access.
-- Apply after Drizzle 0024_competitions.sql.
--
-- The API uses a role that bypasses RLS. These policies close direct
-- PostgREST access with the publishable key.
--
-- competitions: SELECT only when private.competition_visible_to(auth.uid(), id)
-- is true (approved for active members of an open crew; pending/declined/
-- expired for the creator; pending for the current owner). withdrawn is
-- visible to nobody.
-- competition_entries: SELECT only for active members of an approved,
-- visible competition, hiding blocked users both ways. Entries of
-- unapproved competitions are unreadable.
--
-- Writes stay on DATABASE_URL. authenticated is granted SELECT only; there
-- are no insert/update/delete policies. Never disable RLS. Never grant
-- BYPASSRLS.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
-- Insert verified API-role override here, if needed, before the preflight.
do $preflight$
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
     or to_regclass('public.competition_entries') is null then
    raise exception
      'Apply Drizzle 0024_competitions.sql first.';
  end if;

  foreach required_column in array array[
    'group_id','created_by','title','kind','metric','sport_filter',
    'min_minutes_per_day','target_value','movement_id','movement_name','pr_key',
    'display_unit','time_zone','starts_at','ends_at','join_closes_at',
    'credit_closes_at','state','settled_at','cancelled_at','approval_status',
    'requested_at','decided_at','decided_by','source_competition_id'
  ] loop
    if not exists (
      select 1 from pg_catalog.pg_attribute
      where attrelid = 'public.competitions'::regclass
        and attname = required_column
        and not attisdropped
    ) then
      raise exception
        'Apply Drizzle 0024_competitions.sql including competitions.% first.',
        required_column;
    end if;
  end loop;

  foreach required_column in array array[
    'competition_id','user_id','group_id','joined_at','withdrawn_at',
    'removed_by','removed_at','final_value','final_rank','reached_at',
    'source_session_id'
  ] loop
    if not exists (
      select 1 from pg_catalog.pg_attribute
      where attrelid = 'public.competition_entries'::regclass
        and attname = required_column
        and not attisdropped
    ) then
      raise exception
        'Apply Drizzle 0024_competitions.sql including competition_entries.% first.',
        required_column;
    end if;
  end loop;

  if to_regprocedure('private.is_group_member(uuid)') is null
     or to_regprocedure('private.is_blocked_between(uuid, uuid)') is null then
    raise exception
      'Crew visibility helpers are required. Apply 20261106000000_crew_page.sql and 20261109000000_personal_records.sql first.';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.groups'::regclass
      and attname = 'closed_at'
      and not attisdropped
  ) then
    raise exception 'groups.closed_at is required.';
  end if;

  foreach app_table in array array['competitions', 'competition_entries'] loop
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
end $preflight$;

create or replace function private.is_group_owner(target_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    target_group_id is not null
    and auth.uid() is not null
    and exists (
      select 1
      from public.group_members as membership
      join public.groups as crew
        on crew.id = membership.group_id
      where membership.group_id = target_group_id
        and membership.user_id = auth.uid()
        and membership.role = 'owner'
        and membership.left_at is null
        and crew.closed_at is null
    );
$$;

create or replace function private.competition_visible_to(
  viewer uuid,
  target_competition_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    viewer is not null
    and target_competition_id is not null
    and (auth.uid() is null or viewer = auth.uid())
    and exists (
      select 1
      from public.competitions as competition
      join public.groups as crew
        on crew.id = competition.group_id
      join public.group_members as membership
        on membership.group_id = competition.group_id
       and membership.user_id = viewer
       and membership.left_at is null
      where competition.id = target_competition_id
        and crew.closed_at is null
        and (
          competition.approval_status = 'approved'
          or (
            competition.created_by = viewer
            and competition.approval_status in ('pending', 'declined', 'expired')
          )
          or (
            membership.role = 'owner'
            and competition.approval_status = 'pending'
          )
        )
    );
$$;

do $$
declare
  fn regprocedure;
begin
  for fn in
    select p.oid::regprocedure
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname in ('is_group_owner', 'competition_visible_to')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
  end loop;
end $$;

grant execute on function private.is_group_owner(uuid) to authenticated;
grant execute on function private.competition_visible_to(uuid, uuid) to authenticated;

do $api_grants$
declare
  api_role_name text := coalesce(nullif(current_setting('repin.visibility_api_role', true), ''), current_user);
begin
  execute pg_catalog.format('grant usage on schema private to %I', api_role_name);
  execute pg_catalog.format(
    'grant execute on function private.competition_visible_to(uuid, uuid) to %I',
    api_role_name
  );
  execute pg_catalog.format(
    'grant execute on function private.is_group_owner(uuid) to %I',
    api_role_name
  );
end $api_grants$;

alter table public.competitions enable row level security;
alter table public.competitions force row level security;
alter table public.competition_entries enable row level security;
alter table public.competition_entries force row level security;

revoke all on table public.competitions from public, anon, authenticated;
revoke all on table public.competition_entries from public, anon, authenticated;

grant select on table public.competitions to authenticated;
grant select on table public.competition_entries to authenticated;

drop policy if exists competitions_select_visible on public.competitions;
create policy competitions_select_visible
on public.competitions
for select
to authenticated
using (private.competition_visible_to(auth.uid(), id));

drop policy if exists competition_entries_select_member on public.competition_entries;
create policy competition_entries_select_member
on public.competition_entries
for select
to authenticated
using (
  not private.is_blocked_between(auth.uid(), user_id)
  and private.competition_visible_to(auth.uid(), competition_id)
  and exists (
    select 1
    from public.competitions as parent
    where parent.id = competition_entries.competition_id
      and parent.approval_status = 'approved'
  )
);

drop policy if exists competitions_insert on public.competitions;
drop policy if exists competitions_update on public.competitions;
drop policy if exists competitions_delete on public.competitions;
drop policy if exists competition_entries_insert on public.competition_entries;
drop policy if exists competition_entries_update on public.competition_entries;
drop policy if exists competition_entries_delete on public.competition_entries;

commit;
