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

const TIME_ZONE = "America/Chicago";
const STARTS = "2026-12-01T06:00:00.000Z";
const ENDS = "2026-12-08T05:59:59.000Z";
const DAY3 = new Date("2026-12-03T18:00:00.000Z");

test("check-in challenge API: create, tap, auto-credit, D7, settle, home, highlights", async () => {
  const testUrl = await recreateDatabase("repin_checkin_api_test");
  process.env.DATABASE_URL = testUrl;
  process.env.COMPETITIONS_ENABLED = "true";
  const client = new Client({ connectionString: testUrl });
  await client.connect();

  try {
    await prepareDatabase(client);
    await runDrizzleMigrate(testUrl);
    await applySupabaseMigrations(client);
    await createBypassRole(client);

    process.env.VERCEL = "1";
    const db = await import("../src/index.ts");
    await db.resetDatabaseConnectionForTests();
    db.resetCompetitionsAvailabilityCacheForTests();

    const ada = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Ada" });
    const maya = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Maya" });
    const byron = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Byron" });
    const crew = await db.createGroup({ ownerId: ada.id, name: "Morning Crew" });
    await db.joinGroup({ userId: maya.id, groupId: crew.id, inviteCode: crew.inviteCode });
    await db.joinGroup({ userId: byron.id, groupId: crew.id, inviteCode: crew.inviteCode });

    const checkinPayload = (overrides = {}) => ({
      title: "7-day run",
      kind: "checkin",
      metric: "checkin_days",
      sportFilter: "run",
      goalDays: 5,
      autoCredit: false,
      allowManual: true,
      timeZone: TIME_ZONE,
      startsAt: STARTS,
      endsAt: ENDS,
      ...overrides,
    });

    const beforeCreate = new Date("2026-11-30T18:00:00.000Z");
    const timed = await db.createCompetitionForMember({
      userId: ada.id,
      groupId: crew.id,
      data: {
        title: "Most miles · Dec",
        kind: "timed",
        metric: "distance",
        sportFilter: "run",
        displayUnit: "mi",
        timeZone: TIME_ZONE,
        startsAt: STARTS,
        endsAt: ENDS,
      },
      now: beforeCreate,
    });
    assert.equal(timed.kind, "timed");

    const created = await db.createCompetitionForMember({
      userId: ada.id,
      groupId: crew.id,
      data: checkinPayload(),
      now: beforeCreate,
    });
    assert.equal(created.kind, "checkin");
    assert.equal(created.metric, "checkin_days");
    assert.equal(created.goalDays, 5);
    assert.equal(created.autoCredit, true);
    assert.equal(created.allowManual, true);
    assert.equal(created.approvalStatus, "approved");
    assert.equal(created.viewer.joined, true);
    assert.equal(created.winners.length, 0);
    const stored = await client.query(
      "select auto_credit, allow_manual, goal_days from competitions where id = $1",
      [created.id],
    );
    assert.equal(stored.rows[0].auto_credit, true);
    assert.equal(stored.rows[0].allow_manual, true);
    assert.equal(stored.rows[0].goal_days, 5);

    await assert.rejects(
      () => db.checkInForMember({
        userId: ada.id, groupId: crew.id, competitionId: created.id, which: "today",
        now: beforeCreate,
      }),
      (error) => error.code === "checkin_not_allowed" && error.statusCode === 403,
    );

    await assert.rejects(
      () => db.createCompetitionForMember({
        userId: ada.id,
        groupId: crew.id,
        data: {
          title: "Race still off",
          kind: "race",
          metric: "distance",
          sportFilter: "run",
          displayUnit: "mi",
          targetValue: 5000,
          startsAt: STARTS,
          timeZone: TIME_ZONE,
        },
        now: beforeCreate,
      }),
      (error) => error.code === "kind_not_enabled",
    );

    const timedUnjoined = await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: crew.id, competitionId: timed.id, now: DAY3,
    });
    assert.equal(timedUnjoined.standings, null);
    assert.equal(timedUnjoined.viewer.joined, false);

    const beforeJoin = await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: DAY3,
    });
    assert.equal(beforeJoin.viewer.joined, false);
    assert.equal(Array.isArray(beforeJoin.standings), true);
    assert.equal(beforeJoin.standings.some((row) => row.userId === ada.id), true);
    assert.equal(beforeJoin.standings.every((row) => row.rank === null), true);
    assert.equal(beforeJoin.winners.length, 0);
    assert.equal(beforeJoin.viewer.canCheckIn, false);
    assert.equal(beforeJoin.goalHit, false);

    await assert.rejects(
      () => db.checkInForMember({
        userId: maya.id, groupId: crew.id, competitionId: created.id, which: "today", now: DAY3,
      }),
      (error) => error.code === "checkin_not_joined" && error.statusCode === 403,
    );

    const joinDay = new Date("2026-12-01T18:00:00.000Z");
    await postRun(db, client, {
      user: maya,
      groupId: crew.id,
      occurredAt: "2026-12-01T12:00:00.000Z",
      createdAt: "2026-12-01T12:30:00.000Z",
      miles: 3,
    });
    await db.joinCompetitionForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: joinDay,
    });
    const afterJoin = await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: joinDay,
    });
    assert.equal(
      afterJoin.standings.find((row) => row.userId === maya.id).days.includes("2026-12-01"),
      false,
    );
    await assert.rejects(
      () => db.checkInForMember({
        userId: maya.id, groupId: crew.id, competitionId: created.id, which: "yesterday",
        now: joinDay,
      }),
      (error) => error.code === "checkin_locked" && error.statusCode === 403,
    );
    await db.joinCompetitionForMember({
      userId: byron.id, groupId: crew.id, competitionId: created.id, now: joinDay,
    });

    const live = await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: DAY3,
    });
    assert.equal(live.viewer.canCheckIn, true);
    assert.equal(live.viewer.canCheckInYesterday, true);
    assert.equal(live.viewer.canUndoCheckIn, false);
    assert.equal(live.yesterdayOpen, true);
    assert.deepEqual(
      live.standings.map((row) => row.displayName),
      ["Ada", "Byron", "Maya"],
    );

    const tapped = await db.checkInForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, which: "today", now: DAY3,
    });
    assert.equal(tapped.todayState.done, true);
    assert.equal(tapped.todayState.source, "manual");
    assert.equal(tapped.viewer.canCheckIn, false);
    assert.equal(tapped.viewer.canUndoCheckIn, true);
    const mayaRow = tapped.standings.find((row) => row.userId === maya.id);
    assert.equal(mayaRow.value, 1);
    assert.equal(mayaRow.checkedInToday, true);
    assert.deepEqual(mayaRow.days, ["2026-12-03"]);

    await assert.rejects(
      () => db.checkInForMember({
        userId: maya.id, groupId: crew.id, competitionId: created.id, which: "today", now: DAY3,
      }),
      (error) => error.code === "checkin_already_done" && error.statusCode === 409,
    );

    const undone = await db.undoCheckInForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, which: "today", now: DAY3,
    });
    assert.equal(undone.todayState.done, false);
    assert.equal(undone.viewer.canCheckIn, true);

    const yesterdayTap = await db.checkInForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, which: "yesterday", now: DAY3,
    });
    assert.equal(yesterdayTap.standings.find((row) => row.userId === maya.id).days.includes("2026-12-02"), true);

    const run = await postRun(db, client, {
      user: maya,
      groupId: crew.id,
      occurredAt: "2026-12-03T17:00:00.000Z",
      createdAt: "2026-12-03T17:30:00.000Z",
      miles: 4,
    });
    const autoToday = await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: DAY3,
    });
    assert.equal(autoToday.todayState.done, true);
    assert.equal(autoToday.todayState.source, "workout");
    assert.equal(autoToday.todayState.workout.id, run.id);
    assert.equal(autoToday.viewer.canUndoCheckIn, true);
    await assert.rejects(
      () => db.checkInForMember({
        userId: maya.id, groupId: crew.id, competitionId: created.id, which: "today", now: DAY3,
      }),
      (error) => error.code === "checkin_already_done",
    );
    await assert.rejects(
      () => db.undoCheckInForMember({
        userId: maya.id, groupId: crew.id, competitionId: created.id, which: "today", now: DAY3,
      }),
      (error) => error.code === "checkin_not_allowed" && error.statusCode === 403,
    );

    const walk = await postRun(db, client, {
      user: maya,
      groupId: crew.id,
      occurredAt: "2026-12-03T16:00:00.000Z",
      createdAt: "2026-12-03T16:10:00.000Z",
      miles: 2,
      workoutType: "walk",
    });
    const runFilter = await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: DAY3,
    });
    assert.equal(runFilter.todayState.workout.id, run.id);

    await postRun(db, client, {
      user: byron,
      groupId: crew.id,
      occurredAt: "2026-12-01T19:00:00.000Z",
      createdAt: "2026-12-03T18:00:00.000Z",
      miles: 3,
    });
    const byronLive = await db.getCompetitionDetailForMember({
      userId: byron.id, groupId: crew.id, competitionId: created.id, now: DAY3,
    });
    assert.equal(
      byronLive.standings.find((row) => row.userId === byron.id).days.includes("2026-12-01"),
      true,
    );
    await postRun(db, client, {
      user: byron,
      groupId: crew.id,
      occurredAt: "2026-12-02T17:00:00.000Z",
      createdAt: "2026-12-05T18:00:00.000Z",
      miles: 1,
    });
    const byronAfter72 = await db.getCompetitionDetailForMember({
      userId: byron.id,
      groupId: crew.id,
      competitionId: created.id,
      now: new Date("2026-12-05T18:30:00.000Z"),
    });
    const byronDays = byronAfter72.standings.find((row) => row.userId === byron.id).days;
    assert.equal(byronDays.includes("2026-12-01"), true);
    assert.equal(byronDays.includes("2026-12-02"), false);

    const home = await db.getHomeCompetitionFields({
      groupId: crew.id, viewerUserId: ada.id, isOwner: true, now: DAY3,
    });
    const homeCheckin = home.competitions?.find((row) => row.id === created.id);
    assert.equal(homeCheckin.kind, "checkin");
    assert.equal(homeCheckin.progress.goal, 5);
    assert.equal(homeCheckin.progress.length, 7);
    assert.equal(homeCheckin.progress.dayNumber, 3);
    assert.equal(typeof homeCheckin.progress.done, "number");
    assert.equal(typeof homeCheckin.progress.checkedInToday, "boolean");
    const homeTimed = home.competitions?.find((row) => row.id === timed.id);
    assert.equal(homeTimed.kind, "timed");
    assert.equal("progress" in homeTimed, false);

    const board = await db.getBoardCompetitionFields({
      groupId: crew.id, viewerUserId: ada.id, now: DAY3,
    });
    assert.equal(board.competitionCount, 2);

    const graceNow = new Date("2026-12-08T18:00:00.000Z");
    const grace = await db.getCompetitionDetailForMember({
      userId: ada.id, groupId: crew.id, competitionId: created.id, now: graceNow,
    });
    assert.equal(grace.state, "settling");
    assert.equal(grace.viewer.canCheckIn, false);
    assert.equal(grace.viewer.canCheckInYesterday, true);
    const lastDay = await db.checkInForMember({
      userId: ada.id, groupId: crew.id, competitionId: created.id, which: "yesterday", now: graceNow,
    });
    assert.equal(lastDay.standings.find((row) => row.userId === ada.id).days.includes("2026-12-07"), true);
    const undoneLast = await db.undoCheckInForMember({
      userId: ada.id, groupId: crew.id, competitionId: created.id, which: "yesterday", now: graceNow,
    });
    assert.equal(undoneLast.standings.find((row) => row.userId === ada.id).days.includes("2026-12-07"), false);

    const settleNow = new Date("2026-12-09T12:00:00.000Z");
    const settled = await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: settleNow,
    });
    assert.equal(settled.state, "ended");
    assert.deepEqual(settled.winners, []);
    assert.equal(settled.standings.every((row) => row.rank === null), true);
    const ranks = await client.query(
      "select final_rank from competition_entries where competition_id = $1",
      [created.id],
    );
    assert.equal(ranks.rows.every((row) => row.final_rank == null), true);
    const autoRows = await client.query(
      "select source, workout_id, local_date, user_id from competition_checkins where competition_id = $1 and source = 'workout'",
      [created.id],
    );
    assert.equal(autoRows.rows.some((row) => row.workout_id === run.id), true);
    const manualLeft = await client.query(
      "select source from competition_checkins where competition_id = $1 and user_id = $2 and local_date = '2026-12-02'",
      [created.id, maya.id],
    );
    assert.equal(manualLeft.rows[0].source, "manual");
    await assert.rejects(
      () => db.checkInForMember({
        userId: maya.id, groupId: crew.id, competitionId: created.id, which: "today", now: settleNow,
      }),
      (error) => error.code === "already_settled",
    );

    process.env.COMPETITIONS_ENABLED = "true";
    const feed = await db.listRecentWorkoutsForMember({
      userId: maya.id,
      groupId: crew.id,
    });
    const credited = feed.find((item) => item.id === run.id);
    assert.equal(credited.checkinCredit.title, "7-day run");
    assert.equal(credited.checkinCredit.day, 3);
    const walkItem = feed.find((item) => item.id === walk.id);
    assert.equal("checkinCredit" in walkItem, false);

    const credits = await db.listCheckInCreditsForSessions({
      groupId: crew.id,
      sessionIds: [run.id, walk.id],
      now: DAY3,
    });
    assert.equal(credits.get(run.id)?.day, 3);
    assert.equal(credits.has(walk.id), false);

    const loggedOnly = await db.createCompetitionForMember({
      userId: ada.id,
      groupId: crew.id,
      data: checkinPayload({
        title: "Logged run only",
        allowManual: false,
        startsAt: "2026-12-10T06:00:00.000Z",
        endsAt: "2026-12-17T05:59:59.000Z",
      }),
      now: new Date("2026-12-09T18:00:00.000Z"),
    });
    assert.equal(loggedOnly.allowManual, false);
    assert.equal(loggedOnly.autoCredit, true);
    await assert.rejects(
      () => db.checkInForMember({
        userId: ada.id, groupId: crew.id, competitionId: loggedOnly.id, which: "today",
        now: new Date("2026-12-11T18:00:00.000Z"),
      }),
      (error) => error.code === "checkin_manual_disabled" && error.statusCode === 403,
    );

    const anyWorkout = await db.createCompetitionForMember({
      userId: ada.id,
      groupId: crew.id,
      data: checkinPayload({
        title: "Any workout",
        sportFilter: null,
        startsAt: "2026-12-20T06:00:00.000Z",
        endsAt: "2026-12-27T05:59:59.000Z",
      }),
      now: new Date("2026-12-19T18:00:00.000Z"),
    });
    assert.equal(anyWorkout.sportFilter, null);
    await db.joinCompetitionForMember({
      userId: maya.id,
      groupId: crew.id,
      competitionId: anyWorkout.id,
      now: new Date("2026-12-20T18:00:00.000Z"),
    });
    const strength = await postRun(db, client, {
      user: maya,
      groupId: crew.id,
      occurredAt: "2026-12-21T17:00:00.000Z",
      createdAt: "2026-12-21T17:30:00.000Z",
      miles: null,
      workoutType: "strength_training",
    });
    const anyDetail = await db.getCompetitionDetailForMember({
      userId: maya.id,
      groupId: crew.id,
      competitionId: anyWorkout.id,
      now: new Date("2026-12-21T18:00:00.000Z"),
    });
    assert.equal(anyDetail.todayState.done, true);
    assert.equal(anyDetail.todayState.source, "workout");
    assert.equal(anyDetail.todayState.workout.id, strength.id);

    const capCrew = await db.createGroup({ ownerId: ada.id, name: "Cap Crew" });
    const overlapping = {
      startsAt: "2027-01-01T06:00:00.000Z",
      endsAt: "2027-01-08T05:59:59.000Z",
    };
    const capNow = new Date("2026-12-31T18:00:00.000Z");
    await db.createCompetitionForMember({
      userId: ada.id, groupId: capCrew.id, data: checkinPayload({ title: "Open 1", ...overlapping }),
      now: capNow,
    });
    await db.createCompetitionForMember({
      userId: ada.id, groupId: capCrew.id, data: checkinPayload({ title: "Open 2", ...overlapping }),
      now: capNow,
    });
    await db.createCompetitionForMember({
      userId: ada.id, groupId: capCrew.id, data: checkinPayload({ title: "Open 3", ...overlapping }),
      now: capNow,
    });
    await assert.rejects(
      () => db.createCompetitionForMember({
        userId: ada.id,
        groupId: capCrew.id,
        data: checkinPayload({ title: "Open 4", ...overlapping }),
        now: capNow,
      }),
      (error) => error.code === "competition_cap_reached",
    );
  } finally {
    delete process.env.COMPETITIONS_ENABLED;
    delete process.env.VERCEL;
    await client.end();
    if (globalThis.repinPool) {
      await globalThis.repinPool.end();
      globalThis.repinPool = undefined;
      globalThis.repinDatabase = undefined;
    }
  }
});

async function postRun(db, client, input) {
  const created = await db.createWorkoutForMember({
    userId: input.user.id,
    displayName: input.user.displayName,
    groupId: input.groupId,
    workoutType: input.workoutType ?? "run",
    title: "Logged",
    name: "Logged",
    durationMinutes: 30,
    effort: 3,
    caption: null,
    photoPath: null,
    occurredAt: new Date(input.occurredAt),
    metrics: input.miles == null
      ? []
      : [{ metricType: "distance", numericValue: input.miles, unit: "mi" }],
  });
  await client.query(
    "update workout_sessions set created_at = $1, occurred_at = $2 where id = $3",
    [input.createdAt, input.occurredAt, created.id],
  );
  return created;
}

async function recreateDatabase(name) {
  assertLocalDatabaseUrl(sourceUrl);
  const admin = new Client({ connectionString: withDatabase(sourceUrl, "postgres") });
  await admin.connect();
  try {
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.query(`create database ${name}`);
  } finally {
    await admin.end();
  }
  return withDatabase(sourceUrl, name);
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
    const sqlFile = await readFile(path.join(directory, file), "utf8");
    await client.query(sqlFile);
  }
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
