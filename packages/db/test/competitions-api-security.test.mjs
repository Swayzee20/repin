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

const NOW = new Date("2026-12-10T18:00:00.000Z");
const STARTS = "2026-12-20T06:00:00.000Z";
const ENDS = "2026-12-27T05:59:59.000Z";
const TIME_ZONE = "America/Chicago";

test("competition API authorization, privacy, settlement, limits, flag, and fail-soft", async () => {
  const testUrl = await recreateDatabase("repin_competitions_api_security_test");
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
    const sam = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Sam" });
    const outsider = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Outsider" });
    const crew = await db.createGroup({ ownerId: ada.id, name: "Morning Crew" });
    await db.joinGroup({ userId: maya.id, groupId: crew.id, inviteCode: crew.inviteCode });
    await db.joinGroup({ userId: byron.id, groupId: crew.id, inviteCode: crew.inviteCode });
    await db.joinGroup({ userId: sam.id, groupId: crew.id, inviteCode: crew.inviteCode });

    const payload = (overrides = {}) => {
      const startsAt = overrides.startsAt ?? STARTS;
      const startsMs = new Date(startsAt).getTime();
      const endsAt = overrides.endsAt ?? new Date(startsMs + 7 * 24 * 60 * 60 * 1_000 - 1_000).toISOString();
      return {
        title: "Most miles · Dec",
        kind: "timed",
        metric: "distance",
        sportFilter: "run",
        displayUnit: "mi",
        timeZone: TIME_ZONE,
        ...overrides,
        startsAt,
        endsAt,
      };
    };

    const firstCrew = await db.createGroup({ ownerId: ada.id, name: "Empty Crew" });
    const emptyOwnerList = await db.listCompetitionsForMember({
      userId: ada.id, groupId: firstCrew.id, now: NOW,
    });
    assert.equal(emptyOwnerList.viewerRole, "owner");
    assert.equal(emptyOwnerList.live.length, 0);
    assert.equal(emptyOwnerList.requests.length, 0);
    const ownerCreated = await db.createCompetitionForMember({
      userId: ada.id,
      groupId: firstCrew.id,
      data: payload({ title: "Owner first" }),
      now: NOW,
    });
    assert.equal(ownerCreated.approvalStatus, "approved");
    assert.equal(ownerCreated.viewer.role, "owner");
    assert.equal(ownerCreated.viewer.joined, true);
    await db.joinGroup({ userId: maya.id, groupId: firstCrew.id, inviteCode: firstCrew.inviteCode });
    const emptyMemberList = await db.listCompetitionsForMember({
      userId: maya.id, groupId: firstCrew.id, now: NOW,
    });
    assert.equal(emptyMemberList.viewerRole, "member");
    const memberRequest = await db.createCompetitionForMember({
      userId: maya.id,
      groupId: firstCrew.id,
      data: payload({ title: "Member idea", startsAt: "2026-12-24T06:00:00.000Z" }),
      now: NOW,
    });
    assert.equal(memberRequest.approvalStatus, "pending");
    assert.equal(memberRequest.viewer.role, "creator");

    const created = await db.createCompetitionForMember({
      userId: maya.id,
      groupId: crew.id,
      data: payload(),
      now: NOW,
    });
    assert.equal(created.approvalStatus, "pending");
    assert.equal(created.viewer.canApprove, false);
    assert.equal(created.standings, null);
    assert.equal(created.createdByUserId, maya.id);
    assert.equal(created.createdByDisplayName, "Maya");
    assert.equal(created.ownerDisplayName, "Ada");
    assert.equal("creatorDisplayName" in created, false);

    assert.equal(await db.getCompetitionDetailForMember({
      userId: byron.id, groupId: crew.id, competitionId: created.id, now: NOW,
    }), null);
    assert.equal(await db.getCompetitionDetailForMember({
      userId: outsider.id, groupId: crew.id, competitionId: created.id, now: NOW,
    }), null);
    const pat = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Pat" });
    await db.joinGroup({ userId: pat.id, groupId: crew.id, inviteCode: crew.inviteCode });
    await db.leaveCrew({ userId: pat.id, groupId: crew.id });
    assert.equal(await db.getCompetitionDetailForMember({
      userId: pat.id, groupId: crew.id, competitionId: created.id, now: NOW,
    }), null);
    assert.equal(await db.approveCompetitionForOwner({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: NOW,
    }), null);

    const ownerView = await db.getCompetitionDetailForMember({
      userId: ada.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    assert.equal(ownerView.viewer.canApprove, true);
    assert.equal(ownerView.viewer.role, "owner");
    assert.equal(ownerView.createdByDisplayName, "Maya");
    assert.equal(ownerView.ownerDisplayName, "Ada");

    const listedForOwner = await db.listCompetitionsForMember({
      userId: ada.id, groupId: crew.id, now: NOW,
    });
    assert.equal(listedForOwner.requests.length, 1);
    assert.equal(listedForOwner.live.length, 0);
    assert.equal(listedForOwner.ownerDisplayName, "Ada");
    assert.equal(listedForOwner.viewerRole, "owner");
    assert.equal(listedForOwner.requests[0].createdByDisplayName, "Maya");
    assert.equal(listedForOwner.requests[0].ownerDisplayName, "Ada");
    const listedForMember = await db.listCompetitionsForMember({
      userId: byron.id, groupId: crew.id, now: NOW,
    });
    assert.equal(listedForMember.requests.length, 0);
    assert.equal(listedForMember.myRequests.length, 0);
    assert.equal(listedForMember.ownerDisplayName, "Ada");
    assert.equal(listedForMember.viewerRole, "member");
    const listedForMaya = await db.listCompetitionsForMember({
      userId: maya.id, groupId: crew.id, now: NOW,
    });
    assert.equal(listedForMaya.myRequests.length, 1);
    assert.equal(listedForMaya.myRequests[0].createdByDisplayName, "Maya");
    assert.equal(listedForMaya.ownerDisplayName, "Ada");

    await assert.rejects(
      () => db.createCompetitionForMember({
        userId: maya.id, groupId: crew.id, data: payload({ title: "Second" }), now: NOW,
      }),
      (error) => error.code === "request_pending_exists" && error.statusCode === 409,
    );

    await assert.rejects(
      () => db.createCompetitionForMember({
        userId: ada.id,
        groupId: crew.id,
        data: payload({ kind: "race", metric: "distance", targetValue: 5000, endsAt: null }),
        now: NOW,
      }),
      (error) => error.code === "kind_not_enabled",
    );
    await assert.rejects(
      () => db.createCompetitionForMember({
        userId: ada.id,
        groupId: crew.id,
        data: payload({ startsAt: "2026-12-01T06:00:00.000Z" }),
        now: NOW,
      }),
      (error) => error.code === "start_in_past",
    );

    const todayStart = "2026-12-10T06:00:00.000Z";
    const ownerToday = await db.createCompetitionForMember({
      userId: ada.id,
      groupId: firstCrew.id,
      data: payload({ title: "Owner today", startsAt: todayStart }),
      now: NOW,
    });
    assert.equal(ownerToday.approvalStatus, "approved");
    assert.equal(ownerToday.state, "active");
    const homeToday = await db.getHomeCompetitionFields({
      groupId: firstCrew.id,
      viewerUserId: ada.id,
      isOwner: true,
      now: NOW,
    });
    assert.equal(
      homeToday.competitions?.some((row) => row.id === ownerToday.id && row.state === "active"),
      true,
    );

    const proposeToday = await db.createCompetitionForMember({
      userId: sam.id,
      groupId: crew.id,
      data: payload({ title: "Propose today", startsAt: todayStart }),
      now: NOW,
    });
    assert.equal(proposeToday.approvalStatus, "pending");
    const listedSameDay = await db.listCompetitionsForMember({
      userId: ada.id, groupId: crew.id, now: NOW,
    });
    assert.equal(listedSameDay.requests.some((row) => row.id === proposeToday.id), true);
    const approvedSameDay = await db.approveCompetitionForOwner({
      userId: ada.id, groupId: crew.id, competitionId: proposeToday.id, now: NOW,
    });
    assert.equal(approvedSameDay.approvalStatus, "approved");
    assert.equal(approvedSameDay.state, "active");

    const approved = await db.approveCompetitionForOwner({
      userId: ada.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    assert.equal(approved.approvalStatus, "approved");
    assert.equal(approved.viewer.joined, false);
    assert.equal(approved.standings, null);
    const mayaJoined = await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    assert.equal(mayaJoined.viewer.joined, true);
    assert.equal(mayaJoined.standings.length, 1);

    const raced = await Promise.all([
      db.approveCompetitionForOwner({
        userId: ada.id, groupId: crew.id, competitionId: created.id, now: NOW,
      }),
      db.approveCompetitionForOwner({
        userId: ada.id, groupId: crew.id, competitionId: created.id, now: NOW,
      }),
    ]);
    assert.equal(raced.filter((item) => item && item.approvalStatus === "approved").length, 2);

    const afterStart = new Date("2026-12-21T06:00:00.000Z");
    const lateRequest = await db.createCompetitionForMember({
      userId: byron.id,
      groupId: crew.id,
      data: payload({ title: "Late start", startsAt: "2026-12-20T06:00:00.000Z" }),
      now: NOW,
    });
    await assert.rejects(
      () => db.approveCompetitionForOwner({
        userId: ada.id, groupId: crew.id, competitionId: lateRequest.id, now: afterStart,
      }),
      (error) => error.code === "start_in_past",
    );
    const expired = await db.getCompetitionDetailForMember({
      userId: byron.id, groupId: crew.id, competitionId: lateRequest.id, now: afterStart,
    });
    assert.equal(expired.approvalStatus, "expired");
    assert.equal(await db.getCompetitionDetailForMember({
      userId: ada.id, groupId: crew.id, competitionId: lateRequest.id, now: afterStart,
    }), null);

    const hiddenExpired = await db.getCompetitionDetailForMember({
      userId: byron.id,
      groupId: crew.id,
      competitionId: lateRequest.id,
      now: new Date("2026-12-27T06:00:00.000Z"),
    });
    assert.equal(hiddenExpired, null);

    await db.joinCompetitionForMember({
      userId: byron.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    await db.joinCompetitionForMember({
      userId: sam.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    const closedJoin = await assert.rejects(
      () => db.joinCompetitionForMember({
        userId: ada.id,
        groupId: crew.id,
        competitionId: created.id,
        now: new Date("2026-12-21T06:00:01.000Z"),
      }),
      (error) => error.code === "join_closed",
    );
    assert.equal(closedJoin, undefined);

    const capCrew = await db.createGroup({ ownerId: ada.id, name: "Cap Crew" });
    await db.joinGroup({ userId: maya.id, groupId: capCrew.id, inviteCode: capCrew.inviteCode });
    for (const title of ["Cap 1", "Cap 2", "Cap 3"]) {
      await db.createCompetitionForMember({
        userId: ada.id,
        groupId: capCrew.id,
        data: payload({ title, startsAt: "2026-12-22T06:00:00.000Z" }),
        now: NOW,
      });
    }
    await assert.rejects(
      () => db.createCompetitionForMember({
        userId: ada.id,
        groupId: capCrew.id,
        data: payload({ title: "Cap 4", startsAt: "2026-12-23T06:00:00.000Z" }),
        now: NOW,
      }),
      (error) => error.code === "competition_cap_reached",
    );
    const stillRequest = await db.createCompetitionForMember({
      userId: maya.id,
      groupId: capCrew.id,
      data: payload({ title: "At cap request", startsAt: "2026-12-24T06:00:00.000Z" }),
      now: NOW,
    });
    assert.equal(stillRequest.approvalStatus, "pending");
    await assert.rejects(
      () => db.approveCompetitionForOwner({
        userId: ada.id, groupId: capCrew.id, competitionId: stillRequest.id, now: NOW,
      }),
      (error) => error.code === "competition_cap_reached",
    );
    const declinedCap = await db.declineCompetitionForOwner({
      userId: ada.id, groupId: capCrew.id, competitionId: stillRequest.id, now: NOW,
    });
    assert.equal(declinedCap.approvalStatus, "declined");
    assert.equal(await db.getCompetitionDetailForMember({
      userId: ada.id, groupId: capCrew.id, competitionId: stillRequest.id, now: NOW,
    }), null);
    assert.equal((await db.getCompetitionDetailForMember({
      userId: maya.id, groupId: capCrew.id, competitionId: stillRequest.id, now: NOW,
    })).approvalStatus, "declined");
    assert.equal(await db.getCompetitionDetailForMember({
      userId: maya.id,
      groupId: capCrew.id,
      competitionId: stillRequest.id,
      now: new Date("2026-12-18T18:00:00.000Z"),
    }), null);

    const lee = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Lee" });
    await db.joinGroup({ userId: lee.id, groupId: crew.id, inviteCode: crew.inviteCode });
    const weekNow = new Date("2026-12-10T20:00:00.000Z");
    const first = await db.createCompetitionForMember({
      userId: lee.id,
      groupId: crew.id,
      data: payload({ title: "Week 1", startsAt: "2026-12-25T06:00:00.000Z" }),
      now: weekNow,
    });
    await db.withdrawCompetitionRequest({
      userId: lee.id, groupId: crew.id, competitionId: first.id, now: weekNow,
    });
    const second = await db.createCompetitionForMember({
      userId: lee.id,
      groupId: crew.id,
      data: payload({ title: "Week 2", startsAt: "2026-12-25T06:00:00.000Z" }),
      now: new Date("2026-12-11T20:00:00.000Z"),
    });
    await db.withdrawCompetitionRequest({
      userId: lee.id, groupId: crew.id, competitionId: second.id, now: new Date("2026-12-11T20:00:00.000Z"),
    });
    const third = await db.createCompetitionForMember({
      userId: lee.id,
      groupId: crew.id,
      data: payload({ title: "Week 3", startsAt: "2026-12-25T06:00:00.000Z" }),
      now: new Date("2026-12-12T20:00:00.000Z"),
    });
    await db.withdrawCompetitionRequest({
      userId: lee.id, groupId: crew.id, competitionId: third.id, now: new Date("2026-12-12T20:00:00.000Z"),
    });
    await assert.rejects(
      () => db.createCompetitionForMember({
        userId: lee.id,
        groupId: crew.id,
        data: payload({ title: "Week 4", startsAt: "2026-12-25T06:00:00.000Z" }),
        now: new Date("2026-12-13T20:00:00.000Z"),
      }),
      (error) => error.code === "request_limit_week" && error.message.includes("on "),
    );

    await db.transferCrewOwnership({
      userId: ada.id, groupId: crew.id, newOwnerId: sam.id,
    });
    const pendingHandover = await db.createCompetitionForMember({
      userId: byron.id,
      groupId: crew.id,
      data: payload({ title: "Handover request", startsAt: "2026-12-26T06:00:00.000Z" }),
      now: NOW,
    });
    assert.equal(await db.getCompetitionDetailForMember({
      userId: ada.id, groupId: crew.id, competitionId: pendingHandover.id, now: NOW,
    }), null);
    const newOwnerQueue = await db.listCompetitionsForMember({
      userId: sam.id, groupId: crew.id, now: NOW,
    });
    assert.equal(newOwnerQueue.requests.some((row) => row.id === pendingHandover.id), true);
    const approvedHandover = await db.approveCompetitionForOwner({
      userId: sam.id, groupId: crew.id, competitionId: pendingHandover.id, now: NOW,
    });
    assert.equal(approvedHandover.approvalStatus, "approved");
    assert.equal(await db.approveCompetitionForOwner({
      userId: ada.id, groupId: crew.id, competitionId: pendingHandover.id, now: NOW,
    }), null);

    const homeOwner = await db.getHomeCompetitionFields({
      groupId: crew.id, viewerUserId: sam.id, isOwner: true, now: NOW,
    });
    const homeMaya = await db.getHomeCompetitionFields({
      groupId: crew.id, viewerUserId: maya.id, isOwner: false, now: NOW,
    });
    const homeAda = await db.getHomeCompetitionFields({
      groupId: crew.id, viewerUserId: ada.id, isOwner: false, now: NOW,
    });
    assert.equal("competitionRequestCount" in homeOwner, false);
    assert.equal("competitionRequestCount" in homeMaya, false);
    assert.equal("competitionRequestCount" in homeAda, false);
    assert.ok(homeMaya.competitions?.some((row) => row.id === created.id));

    const extraPending = await db.createCompetitionForMember({
      userId: maya.id,
      groupId: crew.id,
      data: payload({ title: "Visible request", startsAt: "2026-12-28T06:00:00.000Z" }),
      now: new Date("2026-12-18T18:00:00.000Z"),
    });
    const homeWithQueue = await db.getHomeCompetitionFields({
      groupId: crew.id, viewerUserId: sam.id, isOwner: true, now: NOW,
    });
    assert.equal(homeWithQueue.competitionRequestCount >= 1, true);
    const boardOwner = await db.getBoardCompetitionFields({
      groupId: crew.id, viewerUserId: sam.id, now: NOW,
    });
    const boardMaya = await db.getBoardCompetitionFields({
      groupId: crew.id, viewerUserId: maya.id, now: NOW,
    });
    assert.ok(boardOwner.competitionCount >= 1);
    assert.equal("competitionRequestCount" in boardOwner, true);
    assert.equal("competitionRequestCount" in boardMaya, false);
    await db.withdrawCompetitionRequest({
      userId: maya.id, groupId: crew.id, competitionId: extraPending.id, now: NOW,
    });

    await db.blockUserForMember({ blockerId: byron.id, blockedId: sam.id });
    const live = await db.getCompetitionDetailForMember({
      userId: byron.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    assert.equal(live.standings.some((row) => row.userId === sam.id), false);
    const samView = await db.getCompetitionDetailForMember({
      userId: sam.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    assert.equal(samView.standings.some((row) => row.userId === byron.id), false);

    const sessionCountBefore = await count(client, "select count(*)::int as n from workout_sessions");
    const postCountBefore = await count(client, "select count(*)::int as n from community_posts");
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
      occurredAt: new Date("2026-12-21T14:00:00.000Z"),
      metrics: [{ metricType: "distance", numericValue: 4, unit: "mi" }],
    });
    await client.query(
      "update workout_sessions set created_at = $1, occurred_at = $2 where id = $3",
      ["2026-12-21T15:00:00.000Z", "2026-12-21T14:00:00.000Z", posted.id],
    );
    const removed = await db.removeCompetitionEntryForMember({
      userId: maya.id,
      groupId: crew.id,
      competitionId: created.id,
      targetUserId: byron.id,
      now: NOW,
    });
    assert.equal(removed.removedFooter.some((row) => row.userId === byron.id), true);
    assert.equal(
      await count(client, "select count(*)::int as n from workout_sessions"),
      sessionCountBefore + 1,
    );
    assert.equal(
      await count(client, "select count(*)::int as n from community_posts"),
      postCountBefore + 1,
    );
    await assert.rejects(
      () => db.joinCompetitionForMember({
        userId: byron.id, groupId: crew.id, competitionId: created.id, now: NOW,
      }),
      (error) => error.code === "already_removed",
    );
    const nAndM = await db.getCompetitionDetailForMember({
      userId: sam.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    assert.equal(nAndM.membersIn, 2);
    assert.equal(nAndM.membersTotal >= 4, true);
    const byronRemovedView = await db.getCompetitionDetailForMember({
      userId: byron.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    assert.equal(byronRemovedView.viewer.removed, true);
    assert.equal(byronRemovedView.standings, null);

    assert.equal(await db.cancelCompetitionForMember({
      userId: lee.id, groupId: crew.id, competitionId: created.id, now: NOW,
    }), null);
    assert.equal(await db.cancelCompetitionForMember({
      userId: ada.id, groupId: crew.id, competitionId: created.id, now: NOW,
    }), null);
    const cancelled = await db.cancelCompetitionForMember({
      userId: sam.id, groupId: crew.id, competitionId: created.id, now: NOW,
    });
    assert.equal(cancelled.state, "cancelled");
    assert.equal(typeof cancelled.cancelledAt, "string");
    assert.equal(new Date(cancelled.cancelledAt).getTime(), NOW.getTime());
    assert.deepEqual(cancelled.winners, []);
    const openList = await db.listCompetitionsForMember({
      userId: sam.id, groupId: crew.id, now: NOW, state: "open",
    });
    assert.equal(openList.cancelled.some((row) => row.id === cancelled.id), false);
    assert.equal(openList.live.some((row) => row.id === cancelled.id), false);
    assert.equal(openList.starting.some((row) => row.id === cancelled.id), false);
    const endedList = await db.listCompetitionsForMember({
      userId: sam.id, groupId: crew.id, now: NOW, state: "ended",
    });
    assert.equal(endedList.cancelled.filter((row) => row.id === cancelled.id).length, 1);
    assert.equal(
      endedList.cancelled.find((row) => row.id === cancelled.id)?.cancelledAt,
      cancelled.cancelledAt,
    );
    assert.equal(endedList.live.some((row) => row.id === cancelled.id), false);
    assert.equal(endedList.starting.some((row) => row.id === cancelled.id), false);
    assert.equal(
      [...openList.cancelled, ...endedList.cancelled].filter((row) => row.id === cancelled.id).length,
      1,
    );
    assert.equal(cancelled.viewer.canCancel, false);
    await assert.rejects(
      () => db.cancelCompetitionForMember({
        userId: sam.id, groupId: crew.id, competitionId: created.id, now: NOW,
      }),
      (error) => error.code === "already_settled",
    );

    const zeroComp = await db.createCompetitionForMember({
      userId: sam.id,
      groupId: crew.id,
      data: payload({
        title: "Zero workouts",
        metric: "workout_count",
        sportFilter: null,
        displayUnit: null,
        startsAt: "2026-11-01T05:00:00.000Z",
        endsAt: "2026-11-08T04:59:59.000Z",
      }),
      now: new Date("2026-10-20T18:00:00.000Z"),
    });
    await db.joinCompetitionForMember({
      userId: byron.id,
      groupId: crew.id,
      competitionId: zeroComp.id,
      now: new Date("2026-10-21T18:00:00.000Z"),
    });
    const settleNow = new Date("2026-11-10T06:00:00.000Z");
    const racedSettle = await Promise.all([
      db.getCompetitionDetailForMember({
        userId: sam.id, groupId: crew.id, competitionId: zeroComp.id, now: settleNow,
      }),
      db.getCompetitionDetailForMember({
        userId: sam.id, groupId: crew.id, competitionId: zeroComp.id, now: settleNow,
      }),
    ]);
    assert.equal(racedSettle.every((row) => row.state === "ended"), true);
    const settledZero = racedSettle[0];
    assert.equal(settledZero.state, "ended");
    assert.deepEqual(settledZero.winners, []);
    assert.equal(settledZero.standings.every((row) => row.rank === null), true);
    const settledAgain = await db.getCompetitionDetailForMember({
      userId: sam.id,
      groupId: crew.id,
      competitionId: zeroComp.id,
      now: new Date("2026-11-11T06:00:00.000Z"),
    });
    assert.equal(settledAgain.settledAt ?? settledAgain.state, settledZero.state);
    assert.equal(settledAgain.state, "ended");

    const tieComp = await db.createCompetitionForMember({
      userId: sam.id,
      groupId: crew.id,
      data: payload({
        title: "Tie three",
        metric: "workout_count",
        sportFilter: null,
        displayUnit: null,
        startsAt: "2026-09-01T05:00:00.000Z",
        endsAt: "2026-09-08T04:59:59.000Z",
      }),
      now: new Date("2026-08-20T18:00:00.000Z"),
    });
    await db.joinCompetitionForMember({
      userId: ada.id, groupId: crew.id, competitionId: tieComp.id, now: new Date("2026-08-21T18:00:00.000Z"),
    });
    await db.joinCompetitionForMember({
      userId: byron.id, groupId: crew.id, competitionId: tieComp.id, now: new Date("2026-08-21T18:00:00.000Z"),
    });
    for (const user of [sam, ada, byron]) {
      const workout = await db.createWorkoutForMember({
        userId: user.id,
        displayName: user.displayName,
        groupId: crew.id,
        workoutType: "run",
        title: "Tie run",
        name: "Tie run",
        durationMinutes: 20,
        effort: 3,
        caption: null,
        photoPath: null,
        occurredAt: new Date("2026-09-03T14:00:00.000Z"),
      });
      await client.query(
        "update workout_sessions set created_at = $1 where id = $2",
        ["2026-09-03T15:00:00.000Z", workout.id],
      );
    }
    const tied = await db.getCompetitionDetailForMember({
      userId: sam.id,
      groupId: crew.id,
      competitionId: tieComp.id,
      now: new Date("2026-09-10T06:00:00.000Z"),
    });
    assert.equal(tied.winners.length, 3);

    const leaveTarget = await db.createCompetitionForMember({
      userId: sam.id,
      groupId: crew.id,
      data: payload({ title: "Leave me", startsAt: "2026-12-29T06:00:00.000Z" }),
      now: NOW,
    });
    await db.joinCompetitionForMember({
      userId: byron.id, groupId: crew.id, competitionId: leaveTarget.id, now: NOW,
    });
    await db.leaveCrew({ userId: byron.id, groupId: crew.id });
    const afterLeave = await client.query(
      "select withdrawn_at is not null as withdrawn from competition_entries where competition_id = $1 and user_id = $2",
      [leaveTarget.id, byron.id],
    );
    assert.equal(afterLeave.rows[0].withdrawn, true);
    assert.equal(await db.getCompetitionDetailForMember({
      userId: byron.id, groupId: crew.id, competitionId: leaveTarget.id, now: NOW,
    }), null);
    const stillOwnerCancel = await db.cancelCompetitionForMember({
      userId: sam.id, groupId: crew.id, competitionId: leaveTarget.id, now: NOW,
    });
    assert.equal(stillOwnerCancel.state, "cancelled");

    const deleteUser = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Gone" });
    await db.joinGroup({ userId: deleteUser.id, groupId: crew.id, inviteCode: crew.inviteCode });
    const doomed = await db.createCompetitionForMember({
      userId: deleteUser.id,
      groupId: crew.id,
      data: payload({ title: "Doomed request", startsAt: "2026-12-30T06:00:00.000Z" }),
      now: NOW,
    });
    await db.deleteUserAccount(deleteUser.id);
    const leftover = await client.query("select id from competitions where id = $1", [doomed.id]);
    assert.deepEqual(leftover.rows, []);

    const closeCrew = await db.createGroup({ ownerId: maya.id, name: "Closing Crew" });
    const ghost = await db.getOrCreateUser({ id: crypto.randomUUID(), displayName: "Ghost" });
    await db.joinGroup({ userId: ghost.id, groupId: closeCrew.id, inviteCode: closeCrew.inviteCode });
    const closingRequest = await db.createCompetitionForMember({
      userId: ghost.id,
      groupId: closeCrew.id,
      data: payload({ title: "Closing" }),
      now: NOW,
    });
    await client.query(
      "update group_members set left_at = now() where group_id = $1 and user_id = $2",
      [closeCrew.id, ghost.id],
    );
    await db.leaveCrew({ userId: maya.id, groupId: closeCrew.id });
    const closed = await client.query(
      "select approval_status from competitions where id = $1",
      [closingRequest.id],
    );
    assert.equal(closed.rows[0].approval_status, "withdrawn");

    const plan = await db.explainCompetitionStandingsPlan({
      groupId: crew.id,
      userIds: [ada.id, sam.id],
      startsAt: new Date(STARTS),
      endsAt: new Date(ENDS),
    });
    assert.match(plan, /Index|Seq Scan|Bitmap/i);

    process.env.COMPETITIONS_ENABLED = "false";
    db.resetCompetitionsAvailabilityCacheForTests();
    assert.equal(await db.listCompetitionsForMember({
      userId: sam.id, groupId: crew.id, now: NOW,
    }), null);
    const omitted = await db.getHomeCompetitionFields({
      groupId: crew.id, viewerUserId: sam.id, isOwner: true, now: NOW,
    });
    assert.deepEqual(omitted, {});
    const boardOff = await db.getBoardCompetitionFields({
      groupId: crew.id, viewerUserId: sam.id, now: NOW,
    });
    assert.deepEqual(boardOff, {});

    process.env.COMPETITIONS_ENABLED = "true";
    db.resetCompetitionsAvailabilityCacheForTests();
    await client.query("drop table if exists competition_entries cascade");
    await client.query("drop table if exists competitions cascade");
    db.resetCompetitionsAvailabilityCacheForTests();
    const missing = await db.getHomeCompetitionFields({
      groupId: crew.id, viewerUserId: sam.id, isOwner: true, now: NOW,
    });
    assert.deepEqual(missing, {});
    const boardMissing = await db.getCrewBoardSummary({
      groupId: crew.id,
      viewerUserId: sam.id,
      weekStart: new Date("2026-12-07T06:00:00.000Z"),
      weekEnd: new Date("2026-12-14T06:00:00.000Z"),
      rangeEnd: NOW,
      todayStart: new Date("2026-12-10T06:00:00.000Z"),
      timeZone: TIME_ZONE,
    });
    assert.ok(boardMissing);
    assert.equal("competitionCount" in boardMissing, false);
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

async function count(client, text, params = []) {
  const result = await client.query(text, params);
  return result.rows[0].n;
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
