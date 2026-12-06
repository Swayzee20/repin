import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { sql } from "drizzle-orm";
import pg from "pg";

import { assertLocalDatabaseUrl } from "./local-database-guard.mjs";

const { Client } = pg;
const dbPackageRoot = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const sourceUrl = process.env.DATABASE_URL
  ?? "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

assertLocalDatabaseUrl(sourceUrl);

test("competitions schema, RLS, visibility, checks, and cascades", async () => {
  const testUrl = await recreateDatabase();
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

    const pendingId = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: maya.id,
      title: "Pending miles",
      approvalStatus: "pending",
    });
    const declinedId = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: maya.id,
      title: "Declined miles",
      approvalStatus: "declined",
    });
    const expiredId = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: maya.id,
      title: "Expired miles",
      approvalStatus: "expired",
    });
    const withdrawnId = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: maya.id,
      title: "Withdrawn miles",
      approvalStatus: "withdrawn",
    });
    const approvedId = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Live miles",
      approvalStatus: "approved",
      state: "active",
    });

    await insertEntry(client, {
      competitionId: pendingId,
      userId: maya.id,
      groupId: crew.id,
    });
    await insertEntry(client, {
      competitionId: approvedId,
      userId: ada.id,
      groupId: crew.id,
    });
    await insertEntry(client, {
      competitionId: approvedId,
      userId: maya.id,
      groupId: crew.id,
    });
    await insertEntry(client, {
      competitionId: approvedId,
      userId: byron.id,
      groupId: crew.id,
    });

    const pendingRows = async (userId) => idsAs(
      client,
      "authenticated",
      userId,
      "select id from competitions where approval_status = 'pending' order by title",
    );
    assert.deepEqual(await pendingRows(outsider.id), []);
    assert.deepEqual(await pendingRows(byron.id), []);
    assert.deepEqual(await pendingRows(maya.id), [pendingId]);
    assert.deepEqual(await pendingRows(ada.id), [pendingId]);

    await db.leaveCrew({ userId: byron.id, groupId: crew.id });
    assert.deepEqual(await pendingRows(byron.id), []);
    await db.joinGroup({ userId: byron.id, groupId: crew.id, inviteCode: crew.inviteCode });

    await db.transferCrewOwnership({
      userId: ada.id,
      groupId: crew.id,
      newOwnerId: byron.id,
    });
    assert.deepEqual(await pendingRows(ada.id), []);
    assert.deepEqual(await pendingRows(byron.id), [pendingId]);
    assert.deepEqual(await pendingRows(maya.id), [pendingId]);
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select private.is_group_owner($1)",
        [crew.id],
      ),
      true,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        ada.id,
        "select private.is_group_owner($1)",
        [crew.id],
      ),
      false,
    );

    await db.transferCrewOwnership({
      userId: byron.id,
      groupId: crew.id,
      newOwnerId: ada.id,
    });

    const visibleCompetitions = async (userId) => idsAs(
      client,
      "authenticated",
      userId,
      "select id from competitions order by title",
    );
    assert.deepEqual(await visibleCompetitions(maya.id).then((ids) => ids.sort()), [
      declinedId,
      expiredId,
      approvedId,
      pendingId,
    ].sort());
    assert.equal((await visibleCompetitions(ada.id)).includes(declinedId), false);
    assert.equal((await visibleCompetitions(ada.id)).includes(expiredId), false);
    assert.equal((await visibleCompetitions(byron.id)).includes(declinedId), false);
    assert.equal((await visibleCompetitions(maya.id)).includes(withdrawnId), false);
    assert.equal((await visibleCompetitions(ada.id)).includes(withdrawnId), false);
    assert.equal((await visibleCompetitions(byron.id)).includes(withdrawnId), false);

    const pendingEntries = await idsAs(
      client,
      "authenticated",
      ada.id,
      "select user_id as id from competition_entries where competition_id = $1",
      [pendingId],
    );
    assert.deepEqual(pendingEntries, []);
    const approvedEntriesForOwner = await columnAs(
      client,
      "authenticated",
      ada.id,
      "select user_id from competition_entries where competition_id = $1 order by user_id",
      [approvedId],
      "user_id",
    );
    assert.deepEqual(approvedEntriesForOwner, [ada.id, byron.id, maya.id].sort());
    assert.deepEqual(
      await columnAs(
        client,
        "authenticated",
        outsider.id,
        "select user_id from competition_entries where competition_id = $1",
        [approvedId],
        "user_id",
      ),
      [],
    );

    await db.blockUserForMember({ blockerId: ada.id, blockedId: maya.id });
    assert.deepEqual(
      await columnAs(
        client,
        "authenticated",
        ada.id,
        "select user_id from competition_entries where competition_id = $1 order by user_id",
        [approvedId],
        "user_id",
      ),
      [ada.id, byron.id].sort(),
    );
    assert.deepEqual(
      await columnAs(
        client,
        "authenticated",
        maya.id,
        "select user_id from competition_entries where competition_id = $1 order by user_id",
        [approvedId],
        "user_id",
      ),
      [byron.id, maya.id].sort(),
    );
    await db.unblockUserForMember({ blockerId: ada.id, blockedId: maya.id });

    await assert.rejects(
      () => insertCompetition(client, {
        groupId: crew.id,
        createdBy: maya.id,
        title: "Second pending",
        approvalStatus: "pending",
      }),
      (error) => error.code === "23505",
    );
    await client.query(
      "update competitions set approval_status = 'approved', state = 'scheduled' where id = $1",
      [pendingId],
    );
    const secondPending = await insertCompetition(client, {
      groupId: crew.id,
      createdBy: maya.id,
      title: "Second pending after approve",
      approvalStatus: "pending",
    });
    assert.ok(secondPending);

    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Unapproved active",
      approvalStatus: "pending",
      state: "active",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Distance no sport",
      metric: "distance",
      sportFilter: null,
      approvalStatus: "approved",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Timed no end",
      metric: "workout_count",
      sportFilter: null,
      displayUnit: null,
      endsAt: null,
      approvalStatus: "approved",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Too long",
      metric: "workout_count",
      sportFilter: null,
      displayUnit: null,
      startsAt: "2026-11-01T06:00:00.000Z",
      endsAt: "2027-01-02T06:00:00.000Z",
      approvalStatus: "approved",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Bad status",
      approvalStatus: "waiting",
    });
    await assertCheckRejected(client, {
      groupId: crew.id,
      createdBy: ada.id,
      title: "Bad combo",
      kind: "timed",
      metric: "max_reps",
      sportFilter: null,
      displayUnit: null,
      approvalStatus: "approved",
    });

    await expectDenied(
      client,
      "anon",
      null,
      "select id from competitions",
      [],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "insert into competitions (group_id, created_by, title, kind, metric, sport_filter, display_unit, time_zone, starts_at, ends_at) values ($1, $2, 'Nope', 'timed', 'distance', 'run', 'mi', 'America/Chicago', now() + interval '1 day', now() + interval '2 days')",
      [crew.id, ada.id],
      /permission denied|row-level security/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "update competitions set title = 'Hacked' where id = $1",
      [approvedId],
      /permission denied|row-level security/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "delete from competitions where id = $1",
      [approvedId],
      /permission denied|row-level security/i,
    );

    const grants = await client.query(`
      select
        has_table_privilege('anon', 'public.competitions', 'select') as anon_competitions,
        has_table_privilege('anon', 'public.competition_entries', 'select') as anon_entries,
        has_table_privilege('authenticated', 'public.competitions', 'select') as user_select,
        has_table_privilege('authenticated', 'public.competitions', 'insert') as user_insert,
        has_table_privilege('authenticated', 'public.competitions', 'update') as user_update,
        has_table_privilege('authenticated', 'public.competitions', 'delete') as user_delete,
        has_table_privilege('authenticated', 'public.competition_entries', 'select') as entry_select,
        has_table_privilege('authenticated', 'public.competition_entries', 'insert') as entry_insert,
        has_function_privilege('authenticated', 'private.is_group_owner(uuid)', 'execute') as owner_fn,
        has_function_privilege('authenticated', 'private.competition_visible_to(uuid, uuid)', 'execute') as visible_fn,
        has_function_privilege('anon', 'private.competition_visible_to(uuid, uuid)', 'execute') as anon_visible_fn
    `);
    const privilege = grants.rows[0];
    assert.equal(privilege.anon_competitions, false);
    assert.equal(privilege.anon_entries, false);
    assert.equal(privilege.user_select, true);
    assert.equal(privilege.user_insert, false);
    assert.equal(privilege.user_update, false);
    assert.equal(privilege.user_delete, false);
    assert.equal(privilege.entry_select, true);
    assert.equal(privilege.entry_insert, false);
    assert.equal(privilege.owner_fn, true);
    assert.equal(privilege.visible_fn, true);
    assert.equal(privilege.anon_visible_fn, false);

    const protection = await client.query(`
      select
        c.relname,
        c.relforcerowsecurity,
        owner.rolname as owner_name,
        owner.rolbypassrls,
        owner.rolsuper,
        owner.rolname in ('anon', 'authenticated')
          or pg_has_role('anon', owner.oid, 'MEMBER')
          or pg_has_role('authenticated', owner.oid, 'MEMBER')
          as owner_client_assumable
      from pg_class as c
      join pg_namespace as n on n.oid = c.relnamespace
      join pg_roles as owner on owner.oid = c.relowner
      where n.nspname = 'public'
        and c.relname in ('competitions', 'competition_entries')
      order by c.relname
    `);
    assert.equal(protection.rows.length, 2);
    for (const row of protection.rows) {
      assert.equal(row.relforcerowsecurity, true, row.relname);
      // A postgres-like owner with BYPASSRLS is OK. A client-assumable owner is not.
      assert.equal(row.owner_client_assumable, false, row.relname);
    }

    await client.query("update groups set closed_at = now() where id = $1", [crew.id]);
    assert.equal(
      await scalar(
        client,
        "authenticated",
        ada.id,
        "select private.is_group_owner($1)",
        [crew.id],
      ),
      false,
    );
    assert.deepEqual(await pendingRows(ada.id), []);
    await client.query("update groups set closed_at = null where id = $1", [crew.id]);

    const visibilityCases = [
      { id: secondPending, status: "pending", creator: true, owner: true, member: false, outsider: false },
      { id: declinedId, status: "declined", creator: true, owner: false, member: false, outsider: false },
      { id: expiredId, status: "expired", creator: true, owner: false, member: false, outsider: false },
      { id: withdrawnId, status: "withdrawn", creator: false, owner: false, member: false, outsider: false },
      { id: approvedId, status: "approved", creator: true, owner: true, member: true, outsider: false },
    ];
    for (const row of visibilityCases) {
      const expected = {
        creator: row.creator,
        owner: row.owner,
        member: row.member,
        outsider: row.outsider,
      };
      const roles = {
        creator: maya.id,
        owner: ada.id,
        member: byron.id,
        outsider: outsider.id,
      };
      for (const [role, userId] of Object.entries(roles)) {
        const sqlVisible = await scalar(
          client,
          "postgres",
          null,
          "select private.competition_visible_to($1, $2)",
          [userId, row.id],
        );
        assert.equal(Boolean(sqlVisible), expected[role], `${row.status} ${role} sql`);
        const tsRows = await db.getDatabase().execute(sql`
          select id
          from ${db.competitions}
          where ${db.competitionVisibleToSql(userId, db.competitions.id)}
            and ${db.competitions.id} = ${row.id}
        `);
        assert.equal(
          (tsRows.rows ?? []).length === 1,
          expected[role],
          `${row.status} ${role} ts`,
        );
      }
    }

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
      occurredAt: new Date("2026-12-02T14:00:00.000Z"),
      metrics: [{ metricType: "distance", numericValue: 4, unit: "mi" }],
    });
    await client.query(
      "update competition_entries set source_session_id = $1 where competition_id = $2 and user_id = $3",
      [posted.id, approvedId, maya.id],
    );
    const sessionCountBefore = await count(client, "select count(*)::int as n from workout_sessions");
    const postCountBefore = await count(client, "select count(*)::int as n from community_posts");
    await client.query(
      "update competition_entries set removed_at = now(), removed_by = $1 where competition_id = $2 and user_id = $3",
      [ada.id, approvedId, maya.id],
    );
    assert.equal(
      await count(client, "select count(*)::int as n from workout_sessions"),
      sessionCountBefore,
    );
    assert.equal(
      await count(client, "select count(*)::int as n from community_posts"),
      postCountBefore,
    );

    await client.query("delete from workout_sessions where id = $1", [posted.id]);
    const afterSessionDelete = await client.query(
      "select source_session_id, user_id from competition_entries where competition_id = $1 and user_id = $2",
      [approvedId, maya.id],
    );
    assert.equal(afterSessionDelete.rows[0].source_session_id, null);
    assert.equal(afterSessionDelete.rows[0].user_id, maya.id);

    const extraCrew = await db.createGroup({ ownerId: ada.id, name: "Cascade Crew" });
    await db.joinGroup({ userId: maya.id, groupId: extraCrew.id, inviteCode: extraCrew.inviteCode });
    const cascadeCompetition = await insertCompetition(client, {
      groupId: extraCrew.id,
      createdBy: maya.id,
      title: "Cascade miles",
      approvalStatus: "approved",
      state: "scheduled",
    });
    await insertEntry(client, {
      competitionId: cascadeCompetition,
      userId: maya.id,
      groupId: extraCrew.id,
    });
    await client.query(
      "update competition_entries set removed_by = $1 where competition_id = $2",
      [maya.id, cascadeCompetition],
    );
    await client.query("update competitions set decided_by = $1 where id = $2", [
      maya.id,
      cascadeCompetition,
    ]);
    await client.query("update competitions set created_by = $1 where id = $2", [
      maya.id,
      cascadeCompetition,
    ]);

    await client.query("delete from users where id = $1", [maya.id]);
    const afterUserDelete = await client.query(
      "select created_by, decided_by from competitions where id = $1",
      [cascadeCompetition],
    );
    assert.equal(afterUserDelete.rows[0].created_by, null);
    assert.equal(afterUserDelete.rows[0].decided_by, null);
    const remainingEntries = await client.query(
      "select user_id from competition_entries where competition_id = $1",
      [cascadeCompetition],
    );
    assert.deepEqual(remainingEntries.rows, []);
    const leftoverRemovedBy = await client.query(
      "select removed_by from competition_entries where removed_by = $1",
      [maya.id],
    );
    assert.deepEqual(leftoverRemovedBy.rows, []);

    await client.query("delete from groups where id = $1", [extraCrew.id]);
    const afterGroupDelete = await client.query(
      "select id from competitions where id = $1",
      [cascadeCompetition],
    );
    assert.deepEqual(afterGroupDelete.rows, []);

    const d7Id = crypto.randomUUID();
    await client.query(
      `
        insert into competitions (
          id, group_id, created_by, title, kind, metric, sport_filter,
          display_unit, goal_days, auto_credit, allow_manual, time_zone,
          starts_at, ends_at, state, approval_status
        ) values (
          $1, $2, $3, 'D7 check-in', 'checkin', 'checkin_days', 'run',
          null, 5, true, true, 'America/Chicago',
          '2026-12-01T06:00:00.000Z', '2026-12-08T05:59:59.000Z',
          'active', 'approved'
        )
      `,
      [d7Id, crew.id, ada.id],
    );
    await insertEntry(client, {
      competitionId: d7Id,
      userId: ada.id,
      groupId: crew.id,
    });
    await client.query(
      `
        insert into competition_checkins (
          competition_id, user_id, group_id, local_date, source
        ) values ($1, $2, $3, '2026-12-03', 'manual')
      `,
      [d7Id, ada.id, crew.id],
    );
    assert.deepEqual(
      await columnAs(
        client,
        "authenticated",
        byron.id,
        "select user_id from competition_checkins where competition_id = $1",
        [d7Id],
        "user_id",
      ),
      [ada.id],
    );
    assert.deepEqual(
      await columnAs(
        client,
        "authenticated",
        outsider.id,
        "select user_id from competition_checkins where competition_id = $1",
        [d7Id],
        "user_id",
      ),
      [],
    );
    await expectDenied(
      client,
      "authenticated",
      byron.id,
      "insert into competition_checkins (competition_id, user_id, group_id, local_date, source) values ($1, $2, $3, '2026-12-04', 'manual')",
      [d7Id, byron.id, crew.id],
      /permission denied|row-level security/i,
    );
  } finally {
    await client.end();
    if (globalThis.repinPool) {
      await globalThis.repinPool.end();
      globalThis.repinPool = undefined;
      globalThis.repinDatabase = undefined;
    }
  }
});

