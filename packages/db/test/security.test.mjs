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

test("security bootstrap refuses hosted or non-loopback DATABASE_URL", () => {
  assert.throws(
    () => assertLocalDatabaseUrl("postgresql://postgres:x@db.project.supabase.co:5432/postgres"),
    /hosted host/,
  );
  assert.throws(
    () => assertLocalDatabaseUrl("postgresql://postgres:x@aws-0-us-east-1.pooler.supabase.com:6543/postgres"),
    /hosted host/,
  );
  assert.throws(
    () => assertLocalDatabaseUrl("postgresql://postgres:x@example.com:5432/postgres"),
    /non-loopback host/,
  );
  assertLocalDatabaseUrl("postgresql://postgres:x@127.0.0.1:5432/postgres");
  assertLocalDatabaseUrl("postgresql://postgres:x@localhost:5432/postgres");
  assertLocalDatabaseUrl("postgresql://postgres:x@[::1]:5432/postgres");
});

const appTables = [
  "block_movements",
  "community_post_comments",
  "community_post_goals",
  "community_post_prs",
  "community_post_reactions",
  "community_posts",
  "competition_checkins",
  "competition_entries",
  "competitions",
  "content_report_evidence",
  "content_reports",
  "crew_notification_prefs",
  "crew_pinned_posts",
  "device_push_tokens",
  "general_publication_links",
  "general_publication_photos",
  "general_publication_upload_reservations",
  "general_publications",
  "goal_periods",
  "goals",
  "group_members",
  "groups",
  "movements",
  "personal_records",
  "push_notification_dedupe",
  "session_movement_results",
  "set_results",
  "user_blocks",
  "users",
  "workout_blocks",
  "workout_definitions",
  "workout_session_metrics",
  "workout_session_segments",
  "workout_sessions",
  "workouts",
];

const readOnlyTables = new Set([
  "users",
  "groups",
  "group_members",
  "movements",
  "personal_records",
  "community_post_prs",
  "goals",
  "goal_periods",
  "community_post_goals",
  "competition_checkins",
  "competition_entries",
  "competitions",
  "content_report_evidence",
  "crew_pinned_posts",
  "general_publication_links",
  "general_publication_photos",
  "general_publication_upload_reservations",
  "general_publications",
  "push_notification_dedupe",
]);

