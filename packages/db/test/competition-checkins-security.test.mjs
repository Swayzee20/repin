import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import pg from "pg";

import { assertLocalDatabaseUrl } from "./local-database-guard.mjs";

const { Client } = pg;
const dbPackageRoot = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const sourceUrl = process.env.DATABASE_URL
  ?? "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

assertLocalDatabaseUrl(sourceUrl);

test("M1 SQL never disables RLS or grants BYPASSRLS", async () => {
  const drizzleSql = await readFile(
    path.join(dbPackageRoot, "drizzle/0025_competition_checkins.sql"),
    "utf8",
  );
  const rlsSql = await readFile(
    path.join(repoRoot, "supabase/migrations/20261207000000_competition_checkins.sql"),
    "utf8",
  );
  for (const [label, sqlFile] of [
    ["drizzle", drizzleSql],
    ["rls", rlsSql],
  ]) {
    assert.doesNotMatch(sqlFile, /disable\s+row level security/i, label);
    assert.doesNotMatch(sqlFile, /grant\s+bypassrls/i, label);
    assert.equal(sqlFile.includes("BYPASSRLS"), label === "rls", label);
  }
  assert.match(rlsSql, /drop policy if exists competition_checkins_select_member/);
  assert.match(rlsSql, /competition_entries_select_member/);
  assert.match(rlsSql, /private\.competition_visible_to\(auth\.uid\(\), competition_id\)/);
  assert.match(rlsSql, /not private\.is_blocked_between\(auth\.uid\(\), user_id\)/);
  assert.doesNotMatch(rlsSql, /for insert|for update|for delete/i);
  assert.match(drizzleSql, /NOT VALID/);
  assert.match(drizzleSql, /VALIDATE CONSTRAINT "competitions_kind_check"/);
  assert.match(drizzleSql, /VALIDATE CONSTRAINT "competitions_metric_check"/);
  assert.match(drizzleSql, /VALIDATE CONSTRAINT "competitions_kind_metric_check"/);
  assert.match(drizzleSql, /VALIDATE CONSTRAINT "competitions_window_check"/);
  assert.match(drizzleSql, /workout_sessions/);
});

test("M1 applies cleanly on top of existing competitions rows", async () => {
  const testUrl = await recreateDatabase("repin_checkins_m1_apply_test");
  process.env.DATABASE_URL = testUrl;
  const client = new Client({ connectionString: testUrl });
  await client.connect();

  try {
    await prepareDatabase(client);
    await applyDrizzleThrough(client, "0024_competitions");
    await applySupabaseThrough(client, "20261204020230_competitions.sql");

    const ada = await insertUser(client, "Ada");
    const crewId = await insertCrew(client, ada, "Morning Crew");
    const existingId = crypto.randomUUID();
    await client.query(
      `
        insert into competitions (
          id, group_id, created_by, title, kind, metric, sport_filter,
          display_unit, time_zone, starts_at, ends_at, state, approval_status
        ) values (
          $1, $2, $3, 'Live miles', 'timed', 'distance', 'run',
          'mi', 'America/Chicago', $4, $5, 'active', 'approved'
        )
      `,
      [
        existingId,
        crewId,
        ada,
        "2026-12-01T06:00:00.000Z",
        "2026-12-14T05:59:59.000Z",
      ],
    );
    await client.query(
      `
        insert into competition_entries (competition_id, user_id, group_id, joined_at)
        values ($1, $2, $3, $4)
      `,
      [existingId, ada, crewId, "2026-12-01T06:00:00.000Z"],
    );

    const before = await client.query(
      "select count(*)::int as n from competitions",
    );
    assert.equal(before.rows[0].n, 1);

    await applyDrizzleFile(client, "0025_competition_checkins");
    await applySupabaseFile(client, "20261207000000_competition_checkins.sql");

    const after = await client.query(`
      select id, kind, metric, goal_days, auto_credit, allow_manual
      from competitions where id = $1
    `, [existingId]);
    assert.equal(after.rows.length, 1);
    assert.equal(after.rows[0].kind, "timed");
    assert.equal(after.rows[0].metric, "distance");
    assert.equal(after.rows[0].goal_days, null);
    assert.equal(after.rows[0].auto_credit, false);
    assert.equal(after.rows[0].allow_manual, true);

    const entries = await client.query(
      "select user_id from competition_entries where competition_id = $1",
      [existingId],
    );
    assert.equal(entries.rows.length, 1);

    const checkinsPresent = await client.query(
      "select to_regclass('public.competition_checkins') is not null as present",
    );
    assert.equal(checkinsPresent.rows[0].present, true);
  } finally {
    await client.end();
  }
});

