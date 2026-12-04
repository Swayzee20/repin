# Competitions — apply 0024 + RLS

Already applied on the target Supabase project (see below). Do not run it
from CI or this PR. Do not apply it from an agent environment. Do not use
hosted credentials from an agent environment.

This **adds** `competitions` and `competition_entries`, plus
`private.is_group_owner` and `private.competition_visible_to`. It does not
alter any existing table, policy, or data.

Confirm migrations 0021–0023 (general posts and account deletion) are already
applied before you start.

## Applied on live Dec 3, 2026

The target Supabase project already has:

- Drizzle `0024_competitions` via the SQL editor, plus an insert into
  `drizzle.__drizzle_migrations`.
- The RLS file via Supabase `apply_migration` as version `20261204020230`
  (name: `competitions`). Live used this file's text without the top-level
  `begin`/`commit` wrapper.

The Supabase SQL editor can fail on `DO` blocks that contain `declare` /
`execute`. Prefer `apply_migration` or `psql` for this file.

## Apply order

1. **Diagnose** (read-only).
2. **Backup** the target database.
3. **Drizzle 0024** — `packages/db/drizzle/0024_competitions.sql`.
4. **RLS** — `supabase/migrations/20261204020230_competitions.sql`
   via `apply_migration` or `psql` (not the SQL editor).
5. **Post-apply verification** — run
   [`competitions-verify.sql`](./competitions-verify.sql)
   (`BEGIN READ ONLY` … `ROLLBACK`) and share the output.

The Supabase SQL editor and `drizzle-kit migrate` (`pnpm --filter @repin/db
db:migrate`) each run in a **single transaction**. If a run fails, Postgres
rolls it back.

`drizzle-kit migrate` may hide the real Postgres error behind a generic
failure. If path A fails, use the SQL editor (path B) and insert the 0024
row into `drizzle.__drizzle_migrations`. That path is supported.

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
  to_regclass('public.groups')                                as groups_table,
  to_regclass('drizzle.__drizzle_migrations')                 as drizzle_tracking_table,
  to_regprocedure('private.is_group_member(uuid)')            as is_group_member,
  to_regprocedure('private.is_blocked_between(uuid,uuid)')    as is_blocked_between,
  to_regprocedure('private.is_group_owner(uuid)')             as is_group_owner,
  to_regprocedure('private.competition_visible_to(uuid,uuid)') as competition_visible_to;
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

Confirm 0021 / `20261112000000_general_posts` and 0022–0023 /
`20261114180000_account_deletion` are already applied.
Confirm the applying role already bypasses FORCE RLS. Do not add `BYPASSRLS`.

If `competitions_table` is already present, stop and inspect. This migration
is additive and should not be applied twice.

## 1. Apply Drizzle 0024

**Pick one.**

### A. `db:migrate` (preferred when Drizzle tracking is already in use)

Export `DATABASE_URL` for the **target** Supabase database (not a local agent
or CI database):

```bash
export DATABASE_URL=postgresql://postgres:...@.../postgres
pnpm --filter @repin/db db:migrate
```

That applies every pending Drizzle migration, including
`0024_competitions`, and records 0024 in
`drizzle.__drizzle_migrations`. Compare the applying-tool hash of the 0024
file; never invent a hash.

### B. SQL editor (supported)

Paste `packages/db/drizzle/0024_competitions.sql` if diagnose showed 0024
missing from tracking, then record 0024 in `drizzle.__drizzle_migrations`
the same way drizzle-kit would (hash of that SQL file, `created_at` matching
how drizzle-kit watermarks journal `when` values). Do not invent a hash or a
wall-clock `created_at`. Prefer A when it reports the real Postgres error;
use B when `db:migrate` hides it.

## 2. Apply RLS

Apply `supabase/migrations/20261204020230_competitions.sql` with
`apply_migration` or `psql`. The Supabase SQL editor can fail on `DO`
blocks that contain `declare` / `execute`; do not paste this file there.
Every `DO` block uses plain `$$` (not named tags like `$preflight$` or
`$api_grants$`). It:

- preflights `auth.uid()`, `anon` / `authenticated`, the 0024 tables and
  columns, crew helpers, the existing privileged API role, and that the
  table owner is not `anon` / `authenticated` or assumable by them. A
  postgres-like owner with `BYPASSRLS` is OK.
- adds `private.is_group_owner` (live owner membership, crew not closed)
- adds `private.competition_visible_to` (approved for members; pending /
  declined / expired for the creator; pending for the current owner)
- ENABLE + FORCE RLS on both tables
- grants SELECT only to `authenticated`; revokes all from `anon`
- adds SELECT policies only; no insert/update/delete policies or grants
- grants execute on both helpers to `authenticated` (SELECT policies call
  them) and to the applying / `repin.visibility_api_role` privileged role;
  `anon` has no execute. Direct authenticated calls cannot probe another
  viewer: `competition_visible_to` requires `viewer = auth.uid()` when a
  JWT is set
- never disables RLS and never grants `BYPASSRLS`

If the preflight raises, stop and inspect. Do not transfer function ownership
or grant `BYPASSRLS` to force it through.

## 3. Verify RLS (read-only)

Run the full script:

[`docs/migrations/competitions-verify.sql`](./competitions-verify.sql)

It is `BEGIN READ ONLY` … `ROLLBACK`. Review mismatches; never auto-fix them.
Share the output with the PR author / Josue.

Expected highlights:

- Both tables exist; ENABLE and FORCE true.
- Table owners may be hosted `postgres` (`rolbypassrls` true, `rolsuper`
  false). That is expected. `owner_client_assumable` must be false.
- `authenticated` has SELECT only; `anon` has no privileges.
- Policies: `competitions_select_visible` and
  `competition_entries_select_member`, SELECT only.
- Helpers are SECURITY DEFINER, STABLE, empty `search_path`.
- `is_group_owner` and `competition_visible_to` are executable by
  `authenticated` (needed for the SELECT policies). `anon` cannot execute
  either. Direct calls as `authenticated` still cannot probe another
  viewer's id: the helper requires `viewer = auth.uid()` when a JWT is set.
- Unique partial index
  `competitions_group_creator_pending_unique` exists.

## Rollback

This is an additive migration. Nothing else depends on these tables yet.
Drop in reverse order:

1. Drop policies on `competition_entries` and `competitions` (or drop the
   tables, which drops the policies).
2. Drop `public.competition_entries`.
3. Drop `public.competitions`.
4. Drop `private.competition_visible_to(uuid, uuid)`.
5. Drop `private.is_group_owner(uuid)`.

No `CASCADE` on unrelated objects, no disabling RLS, no deleting migration
tracking unless Josue asks. Do not run a rollback from this PR.