test("competitions preflight allows a postgres-like BYPASSRLS owner and rejects a client-assumable owner", async () => {
  const testUrl = await recreateDatabase("repin_competitions_owner_preflight_test");
  process.env.DATABASE_URL = testUrl;
  const client = new Client({ connectionString: testUrl });
  await client.connect();
  const hostedOwner = "repin_competitions_hosted_owner";

  try {
    await prepareDatabase(client);
    await runDrizzleMigrate(testUrl);
    await applySupabaseMigrations(client);

    const sqlFile = await readFile(
      path.join(repoRoot, "supabase/migrations/20261204020230_competitions.sql"),
      "utf8",
    );
    assert.match(
      sqlFile,
      /Table owner of % must not be a client role or assumable by anon\/authenticated/,
    );
    assert.doesNotMatch(
      sqlFile,
      /Table owner of % has BYPASSRLS; do not grant BYPASSRLS/,
    );
    assert.doesNotMatch(sqlFile, /\$preflight\$|\$api_grants\$/);
    const preflight = extractCompetitionsPreflight(sqlFile);

    await dropHostedOwnerRole(client, hostedOwner);
    // Throwaway loopback role only: mimics hosted Supabase postgres
    // (rolsuper=false, rolbypassrls=true). Never used outside this test.
    await client.query(`create role ${hostedOwner} nologin nosuperuser bypassrls`);
    await client.query(`alter table public.competitions owner to ${hostedOwner}`);
    await client.query(`alter table public.competition_entries owner to ${hostedOwner}`);

    const ownerState = await client.query(`
      select
        owner.rolname,
        owner.rolsuper,
        owner.rolbypassrls,
        owner.rolname in ('anon', 'authenticated')
          or pg_has_role('anon', owner.oid, 'MEMBER')
          or pg_has_role('authenticated', owner.oid, 'MEMBER')
          as owner_client_assumable
      from pg_class as c
      join pg_namespace as n on n.oid = c.relnamespace
      join pg_roles as owner on owner.oid = c.relowner
      where n.nspname = 'public'
        and c.relname in ('competitions', 'competition_entries')
    `);
    assert.equal(ownerState.rows.length, 2);
    for (const row of ownerState.rows) {
      assert.equal(row.rolname, hostedOwner);
      assert.equal(row.rolsuper, false);
      assert.equal(row.rolbypassrls, true);
      assert.equal(row.owner_client_assumable, false);
    }

    await client.query(preflight);

    await client.query(`grant ${hostedOwner} to authenticated`);
    await assert.rejects(
      () => client.query(preflight),
      (error) => {
        assert.match(
          error.message,
          /Table owner of competitions must not be a client role or assumable by anon\/authenticated/,
        );
        return true;
      },
    );
  } finally {
    try {
      await dropHostedOwnerRole(client, hostedOwner);
    } finally {
      await client.end();
      if (globalThis.repinPool) {
        await globalThis.repinPool.end();
        globalThis.repinPool = undefined;
        globalThis.repinDatabase = undefined;
      }
    }
  }
});