test("competition_checkins RLS, grants, constraints, uniqueness, and cascades", async () => {
  const testUrl = await recreateDatabase("repin_checkins_security_test");
  process.env.DATABASE_URL = testUrl;
  const client = new Client({ connectionString: testUrl });
  await client.connect();

  try {
    await prepareDatabase(client);
    await runDrizzleMigrate(testUrl);
    await applySupabaseMigrations(client);
    await createBypassRole(client);

    const db = await import("../src/index.ts");
    const ada = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Ada" });
    const maya = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Maya" });
    const byron = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Byron" });
    const outsider = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Outsider" });
    const crew = await db.createGroup({ ownerId: ada.id, name: "Morning Crew" });
    await db.joinGroup({ userId: maya.id, groupId: crew.id, inviteCode: crew.inviteCode });
    await db.joinGroup({ userId: byron.id, groupId: crew.id, inviteCode: crew.inviteCode });

    const timedId = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Live miles",
      approvalStatus: "approved",
      state: "active",
    });
    const checkinId = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "30-day run",
      kind: "checkin",
      metric: "checkin_days",
      sportFilter: "run",
      displayUnit: null,
      goalDays: 20,
      autoCredit: true,
      allowManual: true,
      approvalStatus: "approved",
      state: "active",
    });

    await insertEntry(client, {
      competitionId: timedId,
      userId: ada.id,
      groupId: crew.id,
    });
    await insertEntry(client, {
      competitionId: checkinId,
      userId: ada.id,
      groupId: crew.id,
    });
    await insertEntry(client, {
      competitionId: checkinId,
      userId: maya.id,
      groupId: crew.id,
    });

    const defaults = await client.query(
      "select goal_days, auto_credit, allow_manual from competitions where id = $1",
      [timedId],
    );
    assert.equal(defaults.rows[0].goal_days, null);
    assert.equal(defaults.rows[0].auto_credit, false);
    assert.equal(defaults.rows[0].allow_manual, true);

    await insertCheckin(client, {
      competitionId: checkinId,
      userId: maya.id,
      groupId: crew.id,
      localDate: "2026-12-02",
      source: "manual",
    });

    const visibleTo = async (userId) => columnAs(
      client,
      "authenticated",
      userId,
      "select user_id from competition_checkins where competition_id = $1 order by user_id",
      [checkinId],
      "user_id",
    );

    assert.deepEqual(await visibleTo(ada.id), [maya.id]);
    assert.deepEqual(await visibleTo(maya.id), [maya.id]);
    assert.deepEqual(await visibleTo(byron.id), [maya.id]);
    assert.deepEqual(await visibleTo(outsider.id), []);

    await db.blockUserForMember({ blockerId: ada.id, blockedId: maya.id });
    assert.deepEqual(await visibleTo(ada.id), []);
    assert.deepEqual(await visibleTo(maya.id), [maya.id]);
    assert.deepEqual(await visibleTo(byron.id), [maya.id]);
    await db.unblockUserForMember({ blockerId: ada.id, blockedId: maya.id });
    assert.deepEqual(await visibleTo(ada.id), [maya.id]);

    await expectDenied(
      client,
      "anon",
      null,
      "select user_id from competition_checkins",
      [],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "insert into competition_checkins (competition_id, user_id, group_id, local_date, source) values ($1, $2, $3, '2026-12-03', 'manual')",
      [checkinId, ada.id, crew.id],
      /permission denied|row-level security/i,
    );
    await expectDenied(
      client,
      "authenticated",
      maya.id,
      "update competition_checkins set source = 'workout' where competition_id = $1 and user_id = $2",
      [checkinId, maya.id],
      /permission denied|row-level security/i,
    );
    await expectDenied(
      client,
      "authenticated",
      maya.id,
      "delete from competition_checkins where competition_id = $1 and user_id = $2",
      [checkinId, maya.id],
      /permission denied|row-level security/i,
    );

    const grants = await client.query(`
      select
        has_table_privilege('anon', 'public.competition_checkins', 'select') as anon_select,
        has_table_privilege('anon', 'public.competition_checkins', 'insert') as anon_insert,
        has_table_privilege('authenticated', 'public.competition_checkins', 'select') as user_select,
        has_table_privilege('authenticated', 'public.competition_checkins', 'insert') as user_insert,
        has_table_privilege('authenticated', 'public.competition_checkins', 'update') as user_update,
        has_table_privilege('authenticated', 'public.competition_checkins', 'delete') as user_delete
    `);
    const privilege = grants.rows[0];
    assert.equal(privilege.anon_select, false);
    assert.equal(privilege.anon_insert, false);
    assert.equal(privilege.user_select, true);
    assert.equal(privilege.user_insert, false);
    assert.equal(privilege.user_update, false);
    assert.equal(privilege.user_delete, false);

    const protection = await client.query(`
      select
        c.relname,
        c.relrowsecurity,
        c.relforcerowsecurity,
        owner.rolname in ('anon', 'authenticated')
          or pg_has_role('anon', owner.oid, 'MEMBER')
          or pg_has_role('authenticated', owner.oid, 'MEMBER')
          as owner_client_assumable
      from pg_class as c
      join pg_namespace as n on n.oid = c.relnamespace
      join pg_roles as owner on owner.oid = c.relowner
      where n.nspname = 'public'
        and c.relname = 'competition_checkins'
    `);
    assert.equal(protection.rows.length, 1);
    assert.equal(protection.rows[0].relrowsecurity, true);
    assert.equal(protection.rows[0].relforcerowsecurity, true);
    assert.equal(protection.rows[0].owner_client_assumable, false);

    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Bad kind metric",
      kind: "checkin",
      metric: "distance",
      sportFilter: "run",
      displayUnit: "mi",
      goalDays: 20,
      approvalStatus: "approved",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Timed checkin metric",
      kind: "timed",
      metric: "checkin_days",
      sportFilter: null,
      displayUnit: null,
      goalDays: 20,
      approvalStatus: "approved",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Checkin no goal",
      kind: "checkin",
      metric: "checkin_days",
      sportFilter: "run",
      displayUnit: null,
      goalDays: null,
      approvalStatus: "approved",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Timed with goal",
      kind: "timed",
      metric: "workout_count",
      sportFilter: null,
      displayUnit: null,
      goalDays: 10,
      approvalStatus: "approved",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Goal too big",
      kind: "checkin",
      metric: "checkin_days",
      sportFilter: "run",
      displayUnit: null,
      goalDays: 31,
      startsAt: "2026-12-01T06:00:00.000Z",
      endsAt: "2026-12-14T05:59:59.000Z",
      approvalStatus: "approved",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Goal zero",
      kind: "checkin",
      metric: "checkin_days",
      sportFilter: "run",
      displayUnit: null,
      goalDays: 0,
      approvalStatus: "approved",
    });

    const anyWorkoutId = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "30-day workout",
      kind: "checkin",
      metric: "checkin_days",
      sportFilter: null,
      displayUnit: null,
      goalDays: 20,
      autoCredit: true,
      allowManual: false,
      approvalStatus: "approved",
      state: "scheduled",
    });
    assert.ok(anyWorkoutId);

    await assert.rejects(
      () => insertCheckin(client, {
        competitionId: checkinId,
        userId: maya.id,
        groupId: crew.id,
        localDate: "2026-12-04",
        source: "tap",
      }),
      (error) => error.code === "23514",
    );
    await assert.rejects(
      () => insertCheckin(client, {
        competitionId: checkinId,
        userId: maya.id,
        groupId: crew.id,
        localDate: "2026-12-02",
        source: "manual",
      }),
      (error) => error.code === "23505",
    );

    const posted = await db.createWorkoutForMember({
      userId: maya.id,
      displayName: maya.displayName,
      groupId: crew.id,
      workoutType: "run",
      title: "Maya run",
      name: "Maya run",
      durationMinutes: 30,
      effort: 3,
      caption: null,
      photoPath: null,
      occurredAt: new Date("2026-12-03T14:00:00.000Z"),
      metrics: [{ metricType: "distance", numericValue: 4, unit: "mi" }],
    });
    await assert.rejects(
      () => insertCheckin(client, {
        competitionId: checkinId,
        userId: maya.id,
        groupId: crew.id,
        localDate: "2026-12-03",
        source: "manual",
        workoutId: posted.id,
      }),
      (error) => error.code === "23514",
    );
    await insertCheckin(client, {
      competitionId: checkinId,
      userId: maya.id,
      groupId: crew.id,
      localDate: "2026-12-03",
      source: "workout",
      workoutId: posted.id,
    });
    await client.query("delete from workout_sessions where id = $1", [posted.id]);
    const afterSessionDelete = await client.query(
      `
        select source, workout_id
        from competition_checkins
        where competition_id = $1 and user_id = $2 and local_date = '2026-12-03'
      `,
      [checkinId, maya.id],
    );
    assert.equal(afterSessionDelete.rows[0].source, "workout");
    assert.equal(afterSessionDelete.rows[0].workout_id, null);

    await client.query(
      "delete from competition_entries where competition_id = $1 and user_id = $2",
      [checkinId, maya.id],
    );
    const afterEntryDelete = await client.query(
      "select user_id from competition_checkins where competition_id = $1",
      [checkinId],
    );
    assert.deepEqual(afterEntryDelete.rows, []);

    await insertEntry(client, {
      competitionId: checkinId,
      userId: ada.id,
      groupId: crew.id,
    });
    await insertCheckin(client, {
      competitionId: checkinId,
      userId: ada.id,
      groupId: crew.id,
      localDate: "2026-12-02",
      source: "manual",
    });
    await client.query("delete from competitions where id = $1", [checkinId]);
    const afterCompetitionDelete = await client.query(
      "select 1 from competition_checkins where competition_id = $1",
      [checkinId],
    );
    assert.deepEqual(afterCompetitionDelete.rows, []);
  } finally {
    await client.end();
    if (globalThis.repinPool) {
      await globalThis.repinPool.end();
      globalThis.repinPool = undefined;
      globalThis.repinDatabase = undefined;
    }
  }
});

