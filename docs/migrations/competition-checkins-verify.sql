-- READ-ONLY post-apply verification; NOT a migration. Executes no application writes.
-- Run only after Josue applies 0025 + 20261207000000. Review mismatches, never auto-fix them.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';

SELECT current_database() AS database_name, current_user AS inspecting_role,
       r.rolsuper, r.rolbypassrls
FROM pg_catalog.pg_roles r WHERE r.rolname = current_user;

WITH expected(table_name) AS (VALUES
  ('competitions'),
  ('competition_entries'),
  ('competition_checkins')
)
SELECT e.table_name, c.oid IS NOT NULL AS table_exists,
       c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced
FROM expected e
LEFT JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = e.table_name
ORDER BY e.table_name;

SELECT a.attname AS column_name, pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
       a.attnotnull AS not_null, pg_catalog.pg_get_expr(d.adbin, d.adrelid) AS column_default
FROM pg_catalog.pg_attribute AS a
LEFT JOIN pg_catalog.pg_attrdef AS d
  ON d.adrelid = a.attrelid AND d.adnum = a.attnum
WHERE a.attrelid = 'public.competitions'::regclass
  AND a.attname IN ('goal_days', 'auto_credit', 'allow_manual')
  AND NOT a.attisdropped
ORDER BY a.attname;

SELECT a.attname AS column_name, pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
       a.attnotnull AS not_null
FROM pg_catalog.pg_attribute AS a
WHERE a.attrelid = 'public.competition_checkins'::regclass
  AND a.attname IN (
    'competition_id', 'user_id', 'group_id', 'local_date',
    'source', 'workout_id', 'created_at'
  )
  AND NOT a.attisdropped
ORDER BY a.attname;

-- A postgres-like owner with BYPASSRLS is OK (hosted postgres).
-- A client-assumable owner is not. owner_client_assumable must be false.
SELECT c.relname AS table_name,
       owner.rolname AS owner_role,
       owner.rolsuper,
       owner.rolbypassrls,
       owner.rolname IN ('anon', 'authenticated')
         OR pg_catalog.pg_has_role('anon', owner.oid, 'MEMBER')
         OR pg_catalog.pg_has_role('authenticated', owner.oid, 'MEMBER')
         AS owner_client_assumable
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_roles AS owner ON owner.oid = c.relowner
WHERE n.nspname = 'public'
  AND c.relname IN ('competitions', 'competition_entries', 'competition_checkins')
ORDER BY c.relname;

SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('competitions', 'competition_entries', 'competition_checkins')
ORDER BY tablename, cmd, policyname;

SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'public.competitions'::regclass
  AND conname IN (
    'competitions_kind_check',
    'competitions_metric_check',
    'competitions_kind_metric_check',
    'competitions_window_check',
    'competitions_goal_days_check'
  )
ORDER BY conname;

SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'public.competition_checkins'::regclass
ORDER BY conname;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'competition_checkins'
ORDER BY indexname;

SELECT
  has_table_privilege('anon', 'public.competition_checkins', 'select') AS anon_checkins_select,
  has_table_privilege('anon', 'public.competition_checkins', 'insert') AS anon_checkins_insert,
  has_table_privilege('authenticated', 'public.competition_checkins', 'select') AS user_checkins_select,
  has_table_privilege('authenticated', 'public.competition_checkins', 'insert') AS user_checkins_insert,
  has_table_privilege('authenticated', 'public.competition_checkins', 'update') AS user_checkins_update,
  has_table_privilege('authenticated', 'public.competition_checkins', 'delete') AS user_checkins_delete,
  has_table_privilege('authenticated', 'public.competitions', 'select') AS user_competitions_select,
  has_table_privilege('authenticated', 'public.competitions', 'insert') AS user_competitions_insert;

SELECT count(*)::int AS existing_competitions,
       count(*) FILTER (WHERE goal_days IS NOT NULL)::int AS competitions_with_goal_days,
       count(*) FILTER (WHERE kind = 'checkin')::int AS checkin_competitions
FROM public.competitions;

ROLLBACK;