test("invite-only groups and row level security", async () => {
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
    const adaAgain = await db.getOrCreateUser({ id: ada.id, displayName: "Someone else" });
    assert.equal(adaAgain.displayName, "Ada");
    const byron = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Byron" });
    const cyrus = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Cyrus" });

    const alpha = await db.createGroup({ ownerId: ada.id, name: "Alpha Crew" });
    const beta = await db.createGroup({ ownerId: ada.id, name: "Beta Crew" });
    assert.match(alpha.inviteCode, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    assert.equal(alpha.role, "owner");

    const posted = await db.createWorkoutForMember({
      userId: ada.id,
      displayName: ada.displayName,
      groupId: alpha.id,
      workoutType: "run",
      title: "Morning run",
      name: "Morning run",
      durationMinutes: 30,
      effort: 3,
      caption: "Felt good",
      photoPath: null,
      occurredAt: new Date("2026-10-01T12:00:00.000Z"),
      metrics: [{ metricType: "distance", numericValue: 5, unit: "km" }],
      segments: [{ position: 0, segmentType: "work", durationSeconds: 60 }],
      movements: [{
        movementName: "Squat",
        notes: null,
        sets: [{ reps: 5, load: 60, loadUnit: "kg" }],
      }],
    });
    assert.ok(posted);
    assert.equal(posted.caption, "Felt good");

    const adaComment = await db.createCommunityPostCommentForMember({
      userId: ada.id,
      displayName: ada.displayName,
      groupId: alpha.id,
      workoutSessionId: posted.id,
      text: "Easy pace",
    });
    assert.equal(adaComment?.text, "Easy pace");
    const adaReaction = await db.setCommunityPostReactionForMember({
      userId: ada.id,
      groupId: alpha.id,
      workoutSessionId: posted.id,
      reactionType: "fire",
    });
    assert.equal(adaReaction?.counts.fire, 1);

    assert.equal(
      await db.createCommunityPostCommentForMember({
        userId: byron.id,
        displayName: byron.displayName,
        groupId: alpha.id,
        workoutSessionId: posted.id,
        text: "I am not in this group",
      }),
      null,
    );
    assert.equal(
      await db.joinGroup({
        userId: byron.id,
        groupId: alpha.id,
        inviteCode: "WRONGCOD",
      }),
      null,
    );
    assert.equal(
      await db.joinGroupByInviteCode({ userId: byron.id, inviteCode: "NOPE2345" }),
      null,
    );

    const hiddenSearch = await db.searchGroupsForUser({ userId: byron.id, query: "Alpha" });
    assert.deepEqual(hiddenSearch, []);
    const outsiderView = await db.getGroupForMember({ groupId: alpha.id, userId: byron.id });
    assert.equal(outsiderView, null);
    assert.equal(
      await db.listRecentWorkoutsForMember({ userId: byron.id, groupId: alpha.id }),
      null,
    );

    const invitePage = await db.getPublicGroupInviteByCode(alpha.inviteCode);
    assert.deepEqual(invitePage, { name: "Alpha Crew", inviteCode: alpha.inviteCode });
    assert.equal("id" in (invitePage ?? {}), false);

    const joined = await db.joinGroupByInviteCode({
      userId: byron.id,
      inviteCode: invitePage.inviteCode.toLowerCase(),
    });
    assert.equal(joined?.alreadyMember, false);
    assert.equal(joined?.membership.role, "member");
    assert.equal(joined?.group.name, "Alpha Crew");
    const joinedAgain = await db.joinGroup({
      userId: byron.id,
      groupId: alpha.id,
      inviteCode: alpha.inviteCode,
    });
    assert.equal(joinedAgain?.alreadyMember, true);

    const memberView = await db.getGroupForMember({ groupId: alpha.id, userId: byron.id });
    assert.equal(memberView?.inviteCode, alpha.inviteCode);
    const memberSearch = await db.searchGroupsForUser({ userId: byron.id, query: "Alpha" });
    assert.equal(memberSearch.length, 1);
    assert.equal(memberSearch[0]?.id, alpha.id);
    assert.equal("inviteCode" in memberSearch[0], false);
    assert.deepEqual(
      await db.searchGroupsForUser({ userId: cyrus.id, query: "Alpha" }),
      [],
    );
    const feed = await db.listRecentWorkoutsForMember({
      userId: byron.id,
      groupId: alpha.id,
    });
    assert.equal(feed?.length, 1);
    assert.equal(feed[0]?.displayName, "Ada");
    const byronComment = await db.createCommunityPostCommentForMember({
      userId: byron.id,
      displayName: byron.displayName,
      groupId: alpha.id,
      workoutSessionId: posted.id,
      text: "Nice work",
    });
    assert.equal(byronComment?.text, "Nice work");
    const byronReaction = await db.setCommunityPostReactionForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: posted.id,
      reactionType: "clap",
    });
    assert.equal(byronReaction?.counts.fire, 1);
    assert.equal(byronReaction?.counts.clap, 1);
    assert.equal(
      await db.updateWorkoutForOwner({
        userId: byron.id,
        groupId: alpha.id,
        workoutSessionId: posted.id,
        workoutType: "run",
        name: "Stolen",
        durationMinutes: 1,
        effort: 1,
        caption: "Stolen",
        photoPath: null,
        occurredAt: new Date("2026-10-01T12:00:00.000Z"),
      }),
      null,
    );
    assert.equal(
      await db.deleteCommunityPostForOwner({
        userId: byron.id,
        groupId: alpha.id,
        workoutSessionId: posted.id,
        deleteWorkout: true,
      }),
      null,
    );
    const edited = await db.updateWorkoutForOwner({
      userId: ada.id,
      groupId: alpha.id,
      workoutSessionId: posted.id,
      workoutType: "run",
      name: "Morning run",
      durationMinutes: 32,
      effort: 4,
      caption: "Felt strong",
      photoPath: null,
      occurredAt: new Date("2026-10-01T12:00:00.000Z"),
      metrics: [{ metricType: "distance", numericValue: 6, unit: "km" }],
      movements: [{
        movementName: "Squat",
        sets: [{ reps: 5, load: 60, loadUnit: "kg" }],
      }],
    });
    assert.ok(edited);

    const [{ post_id: postId }] = (await client.query(
      "select id as post_id from community_posts where workout_session_id = $1",
      [posted.id],
    )).rows;
    const privateSessionId = crypto.randomUUID();
    const definitionId = crypto.randomUUID();
    const blockId = crypto.randomUUID();
    await client.query(
      `insert into workout_sessions (id, user_id, workout_type, name, occurred_at)
       values ($1, $2, 'run', 'Private', now())`,
      [privateSessionId, ada.id],
    );
    await client.query(
      `insert into workout_definitions (id, created_by_user_id, title, source_type)
       values ($1, $2, 'Plan', 'manual')`,
      [definitionId, ada.id],
    );
    await client.query(
      `insert into workout_blocks (id, workout_definition_id, position, type)
       values ($1, $2, 0, 'straight_sets')`,
      [blockId, definitionId],
    );
    await client.query(
      `insert into block_movements (workout_block_id, movement_name, position)
       values ($1, 'Squat', 0)`,
      [blockId],
    );
    await client.query(
      "update workout_sessions set workout_definition_id = $1 where id = $2",
      [definitionId, posted.id],
    );
    await client.query(
      `insert into workouts (
         user_id, group_id, workout_type, title, occurred_at, completed_at
       ) values ($1, $2, 'run', 'Legacy', now(), now())`,
      [ada.id, alpha.id],
    );
    await client.query(
      "insert into movements (name, slug) values ('Back Squat', 'back-squat')",
    );

    await expectDenied(
      client,
      "anon",
      null,
      "select id from users",
      [],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      byron.id,
      "insert into group_members (group_id, user_id, role) values ($1, $2, 'member')",
      [beta.id, byron.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      byron.id,
      "insert into movements (name, slug) values ('Hack', 'hack')",
      [],
      /permission denied/i,
    );

    await client.query("begin");
    try {
      await client.query("grant insert, update, delete on public.group_members to authenticated");
      await client.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: byron.id, role: "authenticated" }),
      ]);
      await client.query("select set_config('request.jwt.claim.sub', $1, true)", [byron.id]);
      await client.query("set local role authenticated");
      await assert.rejects(
        () => client.query(
          "insert into group_members (group_id, user_id, role) values ($1, $2, 'owner')",
          [beta.id, byron.id],
        ),
        (error) => {
          assert.equal(error.code, "42501");
          assert.match(error.message, /row-level security/i);
          return true;
        },
      );
    } finally {
      await client.query("rollback");
    }

    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select public.join_group_by_invite_code($1)",
        ["not-a-code"],
      ),
      null,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select public.join_group_by_invite_code($1)",
        ["ZZZZZZZZ"],
      ),
      null,
    );
    await expectDenied(
      client,
      "anon",
      null,
      "select public.join_group_by_invite_code($1)",
      [beta.inviteCode],
      /not authenticated|permission denied/i,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        ada.id,
        "select public.join_group_by_invite_code($1)",
        [alpha.inviteCode],
      ),
      alpha.id,
    );
    assert.equal(
      await scalar(
        client,
        "postgres",
        null,
        "select role from group_members where group_id = $1 and user_id = $2",
        [alpha.id, ada.id],
      ),
      "owner",
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select public.join_group_by_invite_code($1)",
        [beta.inviteCode],
      ),
      beta.id,
    );
    assert.equal(
      await scalar(
        client,
        "postgres",
        null,
        "select role from group_members where group_id = $1 and user_id = $2",
        [beta.id, byron.id],
      ),
      "member",
    );

    assert.deepEqual(
      await idsAs(client, "authenticated", cyrus.id, "select id from groups"),
      [],
    );
    assert.deepEqual(
      await idsAs(
        client,
        "authenticated",
        cyrus.id,
        "select id from groups where invite_code = $1",
        [alpha.inviteCode],
      ),
      [],
    );
    assert.deepEqual(
      await idsAs(
        client,
        "authenticated",
        cyrus.id,
        "select id from users where id = $1",
        [ada.id],
      ),
      [],
    );
    assert.deepEqual(
      await idsAs(
        client,
        "authenticated",
        byron.id,
        "select id from workout_sessions where id = $1",
        [privateSessionId],
      ),
      [],
    );
    assert.deepEqual(
      await idsAs(
        client,
        "authenticated",
        cyrus.id,
        "select id from community_posts where id = $1",
        [postId],
      ),
      [],
    );
    assert.ok(
      (await idsAs(client, "authenticated", byron.id, "select id from users where id = $1", [ada.id]))
        .includes(ada.id),
    );
    assert.ok(
      (await idsAs(client, "authenticated", byron.id, "select id from groups where id = $1", [alpha.id]))
        .includes(alpha.id),
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select invite_code from groups where id = $1",
        [alpha.id],
      ),
      alpha.inviteCode,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select caption from community_posts where id = $1",
        [postId],
      ),
      "Felt strong",
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        cyrus.id,
        "select count(*)::int from workout_session_metrics where workout_session_id = $1",
        [posted.id],
      ),
      0,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select count(*)::int from workout_session_metrics where workout_session_id = $1",
        [posted.id],
      ),
      1,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select count(*)::int from set_results",
        [],
      ),
      1,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        cyrus.id,
        "select count(*)::int from set_results",
        [],
      ),
      0,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select title from workout_definitions where id = $1",
        [definitionId],
      ),
      "Plan",
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        cyrus.id,
        "select count(*)::int from workout_blocks where id = $1",
        [blockId],
      ),
      0,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select count(*)::int from workouts where group_id = $1",
        [alpha.id],
      ),
      0,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        ada.id,
        "select count(*)::int from workouts where group_id = $1",
        [alpha.id],
      ),
      1,
    );
    await client.query(
      `insert into workouts (
         id, user_id, group_id, workout_type, title, occurred_at, completed_at
       ) values ($1, $2, $3, 'run', 'Matched legacy', now(), now())`,
      [posted.id, ada.id, alpha.id],
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        byron.id,
        "select count(*)::int from workouts where group_id = $1",
        [alpha.id],
      ),
      1,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        cyrus.id,
        "select count(*)::int from workouts where group_id = $1",
        [alpha.id],
      ),
      0,
    );
    assert.equal(
      await scalar(
        client,
        "authenticated",
        ada.id,
        "select name from movements where slug = 'back-squat'",
        [],
      ),
      "Back Squat",
    );

    const captionUpdate = await queryAs(
      client,
      "authenticated",
      byron.id,
      "update community_posts set caption = 'hacked' where id = $1",
      [postId],
    );
    assert.equal(captionUpdate.rowCount, 0);
    const commentDelete = await queryAs(
      client,
      "authenticated",
      ada.id,
      "delete from community_post_comments where user_id = $1",
      [byron.id],
    );
    assert.equal(commentDelete.rowCount, 0);
    const reactionUpdate = await queryAs(
      client,
      "authenticated",
      byron.id,
      "update community_post_reactions set reaction_type = 'strong' where user_id = $1",
      [ada.id],
    );
    assert.equal(reactionUpdate.rowCount, 0);
    const definitionUpdate = await queryAs(
      client,
      "authenticated",
      byron.id,
      "update workout_definitions set title = 'hacked' where id = $1",
      [definitionId],
    );
    assert.equal(definitionUpdate.rowCount, 0);
    assert.equal(
      await scalar(client, "postgres", null, "select caption from community_posts where id = $1", [postId]),
      "Felt strong",
    );
    assert.equal(
      await scalar(
        client,
        "postgres",
        null,
        "select text from community_post_comments where user_id = $1",
        [byron.id],
      ),
      "Nice work",
    );
    assert.equal(
      await scalar(
        client,
        "postgres",
        null,
        "select reaction_type from community_post_reactions where user_id = $1",
        [ada.id],
      ),
      "fire",
    );

    const byronSessionId = crypto.randomUUID();
    await queryAs(
      client,
      "authenticated",
      byron.id,
      `insert into workout_sessions (id, user_id, workout_type, name, occurred_at)
       values ($1, $2, 'run', 'Byron run', now())`,
      [byronSessionId, byron.id],
    );
    await expectDenied(
      client,
      "authenticated",
      byron.id,
      `insert into community_posts (user_id, group_id, workout_session_id, photo_path)
       values ($1, $2, $3, $4)`,
      [byron.id, alpha.id, byronSessionId, `${ada.id}/secret.jpg`],
      /row-level security/i,
    );
    await queryAs(
      client,
      "authenticated",
      byron.id,
      `insert into community_posts (user_id, group_id, workout_session_id, caption, photo_path)
       values ($1, $2, $3, 'Joined', $4)`,
      [byron.id, alpha.id, byronSessionId, `${byron.id}/ok.jpg`],
    );
    await expectDenied(
      client,
      "authenticated",
      cyrus.id,
      `insert into community_posts (user_id, group_id, workout_session_id)
       values ($1, $2, $3)`,
      [cyrus.id, alpha.id, byronSessionId],
      /row-level security/i,
    );

    const adaPhoto = `${ada.id}/photo.jpg`;
    await queryAs(
      client,
      "authenticated",
      ada.id,
      "insert into storage.objects (bucket_id, name) values ('workout-photos', $1)",
      [adaPhoto],
    );
    assert.deepEqual(
      await columnAs(
        client,
        "authenticated",
        byron.id,
        "select name from storage.objects where bucket_id = 'workout-photos'",
        [],
        "name",
      ),
      [],
    );
    assert.deepEqual(
      await columnAs(
        client,
        "authenticated",
        ada.id,
        "select name from storage.objects where bucket_id = 'workout-photos'",
        [],
        "name",
      ),
      [adaPhoto],
    );
    await expectDenied(
      client,
      "authenticated",
      byron.id,
      "insert into storage.objects (bucket_id, name) values ('workout-photos', $1)",
      [`${ada.id}/stolen.jpg`],
      /row-level security/i,
    );
    await queryAs(
      client,
      "authenticated",
      byron.id,
      "insert into storage.objects (bucket_id, name) values ('workout-photos', $1)",
      [`${byron.id}/photo.jpg`],
    );
    const stolenDelete = await queryAs(
      client,
      "authenticated",
      byron.id,
      "delete from storage.objects where name = $1",
      [adaPhoto],
    );
    assert.equal(stolenDelete.rowCount, 0);
    assert.deepEqual(
      await columnAs(
        client,
        "anon",
        null,
        "select name from storage.objects",
        [],
        "name",
      ),
      [],
    );
    await expectDenied(
      client,
      "anon",
      null,
      "insert into storage.objects (bucket_id, name) values ('workout-photos', 'anon/photo.jpg')",
      [],
      /row-level security/i,
    );
    assert.equal(
      await scalar(
        client,
        "postgres",
        null,
        "select public from storage.buckets where id = 'workout-photos'",
        [],
      ),
      false,
    );

    const dana = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Dana" });
    await db.joinGroup({ userId: dana.id, groupId: alpha.id, inviteCode: alpha.inviteCode });
    const left = await db.leaveCrew({ userId: dana.id, groupId: alpha.id });
    assert.equal(left?.closed, false);

    await assertCrewPhotoMigrationSql();
    await assertCrewPhotoPolicies(client);
    await assertCrewPhotoAccess(client, {
      ownerId: ada.id,
      memberId: byron.id,
      outsiderId: cyrus.id,
      formerId: dana.id,
      groupId: alpha.id,
      suffix: "before-drop",
    });

    const visibleToBypass = await scalar(
      client,
      "repin_api",
      null,
      "select count(*)::int from users",
      [],
    );
    const visibleToSuperuser = await scalar(
      client,
      "postgres",
      null,
      "select count(*)::int from users",
      [],
    );
    assert.equal(visibleToBypass, visibleToSuperuser);
    assert.ok(visibleToBypass >= 3);

    const protection = await client.query(`
      select c.relname, c.relrowsecurity, c.relforcerowsecurity
      from pg_class as c
      join pg_namespace as n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname
    `);
    assert.deepEqual(
      protection.rows.map((row) => row.relname),
      appTables,
    );
    assert.ok(protection.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity));

    const policies = await client.query(`
      select tablename, cmd, roles
      from pg_policies
      where schemaname = 'public'
      order by tablename, cmd
    `);
    const byTable = new Map();
    for (const policy of policies.rows) {
      assert.deepEqual(normalizeRoles(policy.roles), ["authenticated"]);
      const commands = byTable.get(policy.tablename) ?? [];
      commands.push(policy.cmd);
      byTable.set(policy.tablename, commands);
    }
    for (const table of appTables) {
      const commands = byTable.get(table) ?? [];
      assert.deepEqual(
        commands,
        readOnlyTables.has(table)
          ? ["SELECT"]
          : ["DELETE", "INSERT", "SELECT", "UPDATE"],
        table,
      );
    }

    const anonGrants = await client.query(`
      select table_name
      from information_schema.role_table_grants
      where grantee = 'anon' and table_schema = 'public'
    `);
    assert.deepEqual(anonGrants.rows, []);

    const privileges = await client.query(`
      select
        has_function_privilege('anon', 'public.join_group_by_invite_code(text)', 'execute') as anon_join,
        has_function_privilege('authenticated', 'public.join_group_by_invite_code(text)', 'execute') as user_join,
        has_function_privilege('anon', 'private.is_group_member(uuid)', 'execute') as anon_helper,
        has_function_privilege('authenticated', 'private.is_group_member(uuid)', 'execute') as user_helper
    `);
    assert.equal(privileges.rows[0].anon_join, false);
    assert.equal(privileges.rows[0].user_join, true);
    assert.equal(privileges.rows[0].anon_helper, false);
    assert.equal(privileges.rows[0].user_helper, true);

    await assertStorageBlockToleratesNonOwner(client);
    await assertCrewPhotoPolicies(client);
    await assertCrewPhotoAccess(client, {
      ownerId: ada.id,
      memberId: byron.id,
      outsiderId: cyrus.id,
      formerId: dana.id,
      groupId: alpha.id,
      suffix: "after-drop",
    });
    await queryAs(
      client,
      "authenticated",
      ada.id,
      "insert into storage.objects (bucket_id, name) values ('workout-photos', $1)",
      [`${ada.id}/after-drop.jpg`],
    );
    await expectDenied(
      client,
      "authenticated",
      byron.id,
      "insert into storage.objects (bucket_id, name) values ('workout-photos', $1)",
      [`${ada.id}/stolen-after-drop.jpg`],
      /row-level security/i,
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

test("account deletion transfers ownership and deletes an empty group", async () => {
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

    const ownerId = "10000000-0000-4000-8000-000000000001";
    const earlyId = "10000000-0000-4000-8000-000000000002";
    const lateId = "10000000-0000-4000-8000-000000000003";
    const tieOwnerId = "20000000-0000-4000-8000-0000000000aa";
    const tieLowId = "20000000-0000-4000-8000-000000000001";
    const tieHighId = "20000000-0000-4000-8000-000000000002";
    const soleId = "30000000-0000-4000-8000-000000000001";
    const formerId = "30000000-0000-4000-8000-000000000002";
    const bareId = "40000000-0000-4000-8000-000000000001";

    const missing = await db.deleteUserAccount(crypto.randomUUID());
    assert.deepEqual(missing, {
      deletedUser: false,
      deletedGroupIds: [],
      transferredGroups: [],
    });

    const owner = await db.getOrCreateUser({ id: ownerId, displayName: "Owner" });
    const early = await db.getOrCreateUser({ id: earlyId, displayName: "Early" });
    const late = await db.getOrCreateUser({ id: lateId, displayName: "Late" });
    const tieOwner = await db.getOrCreateUser({ id: tieOwnerId, displayName: "Tie Owner" });
    const tieLow = await db.getOrCreateUser({ id: tieLowId, displayName: "Tie Low" });
    const tieHigh = await db.getOrCreateUser({ id: tieHighId, displayName: "Tie High" });
    const sole = await db.getOrCreateUser({ id: soleId, displayName: "Sole" });
    const former = await db.getOrCreateUser({ id: formerId, displayName: "Former" });
    const bare = await db.getOrCreateUser({ id: bareId, displayName: "Bare" });
    await db.createMovement({ name: "Back Squat", slug: "back-squat" });

    const shared = await db.createGroup({ ownerId: owner.id, name: "Shared Crew" });
    await db.joinGroup({ userId: early.id, groupId: shared.id, inviteCode: shared.inviteCode });
    await db.joinGroup({ userId: late.id, groupId: shared.id, inviteCode: shared.inviteCode });
    await client.query(
      "update group_members set joined_at = $1 where group_id = $2 and user_id = $3",
      ["2019-01-01T00:00:00.000Z", shared.id, early.id],
    );
    await client.query(
      "update group_members set joined_at = $1 where group_id = $2 and user_id = $3",
      ["2024-06-01T00:00:00.000Z", shared.id, late.id],
    );
    await client.query(
      "update group_members set joined_at = $1 where group_id = $2 and user_id = $3",
      ["2021-01-01T00:00:00.000Z", shared.id, owner.id],
    );

    const ownerPost = await loggedWorkout(db, owner, shared.id, "Owner workout");
    const earlyPost = await loggedWorkout(db, early, shared.id, "Early workout");
    const latePost = await loggedWorkout(db, late, shared.id, "Late workout");
    assert.ok(ownerPost && earlyPost && latePost);
    await client.query(
      "update community_posts set photo_path = $1 where workout_session_id = $2",
      [`${owner.id}/photo.jpg`, ownerPost.id],
    );
    await db.createCommunityPostCommentForMember({
      userId: owner.id,
      displayName: owner.displayName,
      groupId: shared.id,
      workoutSessionId: earlyPost.id,
      text: "Owner note",
    });
    await db.createCommunityPostCommentForMember({
      userId: early.id,
      displayName: early.displayName,
      groupId: shared.id,
      workoutSessionId: ownerPost.id,
      text: "On owner",
    });
    await db.createCommunityPostCommentForMember({
      userId: early.id,
      displayName: early.displayName,
      groupId: shared.id,
      workoutSessionId: earlyPost.id,
      text: "On mine",
    });
    await db.setCommunityPostReactionForMember({
      userId: owner.id,
      groupId: shared.id,
      workoutSessionId: earlyPost.id,
      reactionType: "fire",
    });
    await db.setCommunityPostReactionForMember({
      userId: early.id,
      groupId: shared.id,
      workoutSessionId: earlyPost.id,
      reactionType: "clap",
    });

    const ownerDefinition = await db.createWorkoutDefinition({
      createdByUserId: owner.id,
      title: "Owner plan",
      sourceType: "manual",
      blocks: [{
        position: 0,
        type: "straight_sets",
        movements: [{ movementName: "Squat", position: 0 }],
      }],
    });
    const earlyDefinition = await db.createWorkoutDefinition({
      createdByUserId: early.id,
      title: "Early plan",
      sourceType: "manual",
      blocks: [],
    });
    const blockMovementId = ownerDefinition.blocks[0]?.movements[0]?.id;
    assert.ok(blockMovementId);
    await client.query(
      "update workout_sessions set workout_definition_id = $1 where id = $2",
      [ownerDefinition.id, earlyPost.id],
    );
    const linked = await client.query(
      "update session_movement_results set block_movement_id = $1 where workout_session_id = $2",
      [blockMovementId, earlyPost.id],
    );
    assert.equal(linked.rowCount, 1);
    await client.query(
      `insert into workouts (user_id, group_id, workout_type, title, occurred_at, completed_at)
       values ($1, $2, 'run', 'Owner legacy', now(), now()),
              ($3, $2, 'run', 'Early legacy', now(), now())`,
      [owner.id, shared.id, early.id],
    );

    const tie = await db.createGroup({ ownerId: tieOwner.id, name: "Tie Crew" });
    await db.joinGroup({ userId: tieHigh.id, groupId: tie.id, inviteCode: tie.inviteCode });
    await db.joinGroup({ userId: tieLow.id, groupId: tie.id, inviteCode: tie.inviteCode });
    await client.query(
      "update group_members set joined_at = $1 where group_id = $2 and user_id = any($3::uuid[])",
      ["2020-01-01T00:00:00.000Z", tie.id, [tieLow.id, tieHigh.id]],
    );

    const empty = await db.createGroup({ ownerId: sole.id, name: "Empty Crew" });
    await db.joinGroup({ userId: former.id, groupId: empty.id, inviteCode: empty.inviteCode });
    const formerPost = await loggedWorkout(db, former, empty.id, "Former workout");
    assert.ok(formerPost);
    await client.query(
      "delete from group_members where group_id = $1 and user_id = $2",
      [empty.id, former.id],
    );
    const solePost = await loggedWorkout(db, sole, empty.id, "Sole workout");
    assert.ok(solePost);
    await client.query(
      `insert into workouts (user_id, group_id, workout_type, title, occurred_at, completed_at)
       values ($1, $2, 'run', 'Former legacy', now(), now()),
              ($3, $2, 'run', 'Sole legacy', now(), now())`,
      [former.id, empty.id, sole.id],
    );

    const removedLate = await db.deleteUserAccount(late.id);
    assert.deepEqual(removedLate, {
      deletedUser: true,
      deletedGroupIds: [],
      transferredGroups: [],
    });
    assert.equal(await countRows(client, "users", "id = $1", [late.id]), 0);
    assert.equal(await countRows(client, "community_posts", "workout_session_id = $1", [latePost.id]), 0);
    assert.equal(await countRows(client, "workout_sessions", "id = $1", [latePost.id]), 0);
    assert.equal(
      await scalar(client, "postgres", null, "select owner_id from groups where id = $1", [shared.id]),
      owner.id,
    );
    assert.equal(
      await scalar(client, "postgres", null, "select caption from community_posts where workout_session_id = $1", [earlyPost.id]),
      "Early workout",
    );
    assert.equal(
      await scalar(client, "postgres", null, "select invite_code from groups where id = $1", [shared.id]),
      shared.inviteCode,
    );

    const removedOwner = await db.deleteUserAccount(owner.id);
    assert.equal(removedOwner.deletedUser, true);
    assert.deepEqual(removedOwner.deletedGroupIds, []);
    assert.deepEqual(removedOwner.transferredGroups, [{
      groupId: shared.id,
      newOwnerId: early.id,
    }]);
    assert.equal(await countRows(client, "users", "id = $1", [owner.id]), 0);
    assert.equal(
      await scalar(client, "postgres", null, "select owner_id from groups where id = $1", [shared.id]),
      early.id,
    );
    assert.equal(
      await scalar(client, "postgres", null, "select role from group_members where group_id = $1 and user_id = $2", [shared.id, early.id]),
      "owner",
    );
    assert.equal(await countRows(client, "group_members", "group_id = $1 and user_id = $2", [shared.id, owner.id]), 0);
    assert.equal(await countRows(client, "group_members", "group_id = $1 and role = 'owner'", [shared.id]), 1);
    assert.equal(
      await scalar(client, "postgres", null, "select invite_code from groups where id = $1", [shared.id]),
      shared.inviteCode,
    );
    assert.deepEqual(await db.getPublicGroupInviteByCode(shared.inviteCode), {
      name: "Shared Crew",
      inviteCode: shared.inviteCode,
    });
    assert.equal(await countRows(client, "community_posts", "workout_session_id = $1", [ownerPost.id]), 0);
    assert.equal(await countRows(client, "workout_sessions", "id = $1", [ownerPost.id]), 0);
    assert.equal(await countRows(client, "workout_session_metrics", "workout_session_id = $1", [ownerPost.id]), 0);
    assert.equal(await countRows(client, "workout_session_segments", "workout_session_id = $1", [ownerPost.id]), 0);
    assert.equal(await countRows(client, "set_results", "session_movement_result_id in (select id from session_movement_results where workout_session_id = $1)", [ownerPost.id]), 0);
    assert.equal(
      await scalar(client, "postgres", null, "select caption from community_posts where workout_session_id = $1", [earlyPost.id]),
      "Early workout",
    );
    assert.equal(await countRows(client, "workout_sessions", "id = $1", [earlyPost.id]), 1);
    assert.equal(await countRows(client, "workout_session_metrics", "workout_session_id = $1", [earlyPost.id]), 1);
    assert.equal(await countRows(client, "set_results", "session_movement_result_id in (select id from session_movement_results where workout_session_id = $1)", [earlyPost.id]), 1);
    assert.equal(await countRows(client, "community_post_comments", "text = 'Owner note'"), 0);
    assert.equal(await countRows(client, "community_post_comments", "text = 'On owner'"), 0);
    assert.equal(
      await scalar(client, "postgres", null, "select text from community_post_comments where text = 'On mine'"),
      "On mine",
    );
    assert.equal(await countRows(client, "community_post_reactions", "user_id = $1", [owner.id]), 0);
    assert.equal(
      await scalar(client, "postgres", null, "select reaction_type from community_post_reactions where user_id = $1", [early.id]),
      "clap",
    );
    assert.equal(await countRows(client, "workout_definitions", "id = $1", [ownerDefinition.id]), 0);
    assert.equal(await countRows(client, "workout_blocks", "workout_definition_id = $1", [ownerDefinition.id]), 0);
    assert.equal(await countRows(client, "block_movements", "id = $1", [blockMovementId]), 0);
    assert.equal(
      await scalar(client, "postgres", null, "select workout_definition_id from workout_sessions where id = $1", [earlyPost.id]),
      null,
    );
    assert.equal(
      await scalar(client, "postgres", null, "select block_movement_id from session_movement_results where workout_session_id = $1", [earlyPost.id]),
      null,
    );
    assert.equal(
      await scalar(client, "postgres", null, "select title from workout_definitions where id = $1", [earlyDefinition.id]),
      "Early plan",
    );
    assert.equal(await countRows(client, "workouts", "user_id = $1", [owner.id]), 0);
    assert.equal(await countRows(client, "workouts", "user_id = $1 and group_id = $2", [early.id, shared.id]), 1);
    assert.equal(
      await scalar(client, "postgres", null, "select name from movements where slug = 'back-squat'"),
      "Back Squat",
    );

    const removedTieOwner = await db.deleteUserAccount(tieOwner.id);
    assert.deepEqual(removedTieOwner.transferredGroups, [{
      groupId: tie.id,
      newOwnerId: tieLow.id,
    }]);
    assert.equal(
      await scalar(client, "postgres", null, "select owner_id from groups where id = $1", [tie.id]),
      tieLow.id,
    );
    assert.equal(
      await scalar(client, "postgres", null, "select role from group_members where group_id = $1 and user_id = $2", [tie.id, tieHigh.id]),
      "member",
    );
    const tieInvite = await db.getPublicGroupInviteByCode(tie.inviteCode);
    assert.equal(tieInvite?.inviteCode, tie.inviteCode);

    const removedSole = await db.deleteUserAccount(sole.id);
    assert.equal(removedSole.deletedUser, true);
    assert.deepEqual(removedSole.deletedGroupIds, [empty.id]);
    assert.deepEqual(removedSole.transferredGroups, []);
    assert.equal(await countRows(client, "groups", "id = $1", [empty.id]), 0);
    assert.equal(await countRows(client, "users", "id = $1", [sole.id]), 0);
    assert.equal(await db.getPublicGroupInviteByCode(empty.inviteCode), null);
    assert.equal(await countRows(client, "community_posts", "group_id = $1", [empty.id]), 0);
    assert.equal(await countRows(client, "community_posts", "workout_session_id = $1", [formerPost.id]), 0);
    assert.equal(await countRows(client, "workouts", "group_id = $1", [empty.id]), 0);
    assert.equal(await countRows(client, "workouts", "user_id = $1", [former.id]), 0);
    assert.equal(await countRows(client, "workout_sessions", "id = $1", [formerPost.id]), 1);
    assert.equal(await countRows(client, "workout_session_metrics", "workout_session_id = $1", [formerPost.id]), 1);
    assert.equal(await countRows(client, "users", "id = $1", [former.id]), 1);
    assert.equal(await countRows(client, "group_members", "user_id = $1", [former.id]), 0);

    const removedBare = await db.deleteUserAccount(bare.id);
    assert.deepEqual(removedBare, {
      deletedUser: true,
      deletedGroupIds: [],
      transferredGroups: [],
    });
    assert.deepEqual(await db.deleteUserAccount(owner.id), {
      deletedUser: false,
      deletedGroupIds: [],
      transferredGroups: [],
    });
    assert.deepEqual(await db.deleteUserAccount(sole.id), {
      deletedUser: false,
      deletedGroupIds: [],
      transferredGroups: [],
    });
    assert.equal(await countRows(client, "users", "id = $1", [early.id]), 1);
    assert.equal(await countRows(client, "users", "id = $1", [tieLow.id]), 1);
  } finally {
    await client.end();
    if (globalThis.repinPool) {
      await globalThis.repinPool.end();
      globalThis.repinPool = undefined;
      globalThis.repinDatabase = undefined;
    }
  }
});