async function insertUser(client, displayName) {
  const id = crypto.randomUUID();
  await client.query(
    "insert into users (id, display_name) values ($1, $2)",
    [id, displayName],
  );
  return id;
}

async function insertCrew(client, ownerId, name) {
  const id = crypto.randomUUID();
  await client.query(
    "insert into groups (id, name, owner_id, invite_code) values ($1, $2, $3, $4)",
    [id, name, ownerId, crypto.randomUUID().replaceAll("-", "").slice(0, 8)],
  );
  await client.query(
    "insert into group_members (group_id, user_id, role) values ($1, $2, 'owner')",
    [id, ownerId],
  );
  return id;
}

async function insertCompetition(client, input) {
  const id = input.id ?? crypto.randomUUID();
  const columns = [
    "id", "group_id", "created_by", "title", "kind", "metric", "sport_filter",
    "min_minutes_per_day", "target_value", "display_unit", "time_zone",
    "starts_at", "ends_at", "state", "approval_status", "cancelled_at", "decided_by",
  ];
  const values = [
    id,
    input.groupId,
    input.createdBy,
    input.title,
    input.kind ?? "timed",
    input.metric ?? "distance",
    input.sportFilter === undefined ? "run" : input.sportFilter,
    input.minMinutesPerDay ?? null,
    input.targetValue ?? null,
    input.displayUnit === undefined ? "mi" : input.displayUnit,
    input.timeZone ?? "America/Chicago",
    input.startsAt ?? "2026-12-01T06:00:00.000Z",
    input.endsAt === undefined ? "2026-12-30T05:59:59.000Z" : input.endsAt,
    input.state ?? "scheduled",
    input.approvalStatus ?? "pending",
    input.cancelledAt ?? null,
    input.decidedBy ?? null,
  ];
  if (Object.hasOwn(input, "goalDays")) {
    columns.push("goal_days");
    values.push(input.goalDays);
  }
  if (Object.hasOwn(input, "autoCredit")) {
    columns.push("auto_credit");
    values.push(input.autoCredit);
  }
  if (Object.hasOwn(input, "allowManual")) {
    columns.push("allow_manual");
    values.push(input.allowManual);
  }
  const placeholders = values.map((_, index) => `$${index + 1}`).join(", ");
  await client.query(
    `insert into competitions (${columns.join(", ")}) values (${placeholders})`,
    values,
  );
  return id;
}

