-- READ-ONLY post-apply verification; NOT a migration. Executes no application writes.
-- Run only after Josue applies 0024 + 20261204020230. Review mismatches, never auto-fix them.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';

SELECT current_database() AS database_name, current_user AS inspecting_role,
       r.rolsuper, r.rolbypassrls
FROM pg_catalog.pg_roles r WHERE r.rolname = current_user;

WITH expected(table_name) AS (VALUES
  ('competitions'),
  ('competition_entries')
)
SELECT e.table_name, c.oid IS NOT NULL AS table_exists,
       c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced
FROM expected e
LEFT JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = e.table_name
ORDER BY e.table_name;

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
  AND c.relname IN ('competitions', 'competition_entries')
ORDER BY c.relname;

SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('competitions', 'competition_entries')
ORDER BY tablename, cmd, policyname;

SELECT n.nspname AS schema, p.proname,
       pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef AS security_definer,
       p.provolatile,
       p.proconfig,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE (n.nspname, p.proname) IN (
  ('private', 'is_group_owner'),
  ('private', 'competition_visible_to')
)
ORDER BY n.nspname, p.proname;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'competitions'
  AND indexname = 'competitions_group_creator_pending_unique';

SELECT
  has_table_privilege('anon', 'public.competitions', 'select') AS anon_competitions_select,
  has_table_privilege('anon', 'public.competitions', 'insert') AS anon_competitions_insert,
  has_table_privilege('anon', 'public.competition_entries', 'select') AS anon_entries_select,
  has_table_privilege('anon', 'public.competition_entries', 'insert') AS anon_entries_insert,
  has_table_privilege('authenticated', 'public.competitions', 'select') AS user_competitions_select,
  has_table_privilege('authenticated', 'public.competitions', 'insert') AS user_competitions_insert,
  has_table_privilege('authenticated', 'public.competitions', 'update') AS user_competitions_update,
  has_table_privilege('authenticated', 'public.competitions', 'delete') AS user_competitions_delete,
  has_table_privilege('authenticated', 'public.competition_entries', 'select') AS user_entries_select,
  has_table_privilege('authenticated', 'public.competition_entries', 'insert') AS user_entries_insert,
  has_table_privilege('authenticated', 'public.competition_entries', 'update') AS user_entries_update,
  has_table_privilege('authenticated', 'public.competition_entries', 'delete') AS user_entries_delete;

SELECT conname
FROM pg_constraint
WHERE conrelid = 'public.competitions'::regclass
  AND conname IN (
    'competitions_kind_metric_check',
    'competitions_window_check',
    'competitions_scheduled_until_approved_check',
    'competitions_sport_filter_check',
    'competitions_id_group_id_unique'
  )
ORDER BY conname;

ROLLBACK;