test("account deletion keeps filed reports, owner notice, preview, goals lock, and evidence windows", async () => {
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

    const owner = await db.getOrCreateUser({
      id: "50000000-0000-4000-8000-000000000001",
      displayName: "Owner Name",
    });
    const member = await db.getOrCreateUser({
      id: "50000000-0000-4000-8000-000000000002",
      displayName: "Sam Rivera",
    });
    const extra = await db.getOrCreateUser({
      id: "50000000-0000-4000-8000-000000000003",
      displayName: "Extra",
    });

    const shared = await db.createGroup({ ownerId: owner.id, name: "Morning Run" });
    await db.joinGroup({ userId: member.id, groupId: shared.id, inviteCode: shared.inviteCode });
    await db.joinGroup({ userId: extra.id, groupId: shared.id, inviteCode: shared.inviteCode });
    const empty = await db.createGroup({ ownerId: owner.id, name: "Track Crew" });
    await client.query("update groups set photo_path = $1 where id = $2", [
      `${empty.id}/cover.jpg`,
      empty.id,
    ]);

    const memberPost = await loggedWorkout(db, member, shared.id, "Member workout");
    const ownerPost = await loggedWorkout(db, owner, shared.id, "Owner workout");
    assert.ok(memberPost && ownerPost);
    await client.query(
      "update community_posts set photo_path = $1 where workout_session_id = $2",
      [`${owner.id}/reported.jpg`, ownerPost.id],
    );

    const filed = await db.createContentReportForMember({
      userId: owner.id,
      targetType: "post",
      targetId: memberPost.communityPostId ?? (await scalar(
        client,
        "postgres",
        null,
        "select id from community_posts where workout_session_id = $1",
        [memberPost.id],
      )),
      reason: "harassment",
      details: "Kept after the reporter is gone",
    });
    assert.equal(filed.ok, true);
    const memberReport = await db.createContentReportForMember({
      userId: member.id,
      targetType: "post",
      targetId: ownerPost.communityPostId ?? (await scalar(
        client,
        "postgres",
        null,
        "select id from community_posts where workout_session_id = $1",
        [ownerPost.id],
      )),
      reason: "harassment",
    });
    assert.equal(memberReport.ok, true);
    const extraReport = await db.createContentReportForMember({
      userId: extra.id,
      targetType: "post",
      targetId: memberPost.communityPostId ?? (await scalar(
        client,
        "postgres",
        null,
        "select id from community_posts where workout_session_id = $1",
        [memberPost.id],
      )),
      reason: "spam",
    });
    assert.equal(extraReport.ok, true);

    const preview = await db.previewAccountDeletion(owner.id);
    assert.deepEqual(
      preview.crews.map((crew) => ({
        name: crew.name,
        closes: crew.closes,
        successorDisplayName: crew.successorDisplayName,
      })),
      [
        { name: "Morning Run", closes: false, successorDisplayName: "Sam R." },
        { name: "Track Crew", closes: true, successorDisplayName: null },
      ],
    );

    const plan = await db.listAccountDeletionStoragePlan(owner.id);
    assert.deepEqual(plan.closedCrewIds, [empty.id]);
    assert.ok(plan.closedCrewPhotoPaths.includes(`${empty.id}/cover.jpg`));
    assert.ok(plan.protectedMediaPaths.includes(`${owner.id}/reported.jpg`));

    await client.query("begin");
    await client.query(
      "select pg_advisory_xact_lock($1::int, hashtext($2::text))",
      [1_819_242_348, owner.id],
    );
    const pendingDelete = db.deleteUserAccount(owner.id);
    let waiting = false;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const locks = await client.query(
        "select 1 from pg_locks where locktype = 'advisory' and granted = false",
      );
      if ((locks.rowCount ?? 0) > 0) {
        waiting = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(waiting, true, "deletion should wait on the goals lock");
    await client.query("commit");
    const removed = await pendingDelete;
    assert.equal(removed.deletedUser, true);
    assert.deepEqual(removed.deletedGroupIds, [empty.id]);
    assert.deepEqual(removed.transferredGroups, [{
      groupId: shared.id,
      newOwnerId: member.id,
    }]);

    assert.equal(await countRows(client, "content_reports", "id = $1", [filed.report.id]), 1);
    assert.equal(
      await scalar(client, "postgres", null, "select reporter_id from content_reports where id = $1", [filed.report.id]),
      null,
    );
    const queue = await db.listAdminReportQueue();
    const filedItem = queue.find((item) => item.reports.some((report) => report.id === filed.report.id));
    assert.ok(filedItem);
    assert.equal(
      filedItem.reports.find((report) => report.id === filed.report.id)?.reporterDisplayName,
      "Deleted account",
    );

    assert.equal(
      await scalar(
        client,
        "postgres",
        null,
        "select owner_notice_at is not null from group_members where group_id = $1 and user_id = $2",
        [shared.id, member.id],
      ),
      true,
    );
    assert.equal(await db.dismissOwnerNotice({ userId: member.id, groupId: shared.id }), true);
    assert.equal(
      await scalar(
        client,
        "postgres",
        null,
        "select owner_notice_at from group_members where group_id = $1 and user_id = $2",
        [shared.id, member.id],
      ),
      null,
    );

    await client.query(
      "update content_report_evidence set created_at = now() - interval '91 days', retain_until = null, media_paths = array[$2] where report_id = $1",
      [filed.report.id, "stale/photo.jpg"],
    );
    await client.query(
      "update content_report_evidence set retain_until = now() - interval '1 day', media_paths = array[$2] where report_id = $1",
      [memberReport.report.id, "resolved/photo.jpg"],
    );

    const cleanup = await db.cleanupExpiredReportEvidence();
    assert.ok(cleanup.deletedCount >= 2);
    assert.ok(cleanup.mediaPathsToDelete.includes("stale/photo.jpg"));
    assert.ok(cleanup.mediaPathsToDelete.includes("resolved/photo.jpg"));
    assert.equal(await countRows(client, "content_report_evidence", "report_id = $1", [extraReport.report.id]), 1);

    const verifySql = await readFile(
      path.join(dbPackageRoot, "drizzle/verify_account_deletion.sql"),
      "utf8",
    );
    await client.query(verifySql);
  } finally {
    await client.end();
    if (globalThis.repinPool) {
      await globalThis.repinPool.end();
      globalThis.repinPool = undefined;
      globalThis.repinDatabase = undefined;
    }
  }
});