async function insertEntry(client, input) {
  await client.query(
    `
      insert into competition_entries (
        competition_id, user_id, group_id, joined_at
      ) values ($1, $2, $3, $4)
      on conflict (competition_id, user_id) do nothing
    `,
    [
      input.competitionId,
      input.userId,
      input.groupId,
      input.joinedAt ?? "2026-12-01T06:00:00.000Z",
    ],
  );
}

async function insertCheckin(client, input) {
  await client.query(
    `
      insert into competition_checkins (
        competition_id, user_id, group_id, local_date, source, workout_id
      ) values ($1, $2, $3, $4, $5, $6)
    `,
    [
      input.competitionId,
      input.userId,
      input.groupId,
      input.localDate,
      input.source,
      input.workoutId ?? null,
    ],
  );
}

async function assertCheckRejected(client, input) {
  await assert.rejects(
    () => insertCompetition(client, input),
    (error) => error.code === "23514",
  );
}

async function recreateDatabase(database) {
  assertLocalDatabaseUrl(sourceUrl);
  const admin = new Client({ connectionString: withDatabase(sourceUrl, "postgres") });
  await admin.connect();
  try {
    await admin.query(`drop database if exists ${database} with (force)`);
    await admin.query(`create database ${database}`);
  } finally {
    await admin.end();
  }
  return withDatabase(sourceUrl, database);
}