async function insertCompetition(client, input) {
  const id = input.id ?? crypto.randomUUID();
  await client.query(
    `
      insert into competitions (
        id, group_id, created_by, title, kind, metric, sport_filter,
        min_minutes_per_day, target_value, display_unit, time_zone,
        starts_at, ends_at, state, approval_status, cancelled_at, decided_by
      ) values (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11,
        $12, $13, $14, $15, $16, $17
      )
    `,
    [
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
      input.endsAt === undefined ? "2026-12-14T05:59:59.000Z" : input.endsAt,
      input.state ?? "scheduled",
      input.approvalStatus ?? "pending",
      input.cancelledAt ?? null,
      input.decidedBy ?? null,
    ],
  );
  return id;
}

async function insertEntry(client, input) {
  await client.query(
    `
      insert into competition_entries (
        competition_id, user_id, group_id, joined_at, source_session_id
      ) values ($1, $2, $3, $4, $5)
    `,
    [
      input.competitionId,
      input.userId,
      input.groupId,
      input.joinedAt ?? "2026-12-01T06:00:00.000Z",
      input.sourceSessionId ?? null,
    ],
  );
}

async function assertCheckRejected(client, input) {
  await assert.rejects(
    () => insertCompetition(client, input),
    (error) => error.code === "23514",
  );
}