test("moderation reports, blocks, removal, and blocked feeds", async () => {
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
    const byron = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Byron" });
    const cyrus = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Cyrus" });
    const dana = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Dana" });
    const alpha = await db.createGroup({ ownerId: ada.id, name: "Alpha Crew" });
    await db.joinGroup({ userId: byron.id, groupId: alpha.id, inviteCode: alpha.inviteCode });
    await db.joinGroup({ userId: cyrus.id, groupId: alpha.id, inviteCode: alpha.inviteCode });

    const adaPost = await loggedWorkout(db, ada, alpha.id, "Ada workout");
    const byronPost = await loggedWorkout(db, byron, alpha.id, "Byron workout");
    const cyrusPost = await loggedWorkout(db, cyrus, alpha.id, "Cyrus workout");
    assert.ok(adaPost && byronPost && cyrusPost);
    const adaOnByron = await db.createCommunityPostCommentForMember({
      userId: ada.id,
      displayName: ada.displayName,
      groupId: alpha.id,
      workoutSessionId: byronPost.id,
      text: "Thanks",
    });
    const cyrusOnByron = await db.createCommunityPostCommentForMember({
      userId: cyrus.id,
      displayName: cyrus.displayName,
      groupId: alpha.id,
      workoutSessionId: byronPost.id,
      text: "Hello",
    });
    assert.ok(adaOnByron && cyrusOnByron);
    assert.equal((await db.setCommunityPostReactionForMember({
      userId: ada.id,
      groupId: alpha.id,
      workoutSessionId: byronPost.id,
      reactionType: "fire",
    }))?.counts.fire, 1);

    const membersBefore = await countRows(client, "group_members", "group_id = $1", [alpha.id]);
    assert.deepEqual(await db.blockUserForMember({ blockerId: cyrus.id, blockedId: ada.id }), { ok: true });
    assert.equal(await countRows(client, "group_members", "group_id = $1", [alpha.id]), membersBefore);
    assert.equal((await db.getGroupForMember({ groupId: alpha.id, userId: ada.id }))?.id, alpha.id);
    assert.deepEqual(await db.blockUserForMember({ blockerId: cyrus.id, blockedId: cyrus.id }), { ok: false, reason: "self" });
    assert.deepEqual(await db.blockUserForMember({ blockerId: ada.id, blockedId: dana.id }), { ok: false, reason: "not_found" });

    const cyrusFeed = await db.listRecentWorkoutsForMember({
      userId: cyrus.id,
      groupId: alpha.id,
      includeReactionCounts: true,
      includeCommentCounts: true,
    });
    assert.equal(cyrusFeed?.some((post) => post.id === adaPost.id), false);
    const byronVisible = cyrusFeed?.find((post) => post.id === byronPost.id);
    assert.equal(byronVisible?.reactionCounts?.fire, 0);
    assert.equal(byronVisible?.commentCount, 1);
    assert.equal(await db.getCommunityWorkoutDetailForMember({
      userId: cyrus.id,
      groupId: alpha.id,
      workoutSessionId: adaPost.id,
    }), null);
    const adaFeed = await db.listRecentWorkoutsForMember({ userId: ada.id, groupId: alpha.id });
    assert.equal(adaFeed?.some((post) => post.id === cyrusPost.id), false);
    assert.equal(await db.getCommunityWorkoutDetailForMember({
      userId: ada.id,
      groupId: alpha.id,
      workoutSessionId: cyrusPost.id,
    }), null);

    assert.deepEqual(await db.unblockUserForMember({ blockerId: cyrus.id, blockedId: ada.id }), { ok: true });
    const restored = await db.listRecentWorkoutsForMember({
      userId: cyrus.id,
      groupId: alpha.id,
      includeReactionCounts: true,
    });
    assert.ok(restored?.some((post) => post.id === adaPost.id));
    assert.equal(restored?.find((post) => post.id === byronPost.id)?.reactionCounts?.fire, 1);
    assert.ok((await db.listRecentWorkoutsForMember({ userId: ada.id, groupId: alpha.id }))
      ?.some((post) => post.id === cyrusPost.id));

    assert.deepEqual(await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "post",
      targetId: cyrusPost.id,
      reason: "spam",
    }), { ok: false, reason: "own_content" });
    assert.deepEqual(await db.createContentReportForMember({
      userId: dana.id,
      targetType: "post",
      targetId: adaPost.id,
      reason: "harassment",
    }), { ok: false, reason: "not_found" });
    assert.deepEqual(await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "other" in {} ? "post" : "post",
      targetId: crypto.randomUUID(),
      reason: "hate",
    }), { ok: false, reason: "not_found" });
    assert.equal((await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "comment",
      targetId: cyrusOnByron.id,
      reason: "other",
    })).ok, false);

    const postReport = await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "post",
      targetId: byronPost.id,
      reason: "spam",
      details: "  selling something  ",
    });
    assert.equal(postReport.ok, true);
    assert.equal(postReport.blocked, false);
    const duplicate = await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "post",
      targetId: byronPost.communityPostId ?? byronPost.id,
      reason: "false_info",
      alsoBlock: true,
    });
    assert.equal(duplicate.ok, true);
    assert.equal(duplicate.blocked, true);
    if (postReport.ok && duplicate.ok) assert.equal(duplicate.report.id, postReport.report.id);
    assert.equal(await countRows(client, "content_reports", "reporter_id = $1", [cyrus.id]), 1);
    assert.equal((await db.listRecentWorkoutsForMember({ userId: cyrus.id, groupId: alpha.id }))
      ?.some((post) => post.id === byronPost.id), false);
    assert.equal((await db.listRecentWorkoutsForMember({ userId: ada.id, groupId: alpha.id }))
      ?.some((post) => post.id === byronPost.id), true);
    assert.equal(await countRows(client, "user_blocks", "blocker_id = $1 and blocked_id = $2", [cyrus.id, byron.id]), 1);

    await db.unblockUserForMember({ blockerId: cyrus.id, blockedId: byron.id });
    const commentReport = await db.createContentReportForMember({
      userId: byron.id,
      targetType: "comment",
      targetId: cyrusOnByron.id,
      reason: "violence_self_harm",
      details: "worried",
    });
    assert.equal(commentReport.ok, true);
    assert.equal((await db.listCommunityPostCommentsForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: byronPost.id,
    }))?.some((comment) => comment.id === cyrusOnByron.id), false);
    assert.ok((await db.listCommunityPostCommentsForMember({
      userId: ada.id,
      groupId: alpha.id,
      workoutSessionId: byronPost.id,
    }))?.some((comment) => comment.id === cyrusOnByron.id));

    assert.equal(await db.deleteCommunityCommentForMember({
      userId: cyrus.id,
      groupId: alpha.id,
      commentId: adaOnByron.id,
    }), null);
    assert.deepEqual(await db.deleteCommunityCommentForMember({
      userId: ada.id,
      groupId: alpha.id,
      commentId: adaOnByron.id,
    }), { deletedBy: "author" });
    const removedPost = await db.softRemoveCommunityPost({
      actorId: ada.id,
      groupId: alpha.id,
      workoutSessionId: byronPost.id,
    });
    assert.equal(removedPost?.postId.length, 36);
    assert.equal(await countRows(client, "community_posts", "workout_session_id = $1 and removed_at is null", [byronPost.id]), 0);
    assert.equal(await countRows(client, "workout_sessions", "id = $1", [byronPost.id]), 1);
    assert.equal((await db.listRecentWorkoutsForMember({ userId: ada.id, groupId: alpha.id }))
      ?.some((post) => post.id === byronPost.id), false);
    assert.equal(
      await scalar(client, "postgres", null, "select status from content_reports where id = $1", [
        postReport.ok ? postReport.report.id : null,
      ]),
      "removed",
    );

    const fresh = await loggedWorkout(db, byron, alpha.id, "Still mine");
    assert.ok(fresh);
    const freshReport = await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "post",
      targetId: fresh.id,
      reason: "sexual",
    });
    assert.equal(freshReport.ok, true);
    assert.ok(await db.deleteCommunityPostForOwner({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: fresh.id,
      deleteWorkout: false,
    }));
    assert.equal(
      await scalar(client, "postgres", null, "select status from content_reports where id = $1", [
        freshReport.ok ? freshReport.report.id : null,
      ]),
      "dismissed",
    );
    assert.equal(
      await scalar(client, "postgres", null, "select resolved_at is not null from content_reports where id = $1", [
        freshReport.ok ? freshReport.report.id : null,
      ]),
      true,
    );

    const adaPostId = await scalar(
      client,
      "postgres",
      null,
      "select id from community_posts where workout_session_id = $1",
      [adaPost.id],
    );
    const inserted = await queryAs(
      client,
      "authenticated",
      cyrus.id,
      `insert into content_reports (reporter_id, group_id, target_type, target_id, target_user_id, reason)
       values ($1, $2, 'post', $3, $4, 'hate')`,
      [cyrus.id, alpha.id, adaPostId, ada.id],
    );
    assert.equal(inserted.rowCount, 1);
    await expectDenied(
      client,
      "authenticated",
      cyrus.id,
      `insert into content_reports (reporter_id, group_id, target_type, target_id, target_user_id, reason)
       values ($1, $2, 'post', $3, $4, 'spam')`,
      [cyrus.id, alpha.id, await scalar(client, "postgres", null, "select id from community_posts where workout_session_id = $1", [cyrusPost.id]), cyrus.id],
      /row-level security/i,
    );
    const ownRows = await idsAs(
      client,
      "authenticated",
      cyrus.id,
      "select id from content_reports where reporter_id = $1",
      [cyrus.id],
    );
    assert.ok(ownRows.length >= 1);
    assert.deepEqual(
      await idsAs(client, "authenticated", ada.id, "select id from content_reports where reporter_id = $1", [cyrus.id]),
      [],
    );
    const memberUpdate = await queryAs(
      client,
      "authenticated",
      cyrus.id,
      "update content_reports set status = 'dismissed' where reporter_id = $1",
      [cyrus.id],
    );
    assert.equal(memberUpdate.rowCount, 0);

    const keepTarget = await loggedWorkout(db, byron, alpha.id, "Keep this");
    assert.ok(keepTarget);
    const keepReport = await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "post",
      targetId: keepTarget.id,
      reason: "spam",
    });
    assert.equal(keepReport.ok, true);
    const kept = await db.reviewContentReport({
      actorId: ada.id,
      reportId: keepReport.ok ? keepReport.report.id : "",
      action: "keep",
    });
    assert.equal(kept.ok, true);
    assert.equal(
      await scalar(client, "postgres", null, "select status from content_reports where id = $1", [
        keepReport.ok ? keepReport.report.id : null,
      ]),
      "dismissed",
    );
    assert.equal(
      await countRows(client, "community_posts", "workout_session_id = $1 and removed_at is null", [keepTarget.id]),
      1,
    );

    const removeTarget = await loggedWorkout(db, byron, alpha.id, "Remove this");
    assert.ok(removeTarget);
    const removeComment = await db.createCommunityPostCommentForMember({
      userId: byron.id,
      displayName: byron.displayName,
      groupId: alpha.id,
      workoutSessionId: removeTarget.id,
      text: "Please hide me",
    });
    assert.ok(removeComment);
    const commentFlag = await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "comment",
      targetId: removeComment.id,
      reason: "hate",
    });
    assert.equal(commentFlag.ok, true);
    const removedComment = await db.reviewContentReport({
      actorId: ada.id,
      reportId: commentFlag.ok ? commentFlag.report.id : "",
      action: "remove",
    });
    assert.equal(removedComment.ok, true);
    assert.equal(
      await countRows(client, "community_post_comments", "id = $1 and removed_at is not null", [removeComment.id]),
      1,
    );
    assert.equal(await countRows(client, "workout_sessions", "id = $1", [removeTarget.id]), 1);
    const restoredComment = await db.reviewContentReport({
      actorId: ada.id,
      reportId: commentFlag.ok ? commentFlag.report.id : "",
      action: "restore",
    });
    assert.equal(restoredComment.ok, true);
    assert.equal(
      await scalar(client, "postgres", null, "select status from content_reports where id = $1", [
        commentFlag.ok ? commentFlag.report.id : null,
      ]),
      "open",
    );
    assert.equal(
      await countRows(client, "community_post_comments", "id = $1 and removed_at is null", [removeComment.id]),
      1,
    );

    const removePostReport = await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "post",
      targetId: removeTarget.id,
      reason: "spam",
    });
    assert.equal(removePostReport.ok, true);
    const removedPostOnly = await db.reviewContentReport({
      actorId: ada.id,
      reportId: removePostReport.ok ? removePostReport.report.id : "",
      action: "remove",
    });
    assert.equal(removedPostOnly.ok, true);
    assert.equal(
      await countRows(client, "community_posts", "workout_session_id = $1 and removed_at is not null", [removeTarget.id]),
      1,
    );
    assert.equal(await countRows(client, "workout_sessions", "id = $1", [removeTarget.id]), 1);
    const restoredPost = await db.reviewContentReport({
      actorId: ada.id,
      reportId: removePostReport.ok ? removePostReport.report.id : "",
      action: "restore",
    });
    assert.equal(restoredPost.ok, true);
    assert.equal(
      await countRows(client, "community_posts", "workout_session_id = $1 and removed_at is null", [removeTarget.id]),
      1,
    );

    await queryAs(
      client,
      "authenticated",
      cyrus.id,
      "insert into user_blocks (blocker_id, blocked_id) values ($1, $2)",
      [cyrus.id, ada.id],
    );
    await expectDenied(
      client,
      "authenticated",
      cyrus.id,
      "insert into user_blocks (blocker_id, blocked_id) values ($1, $1)",
      [cyrus.id],
      /row-level security|check constraint/i,
    );
    assert.deepEqual(
      await columnAs(client, "authenticated", ada.id, "select blocked_id from user_blocks where blocker_id = $1", [cyrus.id], "blocked_id"),
      [],
    );
    assert.deepEqual(
      await columnAs(client, "authenticated", cyrus.id, "select blocked_id from user_blocks", [], "blocked_id"),
      [ada.id],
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

test("crew owner tools, leave, and hidden content after remove", async () => {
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
    const ada = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Ada Owner" });
    const sam = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Sam R." });
    const maya = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Maya T." });
    const crew = await db.createGroup({ ownerId: ada.id, name: "Morning Crew" });
    const joined = await db.joinGroupByInviteCode({ userId: sam.id, inviteCode: crew.inviteCode });
    assert.equal(joined?.alreadyMember, false);
    await db.joinGroupByInviteCode({ userId: maya.id, inviteCode: crew.inviteCode });

    const samPost = await loggedWorkout(db, sam, crew.id, "Sam run");
    await db.createCommunityPostCommentForMember({
      userId: sam.id,
      displayName: sam.displayName,
      groupId: crew.id,
      workoutSessionId: samPost.id,
      text: "Sam comment",
    });
    await db.setCommunityPostReactionForMember({
      userId: sam.id,
      groupId: crew.id,
      workoutSessionId: samPost.id,
      reactionType: "fire",
    });

    await assert.rejects(
      () => db.updateCrewForOwner({ userId: sam.id, groupId: crew.id, name: "Hacked" }),
      (error) => error.name === "CrewRequestError" && error.statusCode === 403,
    );
    await assert.rejects(
      () => db.resetCrewInviteCodeForOwner({ userId: sam.id, groupId: crew.id }),
      (error) => error.name === "CrewRequestError" && error.statusCode === 403,
    );
    await assert.rejects(
      () => db.transferCrewOwnership({ userId: sam.id, groupId: crew.id, newOwnerId: maya.id }),
      (error) => error.name === "CrewRequestError" && error.statusCode === 403,
    );
    await assert.rejects(
      () => db.removeCrewMember({ userId: sam.id, groupId: crew.id, memberId: maya.id }),
      (error) => error.name === "CrewRequestError" && error.statusCode === 403,
    );

    const removed = await db.removeCrewMember({
      userId: ada.id,
      groupId: crew.id,
      memberId: sam.id,
    });
    assert.equal(removed.displayName, "Sam R.");
    assert.equal(await db.getGroupForMember({ groupId: crew.id, userId: sam.id }), null);
    assert.equal(
      await db.listRecentWorkoutsForMember({ userId: sam.id, groupId: crew.id }),
      null,
    );

    const remainingFeed = await db.listRecentWorkoutsForMember({
      userId: ada.id,
      groupId: crew.id,
    });
    assert.equal(remainingFeed?.some((item) => item.userId === sam.id), false);

    const adaPost = await loggedWorkout(db, ada, crew.id, "Ada run");
    await db.createCommunityPostCommentForMember({
      userId: sam.id,
      displayName: sam.displayName,
      groupId: crew.id,
      workoutSessionId: adaPost.id,
      text: "Should not post",
    }).then((result) => assert.equal(result, null));
    const comments = await db.listCommunityPostCommentsForMember({
      userId: ada.id,
      groupId: crew.id,
      workoutSessionId: adaPost.id,
    });
    assert.equal(comments?.some((comment) => comment.userId === sam.id), false);

    assert.deepEqual(
      await idsAs(client, "authenticated", sam.id, "select id from groups"),
      [],
    );
    assert.deepEqual(
      await idsAs(
        client,
        "authenticated",
        ada.id,
        "select id from community_posts where user_id = $1",
        [sam.id],
      ),
      [],
    );
    assert.deepEqual(
      await idsAs(
        client,
        "authenticated",
        ada.id,
        "select id from community_post_comments where user_id = $1",
        [sam.id],
      ),
      [],
    );
    assert.deepEqual(
      await idsAs(
        client,
        "authenticated",
        ada.id,
        "select id from community_post_reactions where user_id = $1",
        [sam.id],
      ),
      [],
    );

    const rejoined = await db.joinGroupByInviteCode({
      userId: sam.id,
      inviteCode: crew.inviteCode,
    });
    assert.equal(rejoined?.alreadyMember, false);
    const afterRejoin = await db.listRecentWorkoutsForMember({
      userId: ada.id,
      groupId: crew.id,
    });
    assert.equal(afterRejoin?.some((item) => item.userId === sam.id), false);
    const fresh = await loggedWorkout(db, sam, crew.id, "Fresh start");
    const feedAfterFresh = await db.listRecentWorkoutsForMember({
      userId: ada.id,
      groupId: crew.id,
    });
    assert.equal(feedAfterFresh?.some((item) => item.id === fresh.id), true);
    assert.equal(feedAfterFresh?.some((item) => item.id === samPost.id), false);

    const weekStart = new Date("2026-11-09T00:00:00.000Z");
    const weekEnd = new Date("2026-11-16T00:00:00.000Z");
    const members = await db.listCrewMembers({
      groupId: crew.id,
      viewerUserId: ada.id,
      weekStart,
      weekEnd,
    });
    assert.equal(members[0].role, "owner");
    assert.ok(members.every((member) => typeof member.workoutsThisWeek === "number"));

    await db.setCrewNotificationPrefs({
      userId: sam.id,
      groupId: crew.id,
      prefs: {
        muteAll: true,
        crewWorkout: false,
        crewComment: false,
        crewReaction: false,
      },
    });
    assert.equal(
      await db.crewAlertEnabledForUser({
        userId: sam.id,
        groupId: crew.id,
        alertType: "crew_workout",
      }),
      false,
    );

    await assert.rejects(
      () => db.leaveCrew({ userId: ada.id, groupId: crew.id }),
      (error) => error.name === "CrewRequestError" && error.statusCode === 409,
    );
    await db.transferCrewOwnership({
      userId: ada.id,
      groupId: crew.id,
      newOwnerId: maya.id,
    });
    const left = await db.leaveCrew({ userId: ada.id, groupId: crew.id });
    assert.equal(left.closed, false);
    assert.equal(await db.getGroupForMember({ groupId: crew.id, userId: ada.id }), null);

    const solo = await db.createGroup({ ownerId: maya.id, name: "Solo Crew" });
    const closed = await db.leaveCrew({ userId: maya.id, groupId: solo.id });
    assert.equal(closed.closed, true);
    assert.equal(await db.getGroupForMember({ groupId: solo.id, userId: maya.id }), null);
  } finally {
    await client.end();
    if (globalThis.repinPool) {
      await globalThis.repinPool.end();
      globalThis.repinPool = undefined;
      globalThis.repinDatabase = undefined;
    }
  }
});