function withDatabase(connectionString, database) {
  const url = new URL(connectionString);
  url.pathname = `/${database}`;
  return url.toString();
}

async function prepareDatabase(client) {
  await client.query("create extension if not exists pgcrypto");
  await createRole(client, "anon");
  await createRole(client, "authenticated");
  await client.query(`
    create schema if not exists auth;
    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
      )::uuid
    $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await client.query(`
    create schema if not exists storage;
    create table if not exists storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table if not exists storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text,
      name text,
      owner uuid,
      created_at timestamptz not null default now()
    );
    create or replace function storage.foldername(name text)
    returns text[]
    language sql
    immutable
    as $$
      select case
        when name is null or position('/' in name) = 0 then array[]::text[]
        else (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1]
      end
    $$;
    grant usage on schema storage to anon, authenticated;
    grant select on storage.buckets to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    alter table storage.objects enable row level security;
  `);
}

async function runDrizzleMigrate(databaseUrl) {
  await run(path.join(dbPackageRoot, "node_modules/.bin/drizzle-kit"), ["migrate"], {
    cwd: dbPackageRoot,
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
}

async function applySupabaseMigrations(client) {
  const directory = path.join(repoRoot, "supabase/migrations");
  const files = (await readdir(directory)).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    await applySupabaseFile(client, file);
  }
}

async function applySupabaseThrough(client, lastFile) {
  const directory = path.join(repoRoot, "supabase/migrations");
  const files = (await readdir(directory)).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    await applySupabaseFile(client, file);
    if (file === lastFile) return;
  }
  throw new Error(`Did not reach supabase migration ${lastFile}`);
}

async function applySupabaseFile(client, file) {
  const sqlFile = await readFile(
    path.join(repoRoot, "supabase/migrations", file),
    "utf8",
  );
  await client.query(sqlFile);
}

async function applyDrizzleThrough(client, lastTag) {
  const journal = JSON.parse(
    await readFile(path.join(dbPackageRoot, "drizzle/meta/_journal.json"), "utf8"),
  );
  for (const entry of journal.entries) {
    await applyDrizzleFile(client, entry.tag);
    if (entry.tag === lastTag) return;
  }
  throw new Error(`Did not reach drizzle ${lastTag}`);
}

async function applyDrizzleFile(client, tag) {
  const sqlFile = await readFile(
    path.join(dbPackageRoot, "drizzle", `${tag}.sql`),
    "utf8",
  );
  await client.query(sqlFile);
}

async function createBypassRole(client) {
  const existing = await client.query("select 1 from pg_roles where rolname = 'repin_api'");
  if (existing.rowCount === 0) {
    await client.query("create role repin_api nologin bypassrls");
  }
  await client.query(`
    grant usage on schema public to repin_api;
    grant select, insert, update, delete on all tables in schema public to repin_api;
    grant usage on schema private to repin_api;
    grant execute on function private.community_post_visible_to(uuid, uuid) to repin_api;
    grant execute on function private.general_publication_visible_to(uuid, uuid) to repin_api;
    grant execute on function private.competition_visible_to(uuid, uuid) to repin_api;
    grant execute on function private.is_group_owner(uuid) to repin_api;
  `);
}

async function createRole(client, name) {
  const existing = await client.query("select 1 from pg_roles where rolname = $1", [name]);
  if (existing.rowCount === 0) {
    await client.query(`create role ${name} nologin noinherit`);
  }
}

function run(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with ${code}`));
    });
  });
}

async function queryAs(client, role, userId, text, params = []) {
  if (role === "postgres") return client.query(text, params);
  await client.query("begin");
  try {
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(userId ? { sub: userId, role } : { role }),
    ]);
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [
      userId ?? "",
    ]);
    await client.query(`set local role ${role}`);
    const value = await client.query(text, params);
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

async function columnAs(client, role, userId, text, params, column) {
  const result = await queryAs(client, role, userId, text, params);
  return result.rows.map((row) => row[column]);
}

async function expectDenied(client, role, userId, text, params, pattern) {
  await assert.rejects(
    () => queryAs(client, role, userId, text, params),
    (error) => {
      assert.equal(error.code, "42501", error.message);
      assert.match(error.message, pattern);
      return true;
    },
  );
}