async function count(client, text, params = []) {
  const result = await client.query(text, params);
  return result.rows[0].n;
}

async function recreateDatabase(database = "repin_competitions_security_test") {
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

async function dropHostedOwnerRole(client, roleName) {
  try {
    await client.query(`reassign owned by ${roleName} to current_user`);
  } catch {
    // Role may not exist yet.
  }
  try {
    await client.query(`revoke ${roleName} from authenticated`);
  } catch {
    // Membership may not exist.
  }
  try {
    await client.query(`revoke ${roleName} from anon`);
  } catch {
    // Membership may not exist.
  }
  try {
    await client.query(`drop role if exists ${roleName}`);
  } catch {
    // Best-effort cluster cleanup; the database itself is throwaway.
  }
}

function extractCompetitionsPreflight(sqlFile) {
  const start = sqlFile.indexOf("do $$");
  const endMarker = "end $$;";
  const end = sqlFile.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, "competitions preflight block");
  const preflight = sqlFile.slice(start, end + endMarker.length);
  assert.match(preflight, /^do \$\$/);
  assert.match(preflight, /pg_catalog\.pg_has_role\('anon', owner\.oid, 'MEMBER'\)/);
  assert.match(preflight, /pg_catalog\.pg_has_role\('authenticated', owner\.oid, 'MEMBER'\)/);
  return preflight;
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

async function scalar(client, role, userId, text, params = []) {
  const result = await queryAs(client, role, userId, text, params);
  const [row] = result.rows;
  return row ? row[Object.keys(row)[0]] : undefined;
}

async function idsAs(client, role, userId, text, params = []) {
  return columnAs(client, role, userId, text, params, "id");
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