test("personal record badges stay private unless shared on a visible post", async () => {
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
    const byron = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Byron" });
    const cyrus = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Cyrus" });
    const dana = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Dana" });
    const crew = await db.createGroup({ ownerId: ada.id, name: "Morning Crew" });
    await db.joinGroup({ userId: byron.id, groupId: crew.id, inviteCode: crew.inviteCode });
    await db.joinGroup({ userId: dana.id, groupId: crew.id, inviteCode: crew.inviteCode });

    const posted = await db.createWorkoutForMember({
      userId: ada.id,
      displayName: ada.displayName,
      groupId: crew.id,
      workoutType: "strength_training",
      title: "Back Squat",
      name: "Back Squat",
      durationMinutes: null,
      effort: 3,
      caption: null,
      photoPath: null,
      occurredAt: new Date("2026-11-09T12:00:00.000Z"),
      movements: [{
        movementName: "Back Squat",
        notes: null,
        sets: [{ reps: 1, load: 325, loadUnit: "lb" }],
      }],
    });
    assert.ok(posted);
    assert.equal(posted.pr.prompts.length, 1);
    const prompt = posted.pr.prompts[0];
    const answered = await db.answerPersonalRecordPrompts({
      userId: ada.id,
      groupId: crew.id,
      sessionId: posted.id,
      answers: [{ kind: prompt.kind, key: prompt.key, confirmed: true }],
    });
    assert.equal(answered.detected.length, 1);
    const badges = await db.shareSessionPersonalRecords({
      userId: ada.id,
      groupId: crew.id,
      sessionId: posted.id,
    });
    assert.equal(badges.length, 1);

    const adaRecords = await idsAs(
      client,
      "authenticated",
      ada.id,
      "select id from personal_records",
    );
    assert.equal(adaRecords.length, 1);
    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from personal_records"),
      [],
    );
    assert.deepEqual(
      await idsAs(client, "authenticated", cyrus.id, "select id from personal_records"),
      [],
    );

    const memberBadges = await idsAs(
      client,
      "authenticated",
      byron.id,
      "select id from community_post_prs",
    );
    assert.deepEqual(memberBadges, [badges[0].id]);
    assert.deepEqual(
      await idsAs(client, "authenticated", cyrus.id, "select id from community_post_prs"),
      [],
    );

    await db.leaveCrew({ userId: dana.id, groupId: crew.id });
    assert.deepEqual(
      await idsAs(client, "authenticated", dana.id, "select id from community_post_prs"),
      [],
    );

    await db.blockUserForMember({ blockerId: byron.id, blockedId: ada.id });
    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from community_post_prs"),
      [],
    );
    await db.unblockUserForMember({ blockerId: byron.id, blockedId: ada.id });
    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from community_post_prs"),
      [badges[0].id],
    );
    await db.blockUserForMember({ blockerId: ada.id, blockedId: byron.id });
    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from community_post_prs"),
      [],
    );

    const helpers = await client.query(`
      select p.proname, p.prosecdef, p.provolatile, p.proconfig
      from pg_proc as p
      join pg_namespace as n on n.oid = p.pronamespace
      where n.nspname = 'private'
        and p.proname in ('can_access_community_post', 'is_blocked_between')
      order by p.proname
    `);
    assert.deepEqual(
      helpers.rows.map((row) => row.proname),
      ["can_access_community_post", "is_blocked_between"],
    );
    const accessHelper = helpers.rows.find((row) => row.proname === "can_access_community_post");
    for (const helper of helpers.rows) {
      assert.equal(helper.prosecdef, true, helper.proname);
      assert.equal(helper.provolatile, "s", helper.proname);
      assert.deepEqual(helper.proconfig, accessHelper.proconfig, helper.proname);
      assert.match(helper.proconfig?.[0] ?? "", /^search_path=/);
    }
    const helperGrants = await client.query(`
      select
        has_function_privilege('anon', 'private.is_blocked_between(uuid, uuid)', 'execute') as anon_block,
        has_function_privilege('authenticated', 'private.is_blocked_between(uuid, uuid)', 'execute') as user_block,
        has_table_privilege('authenticated', 'public.personal_records', 'select') as pr_select,
        has_table_privilege('authenticated', 'public.personal_records', 'insert') as pr_insert,
        has_table_privilege('authenticated', 'public.personal_records', 'update') as pr_update,
        has_table_privilege('authenticated', 'public.personal_records', 'delete') as pr_delete,
        has_table_privilege('authenticated', 'public.community_post_prs', 'select') as badge_select,
        has_table_privilege('authenticated', 'public.community_post_prs', 'insert') as badge_insert,
        has_table_privilege('authenticated', 'public.community_post_prs', 'update') as badge_update,
        has_table_privilege('authenticated', 'public.community_post_prs', 'delete') as badge_delete
    `);
    assert.equal(helperGrants.rows[0].anon_block, false);
    assert.equal(helperGrants.rows[0].user_block, true);
    assert.equal(helperGrants.rows[0].pr_select, true);
    assert.equal(helperGrants.rows[0].pr_insert, false);
    assert.equal(helperGrants.rows[0].pr_update, false);
    assert.equal(helperGrants.rows[0].pr_delete, false);
    assert.equal(helperGrants.rows[0].badge_select, true);
    assert.equal(helperGrants.rows[0].badge_insert, false);
    assert.equal(helperGrants.rows[0].badge_update, false);
    assert.equal(helperGrants.rows[0].badge_delete, false);

    const outsiderShare = await db.shareSessionPersonalRecords({
      userId: byron.id,
      groupId: crew.id,
      sessionId: posted.id,
    });
    assert.deepEqual(outsiderShare, []);
    const outsiderAnswer = await db.answerPersonalRecordPrompts({
      userId: byron.id,
      groupId: crew.id,
      sessionId: posted.id,
      answers: [{ kind: prompt.kind, key: prompt.key, confirmed: true }],
    });
    assert.deepEqual(outsiderAnswer.detected, []);
    assert.equal(
      await countRows(client, "personal_records", "user_id = $1", [byron.id]),
      0,
    );

    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "insert into personal_records (user_id, kind, key, display_label, display_value, source, baseline_only, celebrated) values ($1, 'heaviest_single', 'hs:forged', 'Forged', '1', 'logged', true, false)",
      [ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "update personal_records set display_label = 'hack' where user_id = $1",
      [ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "delete from personal_records where user_id = $1",
      [ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "insert into community_post_prs (post_id, user_id, kind, key, display_label, display_value) values ($1, $2, 'heaviest_single', 'hs:forged', 'Forged', '1')",
      [posted.communityPostId, ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "update community_post_prs set display_label = 'hack' where user_id = $1",
      [ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "delete from community_post_prs where user_id = $1",
      [ada.id],
      /permission denied/i,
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

test("goals stay owner-private and Goal badges follow post visibility", async () => {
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
    const byron = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Byron" });
    const cyrus = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Cyrus" });
    const dana = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Dana" });
    const crew = await db.createGroup({ ownerId: ada.id, name: "Morning Crew" });
    await db.joinGroup({ userId: byron.id, groupId: crew.id, inviteCode: crew.inviteCode });
    await db.joinGroup({ userId: dana.id, groupId: crew.id, inviteCode: crew.inviteCode });

    const created = await db.createGoalForUser({
      userId: ada.id,
      kind: "lift",
      metric: "load",
      sportFilter: null,
      target: 300,
      displayUnit: "lb",
      schedule: "one_time",
      deadlineAt: null,
      timeZone: "America/Chicago",
      movementId: null,
      movementName: "Back Squat",
      lane: null,
    });
    assert.ok(created.id);

    const adaGoals = await idsAs(client, "authenticated", ada.id, "select id from goals");
    assert.deepEqual(adaGoals, [created.id]);
    assert.deepEqual(await idsAs(client, "authenticated", byron.id, "select id from goals"), []);
    assert.deepEqual(await idsAs(client, "authenticated", cyrus.id, "select id from goals"), []);
    assert.deepEqual(await idsAs(client, "authenticated", byron.id, "select id from goal_periods"), []);

    const posted = await db.createWorkoutForMember({
      userId: ada.id,
      displayName: ada.displayName,
      groupId: crew.id,
      workoutType: "strength_training",
      title: "Back Squat",
      name: "Back Squat",
      durationMinutes: 48,
      effort: 3,
      caption: null,
      photoPath: null,
      occurredAt: new Date(),
      movements: [{
        movementName: "Back Squat",
        notes: null,
        sets: [{ reps: 1, load: 315, loadUnit: "lb" }],
      }],
    });
    assert.ok(posted.goals.reached.length >= 1);
    const badges = await db.shareSessionGoalBadges({
      userId: ada.id,
      groupId: crew.id,
      sessionId: posted.id,
    });
    assert.equal(badges.length, 1);

    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from community_post_goals"),
      [badges[0].id],
    );
    assert.deepEqual(
      await idsAs(client, "authenticated", cyrus.id, "select id from community_post_goals"),
      [],
    );

    await db.leaveCrew({ userId: dana.id, groupId: crew.id });
    assert.deepEqual(
      await idsAs(client, "authenticated", dana.id, "select id from community_post_goals"),
      [],
    );

    await db.blockUserForMember({ blockerId: byron.id, blockedId: ada.id });
    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from community_post_goals"),
      [],
    );
    await db.unblockUserForMember({ blockerId: byron.id, blockedId: ada.id });
    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from community_post_goals"),
      [badges[0].id],
    );
    await db.blockUserForMember({ blockerId: ada.id, blockedId: byron.id });
    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from community_post_goals"),
      [],
    );

    const grants = await client.query(`
      select
        has_table_privilege('authenticated', 'public.goals', 'select') as goals_select,
        has_table_privilege('authenticated', 'public.goals', 'insert') as goals_insert,
        has_table_privilege('authenticated', 'public.goals', 'update') as goals_update,
        has_table_privilege('authenticated', 'public.goals', 'delete') as goals_delete,
        has_table_privilege('authenticated', 'public.goal_periods', 'select') as periods_select,
        has_table_privilege('authenticated', 'public.goal_periods', 'insert') as periods_insert,
        has_table_privilege('authenticated', 'public.community_post_goals', 'select') as badge_select,
        has_table_privilege('authenticated', 'public.community_post_goals', 'insert') as badge_insert,
        has_table_privilege('authenticated', 'public.community_post_goals', 'update') as badge_update,
        has_table_privilege('authenticated', 'public.community_post_goals', 'delete') as badge_delete
    `);
    assert.equal(grants.rows[0].goals_select, true);
    assert.equal(grants.rows[0].goals_insert, false);
    assert.equal(grants.rows[0].goals_update, false);
    assert.equal(grants.rows[0].goals_delete, false);
    assert.equal(grants.rows[0].periods_select, true);
    assert.equal(grants.rows[0].periods_insert, false);
    assert.equal(grants.rows[0].badge_select, true);
    assert.equal(grants.rows[0].badge_insert, false);
    assert.equal(grants.rows[0].badge_update, false);
    assert.equal(grants.rows[0].badge_delete, false);

    const helpers = await client.query(`
      select p.proname, p.prosecdef, p.provolatile, p.proconfig,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
        has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
        exists(
          select 1
          from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as acl
          where acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
        ) as public_execute
      from pg_proc as p
      join pg_namespace as n on n.oid = p.pronamespace
      where n.nspname = 'private'
        and p.proname in (
          'can_access_community_post',
          'is_blocked_between',
          'goal_badge_post_visible'
        )
      order by p.proname
    `);
    assert.equal(helpers.rows.length, 3);
    for (const helper of helpers.rows) {
      assert.equal(helper.prosecdef, true, helper.proname);
      assert.equal(helper.provolatile, "s", helper.proname);
      assert.equal(helper.authenticated_execute, true, helper.proname);
      assert.equal(helper.anon_execute, false, helper.proname);
      assert.equal(helper.public_execute, false, helper.proname);
      assert.ok(
        (helper.proconfig ?? []).some((entry) => entry === "search_path=" || entry === "search_path=\"\""),
        helper.proname,
      );
    }

    await assert.rejects(
      () => client.query(
        `insert into goals (
           user_id, title, kind, metric, target_value, schedule, starts_at, time_zone, activation_at, state, active_slot
         ) values ($1, 'Null slot', 'volume', 'workout_count', 1, 'weekly', now(), 'America/Chicago', now(), 'active', null)`,
        [ada.id],
      ),
      /goals_slot_state_check|check constraint/i,
    );
    await assert.rejects(
      () => client.query(
        `insert into goals (
           user_id, title, kind, metric, target_value, schedule, starts_at, time_zone, activation_at, state, active_slot
         ) values ($1, 'Sixth', 'volume', 'workout_count', 1, 'weekly', now(), 'America/Chicago', now(), 'active', 6)`,
        [ada.id],
      ),
      /goals_slot_state_check|check constraint/i,
    );
    await client.query(
      `insert into goals (
         user_id, title, kind, metric, target_value, schedule, starts_at, time_zone, activation_at, state, active_slot
       ) values ($1, 'Cap weekly', 'volume', 'workout_count', 1, 'weekly', now(), 'America/Chicago', now(), 'active', 1)`,
      [ada.id],
    );
    await assert.rejects(
      () => client.query(
        `insert into goals (
           user_id, title, kind, metric, target_value, schedule, starts_at, time_zone, activation_at, state, active_slot
         ) values ($1, 'Dup slot', 'volume', 'workout_count', 1, 'weekly', now(), 'America/Chicago', now(), 'active', 1)`,
        [ada.id],
      ),
      /goals_user_active_slot_unique|unique/i,
    );

    const policy = await client.query(`
      select pg_get_expr(p.polqual, p.polrelid) as using_predicate
      from pg_policy p
      join pg_class c on c.oid = p.polrelid
      where c.relname = 'community_post_goals'
        and p.polname = 'community_post_goals_select_member'
    `);
    assert.match(policy.rows[0].using_predicate, /goal_badge_post_visible/);
    assert.doesNotMatch(policy.rows[0].using_predicate, /removed_at is null/);

    await client.query("update community_posts set removed_at = now() where id = $1", [posted.communityPostId]);
    assert.deepEqual(
      await idsAs(client, "authenticated", byron.id, "select id from community_post_goals"),
      [],
    );
    assert.deepEqual(
      await idsAs(client, "authenticated", ada.id, "select id from community_post_goals"),
      [badges[0].id],
    );
    await client.query("update community_posts set removed_at = null where id = $1", [posted.communityPostId]);

    const byronGoal = await db.createGoalForUser({
      userId: byron.id,
      kind: "lift",
      metric: "load",
      sportFilter: null,
      target: 200,
      displayUnit: "lb",
      schedule: "one_time",
      deadlineAt: null,
      timeZone: "America/Chicago",
      movementId: null,
      movementName: "Bench Press",
      lane: null,
    });
    const byronPosted = await db.createWorkoutForMember({
      userId: byron.id,
      displayName: byron.displayName,
      groupId: crew.id,
      workoutType: "strength_training",
      title: "Bench Press",
      name: "Bench Press",
      durationMinutes: 40,
      effort: 3,
      caption: null,
      photoPath: null,
      occurredAt: new Date(),
      movements: [{
        movementName: "Bench Press",
        notes: null,
        sets: [{ reps: 1, load: 225, loadUnit: "lb" }],
      }],
    });
    assert.ok(byronPosted.goals.reached.some((item) => item.goalId === byronGoal.id));
    const byronBadges = await db.shareSessionGoalBadges({
      userId: byron.id,
      groupId: crew.id,
      sessionId: byronPosted.id,
    });
    assert.equal(byronBadges.length, 1);
    await db.leaveCrew({ userId: byron.id, groupId: crew.id });
    await assert.rejects(
      () => db.shareSessionGoalBadges({
        userId: byron.id,
        groupId: crew.id,
        sessionId: byronPosted.id,
      }),
      (error) => error.name === "GoalRequestError" && error.statusCode === 403,
    );

    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "insert into goals (user_id, title, kind, metric, target_value, schedule, starts_at, time_zone, activation_at, active_slot) values ($1, 'Hack', 'volume', 'workout_count', 1, 'weekly', now(), 'America/Chicago', now(), 1)",
      [ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "update goals set title = 'hack' where user_id = $1",
      [ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "delete from goals where user_id = $1",
      [ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "insert into community_post_goals (post_id, user_id, goal_period_id, display_label, display_value, reached_at) values ($1, $2, $3, 'Hack', '1', now())",
      [posted.communityPostId, ada.id, posted.goals.reached[0].periodId],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "update community_post_goals set display_label = 'hack' where user_id = $1",
      [ada.id],
      /permission denied/i,
    );
    await expectDenied(
      client,
      "authenticated",
      ada.id,
      "delete from community_post_goals where user_id = $1",
      [ada.id],
      /permission denied/i,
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

test("API and RLS share one workout visibility predicate", async () => {
  await assertCanonicalPredicateWired();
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
    const byron = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Byron" });
    const cyrus = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Cyrus" });
    const dana = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Dana" });
    const alpha = await db.createGroup({ ownerId: ada.id, name: "Alpha" });
    const beta = await db.createGroup({ ownerId: ada.id, name: "Beta" });
    await db.joinGroup({ userId: byron.id, groupId: alpha.id, inviteCode: alpha.inviteCode });
    await db.joinGroup({ userId: cyrus.id, groupId: alpha.id, inviteCode: alpha.inviteCode });
    await db.joinGroup({ userId: byron.id, groupId: beta.id, inviteCode: beta.inviteCode });

    const shared = await loggedWorkout(db, ada, alpha.id, "Shared run");
    await client.query(
      `insert into community_posts (user_id, group_id, workout_session_id, caption)
       values ($1, $2, $3, 'Beta caption')`,
      [ada.id, beta.id, shared.id],
    );
    const postlessId = crypto.randomUUID();
    await client.query(
      `insert into workout_sessions (id, user_id, workout_type, name, occurred_at)
       values ($1, $2, 'run', 'Postless', now())`,
      [postlessId, ada.id],
    );
    const adaDefinition = await db.createWorkoutDefinition({
      createdByUserId: ada.id,
      title: "Ada plan",
      sourceType: "manual",
      blocks: [{
        position: 0,
        type: "straight_sets",
        movements: [{ movementName: "Squat", position: 0, notes: "secret target" }],
      }],
    });
    await client.query(
      "update workout_sessions set workout_definition_id = $1 where id = $2",
      [adaDefinition.id, shared.id],
    );
    const byronForeignSession = crypto.randomUUID();
    await client.query(
      `insert into workout_sessions (id, user_id, workout_definition_id, workout_type, name, occurred_at)
       values ($1, $2, $3, 'run', 'Byron using Ada plan', now())`,
      [byronForeignSession, byron.id, adaDefinition.id],
    );
    await client.query(
      `insert into community_posts (user_id, group_id, workout_session_id, caption)
       values ($1, $2, $3, 'Borrowed')`,
      [byron.id, alpha.id, byronForeignSession],
    );
    const mismatchedSession = crypto.randomUUID();
    const mismatched = crypto.randomUUID();
    await client.query(
      `insert into workout_sessions (id, user_id, workout_type, name, occurred_at)
       values ($1, $2, 'run', 'Ada private', now())`,
      [mismatchedSession, ada.id],
    );
    await client.query(
      `insert into community_posts (id, user_id, group_id, workout_session_id, caption)
       values ($1, $2, $3, $4, 'Mismatched owner')`,
      [mismatched, byron.id, alpha.id, mismatchedSession],
    );

    const byronComment = await db.createCommunityPostCommentForMember({
      userId: byron.id,
      displayName: byron.displayName,
      groupId: alpha.id,
      workoutSessionId: shared.id,
      text: "Byron note",
    });
    await db.setCommunityPostReactionForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
      reactionType: "fire",
    });

    const alphaPostId = await scalar(
      client, "postgres", null,
      "select id from community_posts where workout_session_id = $1 and group_id = $2",
      [shared.id, alpha.id],
    );
    const betaPostId = await scalar(
      client, "postgres", null,
      "select id from community_posts where workout_session_id = $1 and group_id = $2",
      [shared.id, beta.id],
    );
    const byronPostId = await scalar(
      client, "postgres", null,
      "select id from community_posts where workout_session_id = $1",
      [byronForeignSession],
    );

    await assertViewerParity(db, client, {
      viewerId: byron.id,
      groupId: alpha.id,
      socialPostIds: [alphaPostId, byronPostId],
      hiddenPostIds: [mismatched],
      visibleSessionIds: [shared.id, byronForeignSession],
      hiddenSessionIds: [postlessId, mismatchedSession],
      ownerSessionIds: [byronForeignSession],
      ownerPostIds: [byronPostId, mismatched],
    });
    await assertViewerParity(db, client, {
      viewerId: ada.id,
      groupId: alpha.id,
      socialPostIds: [alphaPostId, byronPostId],
      hiddenPostIds: [mismatched],
      visibleSessionIds: [shared.id, postlessId, mismatchedSession],
      hiddenSessionIds: [],
      ownerSessionIds: [shared.id, postlessId, mismatchedSession],
      ownerPostIds: [alphaPostId, betaPostId],
    });
    await assertViewerParity(db, client, {
      viewerId: dana.id,
      groupId: alpha.id,
      socialPostIds: [],
      hiddenPostIds: [alphaPostId, byronPostId, betaPostId, mismatched],
      visibleSessionIds: [],
      hiddenSessionIds: [shared.id, postlessId, byronForeignSession, mismatchedSession],
      ownerSessionIds: [],
      ownerPostIds: [],
      member: false,
    });

    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), true);
    assert.equal(await db.communityPostVisibleTo(byron.id, mismatched), false);
    assert.equal(await db.isWorkoutSessionVisibleTo(byron.id, shared.id), true);
    assert.equal(await db.isWorkoutSessionVisibleTo(byron.id, postlessId), false);
    assert.equal(await db.isWorkoutSessionVisibleTo(ada.id, postlessId), true);
    assert.equal((await db.getAuthorizedWorkoutDefinitionForViewer({
      viewerId: byron.id,
      definitionId: adaDefinition.id,
    }))?.title, "Ada plan");
    assert.equal((await db.getAuthorizedWorkoutDefinitionForViewer({
      viewerId: cyrus.id,
      definitionId: adaDefinition.id,
    }))?.title, "Ada plan");
    assert.equal(await db.getAuthorizedWorkoutDefinitionForViewer({
      viewerId: dana.id,
      definitionId: adaDefinition.id,
    }), null);
    assert.equal(
      await scalar(client, "authenticated", byron.id, "select title from workout_definitions where id = $1", [adaDefinition.id]),
      "Ada plan",
    );
    await client.query("update workout_sessions set workout_definition_id = null where id = $1", [shared.id]);
    assert.equal(await db.getAuthorizedWorkoutDefinitionForViewer({
      viewerId: byron.id,
      definitionId: adaDefinition.id,
    }), null);
    assert.equal(
      await scalar(client, "authenticated", byron.id, "select title from workout_definitions where id = $1", [adaDefinition.id]),
      undefined,
    );
    assert.equal(
      await scalar(client, "authenticated", byron.id, "select count(*)::int from workout_blocks where workout_definition_id = $1", [adaDefinition.id]),
      0,
    );
    assert.equal((await db.getWorkoutDefinition(adaDefinition.id))?.title, "Ada plan");
    await client.query(
      "update workout_sessions set workout_definition_id = $1 where id = $2",
      [adaDefinition.id, shared.id],
    );

    assert.equal(
      (await db.listRecentWorkoutsForMember({ userId: byron.id, groupId: alpha.id }))
        ?.find((row) => row.id === shared.id)?.caption,
      "Shared run",
    );
    assert.equal(
      (await db.listRecentWorkoutsForAuthorizedGroup({
        groupId: alpha.id,
        viewerUserId: byron.id,
      }))?.find((row) => row.id === shared.id)?.caption,
      "Shared run",
    );
    assert.equal((await db.getCommunityWorkoutDetailForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }))?.caption, "Shared run");
    assert.equal(await db.getCommunityWorkoutDetailForMember({
      userId: dana.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }), null);

    const reported = await db.createContentReportForMember({
      userId: byron.id,
      targetType: "post",
      targetId: alphaPostId,
      reason: "spam",
    });
    assert.equal(reported.ok, true);
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), false);
    assert.equal(await db.communityPostVisibleTo(cyrus.id, alphaPostId), true);
    assert.equal(await db.isWorkoutSessionVisibleTo(byron.id, shared.id), true);
    assert.equal((await db.listRecentWorkoutsForMember({ userId: byron.id, groupId: alpha.id }))
      ?.some((row) => row.communityPostId === alphaPostId), false);
    assert.equal((await db.listRecentWorkoutsForMember({ userId: byron.id, groupId: beta.id }))
      ?.some((row) => row.id === shared.id), true);
    assert.equal(await db.getCommunityWorkoutDetailForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }), null);
    assert.ok(await db.getCommunityWorkoutDetailForMember({
      userId: byron.id,
      groupId: beta.id,
      workoutSessionId: shared.id,
    }));
    const kept = await db.reviewContentReport({
      actorId: ada.id,
      reportId: reported.ok ? reported.report.id : "",
      action: "keep",
    });
    assert.equal(kept.ok, true);
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), false);
    await client.query("update content_reports set status = 'removed' where id = $1", [
      reported.ok ? reported.report.id : null,
    ]);
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), false);
    await client.query("update content_reports set status = 'open' where id = $1", [
      reported.ok ? reported.report.id : null,
    ]);
    await db.reviewContentReport({
      actorId: ada.id,
      reportId: reported.ok ? reported.report.id : "",
      action: "restore",
    });
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), false);

    const commentReport = await db.createContentReportForMember({
      userId: cyrus.id,
      targetType: "comment",
      targetId: byronComment.id,
      reason: "hate",
    });
    assert.equal(commentReport.ok, true);
    assert.equal(await db.communityCommentVisibleTo(cyrus.id, byronComment.id), false);
    assert.equal(await db.communityPostVisibleTo(cyrus.id, alphaPostId), true);
    assert.equal((await db.listCommunityPostCommentsForMember({
      userId: cyrus.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }))?.some((comment) => comment.id === byronComment.id), false);
    assert.ok((await db.listCommunityPostCommentsForMember({
      userId: ada.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }))?.some((comment) => comment.id === byronComment.id));
    assert.ok((await idsAs(
      client, "authenticated", byron.id,
      "select id from community_post_comments where id = $1",
      [byronComment.id],
    )).includes(byronComment.id));

    await db.blockUserForMember({ blockerId: cyrus.id, blockedId: ada.id });
    assert.equal(await db.communityPostVisibleTo(cyrus.id, alphaPostId), false);
    assert.equal(await db.communityPostVisibleTo(ada.id, alphaPostId), true);
    assert.equal(await db.getCommunityWorkoutDetailForMember({
      userId: cyrus.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }), null);
    await db.unblockUserForMember({ blockerId: cyrus.id, blockedId: ada.id });
    await db.blockUserForMember({ blockerId: ada.id, blockedId: cyrus.id });
    assert.equal(await db.communityPostVisibleTo(cyrus.id, alphaPostId), false);
    assert.deepEqual(
      await idsAs(client, "authenticated", cyrus.id, "select blocker_id from user_blocks"),
      [],
    );
    await db.unblockUserForMember({ blockerId: ada.id, blockedId: cyrus.id });
    assert.equal(await db.communityPostVisibleTo(cyrus.id, alphaPostId), true);

    await client.query(
      "delete from content_reports where reporter_id = $1 and target_type = 'post' and target_id = $2",
      [byron.id, alphaPostId],
    );
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), true);

    await db.leaveCrew({ userId: byron.id, groupId: alpha.id });
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), false);
    assert.equal(await db.listRecentWorkoutsForMember({ userId: byron.id, groupId: alpha.id }), null);
    assert.equal(await db.getCommunityWorkoutDetailForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }), null);
    assert.equal(await db.isWorkoutSessionVisibleTo(byron.id, byronForeignSession), true);
    assert.ok((await idsAs(
      client, "authenticated", byron.id,
      "select id from workout_sessions where id = $1",
      [byronForeignSession],
    )).includes(byronForeignSession));
    assert.equal((await db.listRecentWorkoutsForMember({ userId: byron.id, groupId: beta.id }))
      ?.some((row) => row.id === shared.id), true);
    await db.joinGroup({ userId: byron.id, groupId: alpha.id, inviteCode: alpha.inviteCode });
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), true);

    await db.transferCrewOwnership({
      userId: ada.id,
      groupId: alpha.id,
      newOwnerId: cyrus.id,
    });
    await db.leaveCrew({ userId: ada.id, groupId: alpha.id });
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), false);
    assert.equal(await db.isWorkoutSessionVisibleTo(ada.id, shared.id), true);
    assert.ok((await idsAs(
      client, "authenticated", ada.id,
      "select id from community_posts where id = $1",
      [alphaPostId],
    )).includes(alphaPostId));
    await db.joinGroup({ userId: ada.id, groupId: alpha.id, inviteCode: alpha.inviteCode });
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), false);

    const freshAda = await loggedWorkout(db, ada, alpha.id, "After rejoin");
    const freshPostId = await scalar(
      client, "postgres", null,
      "select id from community_posts where workout_session_id = $1 and group_id = $2",
      [freshAda.id, alpha.id],
    );
    assert.equal(await db.communityPostVisibleTo(byron.id, freshPostId), true);
    assert.equal(await db.communityPostVisibleTo(byron.id, alphaPostId), false);

    await db.softRemoveCommunityPost({
      actorId: ada.id,
      groupId: alpha.id,
      workoutSessionId: freshAda.id,
    });
    assert.equal(await db.communityPostVisibleTo(byron.id, freshPostId), false);
    assert.equal(await db.getCommunityWorkoutDetailForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: freshAda.id,
    }), null);
    assert.equal(await db.isWorkoutSessionVisibleTo(ada.id, freshAda.id), true);
    assert.ok((await idsAs(
      client, "authenticated", ada.id,
      "select id from community_posts where id = $1",
      [freshPostId],
    )).includes(freshPostId));
    assert.equal((await db.listRecentWorkoutsForMember({ userId: ada.id, groupId: alpha.id }))
      ?.some((row) => row.id === freshAda.id), false);

    await client.query("update groups set closed_at = now() where id = $1", [alpha.id]);
    assert.equal(await db.communityPostVisibleTo(byron.id, freshPostId), false);
    assert.equal(await db.listRecentWorkoutsForMember({ userId: byron.id, groupId: alpha.id }), null);
    assert.equal(await db.getCommunityWorkoutDetailForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }), null);
    assert.equal(await db.listCommunityPostCommentsForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
    }), null);
    assert.equal(await db.setCommunityPostReactionForMember({
      userId: byron.id,
      groupId: alpha.id,
      workoutSessionId: shared.id,
      reactionType: "clap",
    }), null);
    assert.equal(await db.isWorkoutSessionVisibleTo(ada.id, shared.id), true);
    await client.query("update groups set closed_at = null where id = $1", [alpha.id]);
    await loggedWorkout(db, ada, alpha.id, "Counted run", new Date());

    const weekStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const weekEnd = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const adaCounts = await db.listCrewMembers({
      groupId: alpha.id,
      viewerUserId: ada.id,
      weekStart,
      weekEnd,
    });
    const byronCounts = await db.listCrewMembers({
      groupId: alpha.id,
      viewerUserId: byron.id,
      weekStart,
      weekEnd,
    });
    const adaWorkouts = adaCounts.find((row) => row.userId === ada.id)?.workoutsThisWeek ?? 0;
    const byronViewOfAda = byronCounts.find((row) => row.userId === ada.id)?.workoutsThisWeek ?? 0;
    assert.ok(adaWorkouts >= 1);
    assert.ok(byronViewOfAda <= adaWorkouts);

    await expectDenied(
      client, "authenticated", byron.id,
      "select private.community_post_visible_to($1, $2)",
      [ada.id, alphaPostId],
      /permission denied/i,
    );
    await expectDenied(
      client, "anon", null,
      "select private.community_post_visible_to($1, $2)",
      [byron.id, alphaPostId],
      /permission denied/i,
    );
    assert.equal(
      await scalar(client, "repin_api", null, "select private.community_post_visible_to($1, $2)", [
        byron.id, betaPostId,
      ]),
      true,
    );
    assert.equal(
      await scalar(client, "authenticated", null, "select private.can_access_community_post($1)", [alphaPostId]),
      false,
    );

    const helpers = await client.query(`
      select p.proname, p.prosecdef, p.provolatile, p.proconfig,
        owner.rolsuper or owner.rolbypassrls as owner_bypasses,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
        has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      join pg_roles owner on owner.oid = p.proowner
      where n.nspname = 'private' and p.proname in (
        'community_post_visible_to','community_comment_visible_to','community_reaction_visible_to',
        'can_access_community_post','can_read_workout_session','can_read_workout_definition',
        'can_read_community_comment','can_read_community_reaction'
      )
    `);
    assert.equal(helpers.rows.length, 8);
    const viewerOracles = new Set([
      "community_post_visible_to",
      "community_comment_visible_to",
      "community_reaction_visible_to",
    ]);
    for (const helper of helpers.rows) {
      assert.equal(helper.prosecdef, true, helper.proname);
      assert.equal(helper.provolatile, "s", helper.proname);
      assert.equal(helper.owner_bypasses, true, helper.proname);
      assert.ok(
        (helper.proconfig ?? []).some((entry) => entry === "search_path=" || entry === "search_path=\"\""),
        helper.proname,
      );
      assert.equal(helper.authenticated_execute, !viewerOracles.has(helper.proname), helper.proname);
      assert.equal(helper.anon_execute, false, helper.proname);
    }

    const protection = await client.query(`
      select c.relname from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and c.relname = any($1::text[])
        and (not c.relrowsecurity or not c.relforcerowsecurity)
    `, [appTables]);
    assert.deepEqual(protection.rows, []);

    await expectDenied(
      client, "authenticated", byron.id,
      "insert into community_post_comments (community_post_id, user_id, text) values ($1, $2, 'no')",
      [freshPostId, byron.id],
      /row-level security/i,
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

async function assertCanonicalPredicateWired() {
  const files = {
    "src/visibility.ts": /community_post_visible_to/,
    "src/index.ts": /from "\.\/visibility"/,
    "src/crew.ts": /from "\.\/visibility"/,
    "src/push.ts": /from "\.\/visibility"/,
    "src/moderation.ts": /from "\.\/visibility"/,
    "src/goals.ts": /from "\.\/visibility"/,
  };
  for (const [rel, pattern] of Object.entries(files)) {
    const text = await readFile(path.join(dbPackageRoot, rel), "utf8");
    assert.match(text, pattern, rel);
  }
  const index = await readFile(path.join(dbPackageRoot, "src/index.ts"), "utf8");
  assert.match(index, /communityPostVisibleToSql/);
  assert.doesNotMatch(index, /input\.userId \? notReportedContent/);
}

async function assertViewerParity(db, client, input) {
  for (const postId of input.socialPostIds) {
    assert.equal(
      await scalar(client, "postgres", null, "select private.community_post_visible_to($1, $2)", [
        input.viewerId, postId,
      ]),
      true,
      `canonical visible ${postId}`,
    );
  }
  for (const postId of input.hiddenPostIds) {
    assert.equal(
      await scalar(client, "postgres", null, "select private.community_post_visible_to($1, $2)", [
        input.viewerId, postId,
      ]),
      false,
      `canonical hidden ${postId}`,
    );
  }

  const rlsPosts = new Set(await idsAs(client, "authenticated", input.viewerId, "select id from community_posts"));
  for (const postId of input.socialPostIds) assert.ok(rlsPosts.has(postId), `rls social post ${postId}`);
  for (const postId of input.ownerPostIds) assert.ok(rlsPosts.has(postId), `rls owner post ${postId}`);
  for (const postId of input.hiddenPostIds) {
    if (!input.ownerPostIds.includes(postId)) {
      assert.equal(rlsPosts.has(postId), false, `rls hidden post ${postId}`);
    }
  }

  const rlsSessions = new Set(
    await idsAs(client, "authenticated", input.viewerId, "select id from workout_sessions"),
  );
  for (const sessionId of input.visibleSessionIds) {
    assert.ok(rlsSessions.has(sessionId), `rls session ${sessionId}`);
    assert.equal(await db.isWorkoutSessionVisibleTo(input.viewerId, sessionId), true);
  }
  for (const sessionId of input.hiddenSessionIds) {
    assert.equal(rlsSessions.has(sessionId), false, `rls hidden session ${sessionId}`);
    assert.equal(await db.isWorkoutSessionVisibleTo(input.viewerId, sessionId), false);
  }

  const feed = await db.listRecentWorkoutsForMember({
    userId: input.viewerId,
    groupId: input.groupId,
    includeCommentCounts: true,
    includeReactionCounts: true,
  });
  const home = await db.listRecentWorkoutsForAuthorizedGroup({
    groupId: input.groupId,
    viewerUserId: input.viewerId,
    includeCommentCounts: true,
    includeReactionCounts: true,
  });
  if (input.member === false) {
    assert.equal(feed, null);
    assert.deepEqual((home ?? []).map((row) => row.communityPostId).sort(), []);
    return;
  }
  const feedIds = new Set((feed ?? []).map((row) => row.communityPostId));
  const homeIds = new Set((home ?? []).map((row) => row.communityPostId));
  for (const postId of input.socialPostIds) {
    if (await scalar(
      client, "postgres", null,
      "select group_id = $2 from community_posts where id = $1",
      [postId, input.groupId],
    )) {
      assert.ok(feedIds.has(postId), `feed ${postId}`);
      assert.ok(homeIds.has(postId), `home ${postId}`);
      const sessionId = await scalar(
        client, "postgres", null,
        "select workout_session_id from community_posts where id = $1",
        [postId],
      );
      const detail = await db.getCommunityWorkoutDetailForMember({
        userId: input.viewerId,
        groupId: input.groupId,
        workoutSessionId: sessionId,
      });
      assert.ok(detail, `detail ${postId}`);
    }
  }
  for (const postId of input.hiddenPostIds) {
    assert.equal(feedIds.has(postId), false, `feed hidden ${postId}`);
    assert.equal(homeIds.has(postId), false, `home hidden ${postId}`);
  }
}

async function loggedWorkout(db, user, groupId, title, occurredAt = new Date("2026-10-01T12:00:00.000Z")) {
  return db.createWorkoutForMember({
    userId: user.id,
    displayName: user.displayName,
    groupId,
    workoutType: "run",
    title,
    name: title,
    durationMinutes: 20,
    effort: 3,
    caption: title,
    photoPath: null,
    occurredAt,
    metrics: [{ metricType: "distance", numericValue: 3, unit: "km" }],
    segments: [{ position: 0, segmentType: "work", durationSeconds: 60 }],
    movements: [{
      movementName: "Squat",
      notes: null,
      sets: [{ reps: 5, load: 40, loadUnit: "kg" }],
    }],
  });
}

async function countRows(client, table, where, params) {
  return scalar(
    client,
    "postgres",
    null,
    `select count(*)::int from ${table} where ${where}`,
    params,
  );
}

async function recreateDatabase() {
  assertLocalDatabaseUrl(sourceUrl);
  const admin = new Client({ connectionString: withDatabase(sourceUrl, "postgres") });
  await admin.connect();
  try {
    await admin.query("drop database if exists repin_security_test with (force)");
    await admin.query("create database repin_security_test");
  } finally {
    await admin.end();
  }
  return withDatabase(sourceUrl, "repin_security_test");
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
    -- Hosted Supabase already enables RLS on storage.objects. This migration
    -- does not, so the harness has to match that default.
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
  assert.deepEqual(files, [
    "20260822000000_workout_photos.sql",
    "20261030140000_enable_row_level_security.sql",
    "20261102160000_moderation.sql",
    "20261106000000_crew_page.sql",
    "20261106120000_push_notifications.sql",
    "20261107000000_crew_photos_foldername.sql",
    "20261109000000_personal_records.sql",
    "20261110000000_goals.sql",
    "20261111000000_workout_read_visibility.sql",
    "20261112000000_general_posts.sql",
    "20261114180000_account_deletion.sql",
    "20261204020230_competitions.sql",
    "20261207000000_competition_checkins.sql",
  ]);
  for (const file of files) {
    const sql = await readFile(path.join(directory, file), "utf8");
    await client.query(sql);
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
    grant execute on function private.community_comment_visible_to(uuid, uuid) to repin_api;
    grant execute on function private.community_reaction_visible_to(uuid, uuid) to repin_api;
    grant execute on function private.general_publication_visible_to(uuid, uuid) to repin_api;
    grant execute on function private.can_access_general_publication(uuid) to repin_api;
    grant execute on function private.cleanup_expired_report_evidence() to repin_api;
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
  return asRole(client, role, userId, () => client.query(text, params));
}

async function scalar(client, role, userId, text, params = []) {
  const result = await queryAs(client, role, userId, text, params);
  const [row] = result.rows;
  if (!row) return undefined;
  return row[Object.keys(row)[0]];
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

async function asRole(client, role, userId, fn) {
  if (role === "postgres") return fn();

  await client.query("begin");
  try {
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(userId ? { sub: userId, role } : { role }),
    ]);
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [
      userId ?? "",
    ]);
    await client.query(`set local role ${role}`);
    const value = await fn();
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

const storagePolicyNames = [
  "Workout photo owners can read",
  "Workout photo owners can upload",
  "Workout photo owners can update",
  "Workout photo owners can delete",
];

const crewPhotoPolicyNames = [
  "Crew photo owners can read",
  "Crew photo owners can upload",
  "Crew photo owners can update",
  "Crew photo owners can delete",
];

const crewPhotoPolicyPredicate = `
  bucket_id = 'crew-photos'
  and (storage.foldername(name))[1] in (
    select groups.id::text
    from public.groups
    where groups.owner_id = auth.uid()
  )
`;

const crewPhotosFoldernameMigration = path.join(
  repoRoot,
  "supabase/migrations/20261107000000_crew_photos_foldername.sql",
);

async function assertStorageBlockToleratesNonOwner(client) {
  await createRole(client, "storage_table_owner");
  await createRole(client, "hosted_sql_editor");
  await client.query(`
    alter role hosted_sql_editor nosuperuser nobypassrls noinherit nologin;
    drop policy if exists "Workout photo owners can read" on storage.objects;
    drop policy if exists "Workout photo owners can upload" on storage.objects;
    drop policy if exists "Workout photo owners can update" on storage.objects;
    drop policy if exists "Workout photo owners can delete" on storage.objects;
    drop policy if exists "Crew photo owners can read" on storage.objects;
    drop policy if exists "Crew photo owners can upload" on storage.objects;
    drop policy if exists "Crew photo owners can update" on storage.objects;
    drop policy if exists "Crew photo owners can delete" on storage.objects;
    update storage.buckets set public = true where id = 'workout-photos';
    alter table storage.objects owner to storage_table_owner;
    alter table storage.buckets owner to storage_table_owner;
    grant usage on schema storage to hosted_sql_editor;
    grant select, insert, update, delete on storage.objects to hosted_sql_editor;
  `);

  const owner = await client.query(`
    select pg_get_userbyid(c.relowner) as owner
    from pg_class as c
    join pg_namespace as n on n.oid = c.relnamespace
    where n.nspname = 'storage' and c.relname = 'objects'
  `);
  assert.equal(owner.rows[0].owner, "storage_table_owner");

  const block = await storageMigrationBlock();
  await client.query("set role hosted_sql_editor");
  let notices;
  try {
    notices = await queryNotices(client, block);
  } finally {
    await client.query("reset role");
  }

  for (const name of storagePolicyNames) {
    assert.ok(
      notices.some((message) =>
        message.includes(`Could not create policy "${name}"`)
        && message.includes("Storage > Policies")
        && message.includes("20260822000000_workout_photos.sql"),
      ),
      notices.join("\n"),
    );
  }
  assert.ok(
    notices.some((message) =>
      message.includes("Could not update storage.buckets")
      && message.includes("20260822000000_workout_photos.sql"),
    ),
    notices.join("\n"),
  );

  const policies = await client.query(`
    select policyname
    from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
    order by policyname
  `);
  assert.deepEqual(policies.rows, []);
  const rewriteSql = await readFile(crewPhotosFoldernameMigration, "utf8");
  await assert.rejects(
    () => client.query(rewriteSql),
    /Expected four crew-photos policies on storage.objects/,
  );
  assert.equal(
    await scalar(
      client,
      "postgres",
      null,
      "select public from storage.buckets where id = 'workout-photos'",
      [],
    ),
    true,
  );

  await client.query(`
    alter table storage.objects owner to current_user;
    alter table storage.buckets owner to current_user;
  `);
  const ownerNotices = await queryNotices(client, block);
  assert.deepEqual(ownerNotices, []);
  await restoreCrewPhotoPolicies(client);
  const restored = await client.query(`
    select policyname
    from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
    order by policyname
  `);
  assert.deepEqual(
    restored.rows.map((row) => row.policyname),
    [...storagePolicyNames, ...crewPhotoPolicyNames].sort(),
  );
  assert.equal(
    await scalar(
      client,
      "postgres",
      null,
      "select public from storage.buckets where id = 'workout-photos'",
      [],
    ),
    false,
  );
}

async function storageMigrationBlock() {
  const sql = await readFile(
    path.join(repoRoot, "supabase/migrations/20261030140000_enable_row_level_security.sql"),
    "utf8",
  );
  const start = sql.lastIndexOf("do $$");
  assert.ok(start > 0);
  const block = sql.slice(start).trim();
  assert.match(block, /^do \$\$/);
  assert.match(block, /insufficient_privilege/);
  assert.doesNotMatch(block, /storage\.objects enable row level security/);
  return block;
}

async function queryNotices(client, sql) {
  const notices = [];
  const onNotice = (notice) => notices.push(notice.message);
  client.on("notice", onNotice);
  try {
    await client.query(sql);
  } finally {
    client.off("notice", onNotice);
  }
  return notices;
}

function normalizeRoles(roles) {
  const values = Array.isArray(roles)
    ? roles
    : String(roles).replace(/[{}]/g, "").split(",").filter(Boolean);
  return [...values].sort();
}

async function restoreCrewPhotoPolicies(client) {
  await client.query(`
    create policy "Crew photo owners can read"
      on storage.objects for select to authenticated
      using (${crewPhotoPolicyPredicate});
    create policy "Crew photo owners can upload"
      on storage.objects for insert to authenticated
      with check (${crewPhotoPolicyPredicate});
    create policy "Crew photo owners can update"
      on storage.objects for update to authenticated
      using (${crewPhotoPolicyPredicate})
      with check (${crewPhotoPolicyPredicate});
    create policy "Crew photo owners can delete"
      on storage.objects for delete to authenticated
      using (${crewPhotoPolicyPredicate});
  `);
}

async function assertCrewPhotoMigrationSql() {
  const sql = await readFile(crewPhotosFoldernameMigration, "utf8");
  const statements = sql.replace(/--[^\n]*/g, "");
  assert.doesNotMatch(statements, /security definer/i);
  assert.doesNotMatch(statements, /bypassrls/i);
  assert.doesNotMatch(statements, /raise notice/i);
  assert.doesNotMatch(statements, /disable row level security/i);
  assert.doesNotMatch(statements, /grant /i);
  assert.doesNotMatch(statements, /storage\.buckets/);
  assert.match(statements, /alter policy "Crew photo owners can read"/);
  assert.match(statements, /alter policy "Crew photo owners can upload"/);
  assert.match(statements, /alter policy "Crew photo owners can update"/);
  assert.match(statements, /alter policy "Crew photo owners can delete"/);
  assert.match(statements, /foldername\(name\)\)\[1\] in \(/);
  assert.doesNotMatch(statements, /foldername\(groups\.name\)/);
}

async function assertCrewPhotoPolicies(client) {
  const catalog = await client.query(`
    select policyname, cmd, roles, qual, with_check
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname like 'Crew photo%'
    order by policyname
  `);
  assert.deepEqual(
    catalog.rows.map((row) => row.policyname),
    [...crewPhotoPolicyNames].sort(),
  );

  const byName = new Map(catalog.rows.map((row) => [row.policyname, row]));
  const read = byName.get("Crew photo owners can read");
  const upload = byName.get("Crew photo owners can upload");
  const update = byName.get("Crew photo owners can update");
  const remove = byName.get("Crew photo owners can delete");
  assert.equal(read.cmd, "SELECT");
  assert.ok(read.qual);
  assert.equal(read.with_check, null);
  assert.equal(upload.cmd, "INSERT");
  assert.equal(upload.qual, null);
  assert.ok(upload.with_check);
  assert.equal(update.cmd, "UPDATE");
  assert.ok(update.qual);
  assert.ok(update.with_check);
  assert.equal(remove.cmd, "DELETE");
  assert.ok(remove.qual);
  assert.equal(remove.with_check, null);

  for (const row of catalog.rows) {
    assert.deepEqual(normalizeRoles(row.roles), ["authenticated"]);
    for (const expr of [row.qual, row.with_check]) {
      if (!expr) continue;
      assert.doesNotMatch(expr, /foldername\(groups\.name\)/);
      assert.match(expr, /foldername\(name\)/);
      assert.match(expr, /IN \( SELECT/);
      assert.doesNotMatch(expr, /\bEXISTS\b/);
    }
  }

  assert.equal(
    await scalar(
      client,
      "postgres",
      null,
      "select public from storage.buckets where id = 'crew-photos'",
      [],
    ),
    false,
  );
  const rls = await client.query(`
    select c.relrowsecurity
    from pg_class as c
    join pg_namespace as n on n.oid = c.relnamespace
    where n.nspname = 'storage' and c.relname = 'objects'
  `);
  assert.equal(rls.rows[0].relrowsecurity, true);
}

async function assertCrewPhotoAccess(client, actors) {
  const objectPath = `${actors.groupId}/${actors.suffix}-ok.jpg`;
  const insertReturning =
    "insert into storage.objects (bucket_id, name) values ('crew-photos', $1) returning name";

  const inserted = await queryAs(
    client,
    "authenticated",
    actors.ownerId,
    insertReturning,
    [objectPath],
  );
  assert.equal(inserted.rowCount, 1);
  assert.equal(inserted.rows[0].name, objectPath);

  await expectDenied(
    client,
    "authenticated",
    actors.memberId,
    insertReturning,
    [`${actors.groupId}/${actors.suffix}-member.jpg`],
    /row-level security/i,
  );
  await expectDenied(
    client,
    "authenticated",
    actors.outsiderId,
    insertReturning,
    [`${actors.groupId}/${actors.suffix}-outsider.jpg`],
    /row-level security/i,
  );
  await expectDenied(
    client,
    "authenticated",
    actors.formerId,
    insertReturning,
    [`${actors.groupId}/${actors.suffix}-former.jpg`],
    /row-level security/i,
  );
  await expectDenied(
    client,
    "authenticated",
    null,
    insertReturning,
    [`${actors.groupId}/${actors.suffix}-nojwt.jpg`],
    /row-level security/i,
  );
  await expectDenied(
    client,
    "authenticated",
    actors.ownerId,
    insertReturning,
    [`${actors.memberId}/${actors.suffix}-wrong.jpg`],
    /row-level security/i,
  );

  const selectSql =
    "select name from storage.objects where bucket_id = 'crew-photos' and name = $1";
  assert.deepEqual(
    await columnAs(client, "authenticated", actors.ownerId, selectSql, [objectPath], "name"),
    [objectPath],
  );
  assert.deepEqual(
    await columnAs(client, "authenticated", actors.memberId, selectSql, [objectPath], "name"),
    [],
  );
  assert.deepEqual(
    await columnAs(client, "authenticated", actors.outsiderId, selectSql, [objectPath], "name"),
    [],
  );
  assert.deepEqual(
    await columnAs(client, "authenticated", actors.formerId, selectSql, [objectPath], "name"),
    [],
  );
  assert.deepEqual(
    await columnAs(client, "authenticated", null, selectSql, [objectPath], "name"),
    [],
  );

  await expectDenied(
    client,
    "authenticated",
    actors.ownerId,
    "update storage.objects set name = $2 where bucket_id = 'crew-photos' and name = $1",
    [objectPath, `${actors.memberId}/${actors.suffix}-moved.jpg`],
    /row-level security/i,
  );

  const ownerUpdate = await queryAs(
    client,
    "authenticated",
    actors.ownerId,
    "update storage.objects set owner = $2 where bucket_id = 'crew-photos' and name = $1",
    [objectPath, actors.ownerId],
  );
  assert.equal(ownerUpdate.rowCount, 1);
  const memberUpdate = await queryAs(
    client,
    "authenticated",
    actors.memberId,
    "update storage.objects set owner = $2 where bucket_id = 'crew-photos' and name = $1",
    [objectPath, actors.memberId],
  );
  assert.equal(memberUpdate.rowCount, 0);

  const memberDelete = await queryAs(
    client,
    "authenticated",
    actors.memberId,
    "delete from storage.objects where bucket_id = 'crew-photos' and name = $1",
    [objectPath],
  );
  assert.equal(memberDelete.rowCount, 0);
  const ownerDelete = await queryAs(
    client,
    "authenticated",
    actors.ownerId,
    "delete from storage.objects where bucket_id = 'crew-photos' and name = $1",
    [objectPath],
  );
  assert.equal(ownerDelete.rowCount, 1);
}
