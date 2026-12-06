# Check-in challenges — apply 0025 + RLS

Do not merge the accompanying PR until this migration has been applied to
live Supabase (after a backup). Apply M1 first, then merge.

Do not run it from CI or this PR. Do not apply it from an agent environment.
Do not use hosted credentials from an agent environment.

This **adds** `competitions.goal_days`, `competitions.auto_credit`,
`competitions.allow_manual`, widens `kind`/`metric`/`window` CHECKs to
accept `checkin` / `checkin_days`, and creates `competition_checkins` with
FORCE RLS and SELECT-only client access. Existing `competitions` /
`competition_entries` rows are unchanged (new booleans default
`auto_credit=false`, `allow_manual=true`; `goal_days` stays null).

Confirm migration 0024 / `20261204020230_competitions` is already applied
before you start.

## Apply order

1. **Diagnose** (read-only).
2. **Backup** the target database.
3. **Drizzle 0025** — `packages/db/drizzle/0025_competition_checkins.sql`.
4. **RLS** — `supabase/migrations/20261207000000_competition_checkins.sql`
   via `apply_migration` or `psql` (not the SQL editor).
5. **Post-apply verification** — run
   [`competition-checkins-verify.sql`](./competition-checkins-verify.sql)
   (`BEGIN READ ONLY` … `ROLLBACK`) and share the output.

The Supabase SQL editor and `drizzle-kit migrate` (`pnpm --filter @repin/db
db:migrate`) each run in a **single transaction**. If a run fails, Postgres
rolls it back.

`drizzle-kit migrate` may hide the real Postgres error behind a generic
failure. If path A fails, use `psql` (path B) and insert the 0025 row into
`drizzle.__drizzle_migrations`. That path is supported.

If the live `DATABASE_URL` role is not the applying role, insert
`SET LOCAL repin.visibility_api_role = 'verified_existing_role'` after `BEGIN`
and before the preflight in the RLS file. Never grant `BYPASSRLS` to make the
preflight pass. A hosted `postgres` table owner with `BYPASSRLS` is expected;
do not treat that as a failure.

## 0. Diagnose (read-only)

Changes nothing.

```sql
-- READ-ONLY. Safe to run in the Supabase SQL editor. Changes nothing.
select
  to_regclass('public.competitions')                          as competitions_table,
  to_regclass('public.competition_entries')                   as entries_table,
  to_regclass('public.competition_checkins')                  as checkins_table,
  to_regclass('drizzle.__drizzle_migrations')                 as drizzle_tracking_table,
  to_regprocedure('private.competition_visible_to(uuid,uuid)') as competition_visible_to,
  exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.competitions'::regclass
      and attname = 'goal_days'
      and not attisdropped
  ) as has_goal_days,
  exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.competitions'::regclass
      and attname = 'auto_credit'
      and not attisdropped
  ) as has_auto_credit,
  exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.competitions'::regclass
      and attname = 'allow_manual'
      and not attisdropped
  ) as has_allow_manual;
```

If `drizzle_tracking_table` is not null, run this second read-only query. Do not
run it when tracking is missing: PostgreSQL still parses
`drizzle.__drizzle_migrations` inside `EXISTS` even when guarded by
`to_regclass`.

```sql
-- READ-ONLY. Run only when drizzle_tracking_table is not null.
select id, hash, created_at
from drizzle.__drizzle_migrations
order by created_at desc;
```

Confirm 0024 / `20261204020230_competitions` is already applied.
Confirm the applying role already bypasses FORCE RLS. Do not add `BYPASSRLS`.

If `checkins_table` is already present, stop and inspect. This migration
is additive and should not be applied twice.

## 1. Apply Drizzle 0025

**Pick one.**

### A. `db:migrate` (preferred when Drizzle tracking is already in use)

Export `DATABASE_URL` for the **target** Supabase database (not a local agent
or CI database):

```bash
export DATABASE_URL=postgresql://postgres:...@.../postgres
pnpm --filter @repin/db db:migrate
```

That applies every pending Drizzle migration, including
`0025_competition_checkins`, and records 0025 in
`drizzle.__drizzle_migrations`. Compare the applying-tool hash of the 0025
file; never invent a hash.

### B. `psql` (supported)

Paste `packages/db/drizzle/0025_competition_checkins.sql` inside a
transaction if diagnose showed 0025 missing from tracking, then record 0025
in `drizzle.__drizzle_migrations` the same way drizzle-kit would (hash of
that SQL file, `created_at` matching how drizzle-kit watermarks journal
`when` values). Do not invent a hash or a wall-clock `created_at`. Prefer A
when it reports the real Postgres error; use B when `db:migrate` hides it.

Copy-pasteable wrapper:

```sql
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
-- paste packages/db/drizzle/0025_competition_checkins.sql here
commit;
```

0025 recreates `competitions_kind_check`, `competitions_metric_check`,
`competitions_kind_metric_check`, and `competitions_window_check` as
`NOT VALID` then `VALIDATE` (momentary lock; existing timed/race/test rows
stay valid). New columns are additive; no backfill.

## 2. Apply RLS

Apply `supabase/migrations/20261207000000_competition_checkins.sql` with
`apply_migration` or `psql`. The Supabase SQL editor can fail on `DO`
blocks that contain `declare` / `execute`; do not paste this file there.
Every `DO` block uses plain `$$`. It:

- preflights `auth.uid()`, `anon` / `authenticated`, the 0025 table and
  columns, competition visibility helpers, the existing privileged API
  role, and that the table owner is not `anon` / `authenticated` or
  assumable by them. A postgres-like owner with `BYPASSRLS` is OK.
- ENABLE + FORCE RLS on `competition_checkins`
- grants SELECT only to `authenticated`; revokes all from `anon`
- adds SELECT policy `competition_checkins_select_member` only (copied from
  `competition_entries_select_member`); no insert/update/delete policies or
  grants
- never disables RLS and never grants `BYPASSRLS`

If the preflight raises, stop and inspect. Do not transfer function ownership
or grant `BYPASSRLS` to force it through.

## 3. Verify RLS (read-only)

Run the full script:

[`docs/migrations/competition-checkins-verify.sql`](./competition-checkins-verify.sql)

It is `BEGIN READ ONLY` … `ROLLBACK`. Review mismatches; never auto-fix them.
Share the output with the PR author / Josue.

Expected highlights:

- `competition_checkins` exists; ENABLE and FORCE true. `competitions` still
  ENABLE + FORCE.
- New competitions columns exist: `goal_days`, `auto_credit`, `allow_manual`.
- Table owners may be hosted `postgres` (`rolbypassrls` true, `rolsuper`
  false). That is expected. `owner_client_assumable` must be false.
- `authenticated` has SELECT only on `competition_checkins`; `anon` has no
  privileges. No insert/update/delete.
- Policy: `competition_checkins_select_member`, SELECT only.
- Recreated CHECKs include `checkin` / `checkin_days`; `competitions_goal_days_check`
  exists.

## Rollback

This is an additive migration. Nothing else depends on the new table or
columns yet. Drop in reverse order:

```sql
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

drop policy if exists competition_checkins_select_member on public.competition_checkins;
drop table if exists public.competition_checkins;

alter table public.competitions drop constraint if exists competitions_goal_days_check;
alter table public.competitions drop constraint if exists competitions_kind_check;
alter table public.competitions drop constraint if exists competitions_metric_check;
alter table public.competitions drop constraint if exists competitions_kind_metric_check;
alter table public.competitions drop constraint if exists competitions_window_check;

alter table public.competitions
  add constraint competitions_kind_check
  check (kind in ('timed', 'race', 'test')) not valid;
alter table public.competitions validate constraint competitions_kind_check;

alter table public.competitions
  add constraint competitions_metric_check
  check (metric in (
    'workout_count', 'distance', 'minutes', 'active_days',
    'max_reps', 'heaviest_single', 'fastest_time'
  )) not valid;
alter table public.competitions validate constraint competitions_metric_check;

alter table public.competitions
  add constraint competitions_kind_metric_check
  check (
    (
      kind = 'timed'
      and metric in ('workout_count', 'distance', 'minutes', 'active_days')
      and target_value is null
    ) or (
      kind = 'race'
      and metric in ('distance', 'minutes', 'workout_count')
      and target_value is not null
      and target_value > 0
    ) or (
      kind = 'test'
      and metric in ('max_reps', 'heaviest_single', 'fastest_time')
      and target_value is null
    )
  ) not valid;
alter table public.competitions validate constraint competitions_kind_metric_check;

alter table public.competitions
  add constraint competitions_window_check
  check (
    (kind = 'race' and ends_at is null)
    or (
      kind in ('timed', 'test')
      and ends_at is not null
      and ends_at > starts_at
      and ends_at <= starts_at + interval '31 days 1 hour'
    )
  ) not valid;
alter table public.competitions validate constraint competitions_window_check;

alter table public.competitions drop column if exists goal_days;
alter table public.competitions drop column if exists auto_credit;
alter table public.competitions drop column if exists allow_manual;

commit;
```

Rollback fails if any `kind='checkin'` row exists (the restored CHECKs reject
it). Inspect first. No `CASCADE` on unrelated objects, no disabling RLS, no
deleting migration tracking unless Josue asks. Do not run a rollback from
this PR.
