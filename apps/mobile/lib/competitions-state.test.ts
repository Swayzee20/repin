import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import { competitionCountdown, editCompetitionSchema } from "@repin/validation";

import {
  allZeroDetailFixture,
  coWinnerDetailFixture,
  competitionDetailFixture,
  competitionSummaryFixture,
  competitionsEmptyListFixture,
  competitionsListFixture,
  competitionsMemberListFixture,
  pendingOwnerDetailFixture,
} from "./competitions-fixtures";
import {
  approveDisabledAtCap,
  canShowApprove,
  canShowCancel,
  canShowJoin,
  canShowRemove,
  competitionDetailKind,
  headerStatusLine,
  listRowSubtitle,
  listViewerRole,
  mergeListResponses,
  ownerFirstNameFromList,
  showAllZeroNotice,
  showCompetitionStandings,
  showStandingsRanks,
  showWinnerCard,
  standingRankLabel,
  uniqueCompetitionSummaries,
  visibleListSections,
  winnerTitle,
} from "./competitions-detail-state";
import {
  applyCompetitionFormChange,
  competitionFormNotice,
  competitionFormSubmitDisabled,
  emptyCompetitionForm,
} from "./competitions-form-state";

const now = new Date("2026-11-22T15:41:00.000Z");
const zone = "America/Chicago";

test("pending edits stay open and approved edits are title-only", () => {
  const pending = editCompetitionSchema("pending");
  const approved = editCompetitionSchema("approved");
  assert.notEqual(pending, approved);
  assert.equal(
    approved.safeParse({ title: "Most miles · Dec" }).success,
    true,
  );
  assert.equal(
    approved.safeParse({ title: "Most miles · Dec", metric: "minutes" }).success,
    false,
  );
});

test("list subtitles cover live, starting, requests, removed, and cancelled", () => {
  const list = competitionsListFixture();
  const live = list.live[0];
  assert.ok(live);
  assert.match(listRowSubtitle(live, now, "live"), /Ends in \d+ days · you’re 3rd/);
  const starting = list.starting[0];
  assert.ok(starting);
  assert.match(listRowSubtitle(starting, now, "starting"), /Starts Dec 1 · 4 of 6 members in/);
  const request = list.requests[0];
  assert.ok(request);
  assert.equal(request.createdByDisplayName, "Maya L.");
  assert.equal(listRowSubtitle(request, now, "requests"), "From Maya · starts Dec 1");
  assert.equal(
    listRowSubtitle({ ...request, createdByDisplayName: null }, now, "requests"),
    "From Member · starts Dec 1",
  );
  assert.equal(
    listRowSubtitle({ ...request, createdByDisplayName: "   " }, now, "requests"),
    "From Member · starts Dec 1",
  );
  const member = competitionsMemberListFixture();
  assert.equal(listRowSubtitle(member.live[0]!, now, "live"), "Your entry was removed");
  assert.match(listRowSubtitle(member.cancelled[0]!, now, "cancelled"), /Cancelled ·/);
  assert.equal(listRowSubtitle(member.myRequests[0]!, now, "myRequests"), "Waiting for approval · starts Dec 1");
});

test("owner first name comes from the list payload, not a hardcoded person", () => {
  assert.equal(ownerFirstNameFromList(competitionsListFixture()), "Josue");
  assert.equal(ownerFirstNameFromList(competitionsEmptyListFixture()), "the owner");
  assert.equal(ownerFirstNameFromList(null), "the owner");
  assert.equal(
    ownerFirstNameFromList({ ...competitionsEmptyListFixture(), ownerDisplayName: "  Ada Lovelace  " }),
    "Ada",
  );
  assert.equal(
    ownerFirstNameFromList({ ...competitionsEmptyListFixture(), ownerDisplayName: "" }),
    "the owner",
  );
});

test("owner lists Requests then Live; members list Your requests", () => {
  const owner = visibleListSections(competitionsListFixture(), "owner");
  assert.deepEqual(owner.map((section) => section.key), ["requests", "live", "starting", "ended"]);
  const member = visibleListSections(competitionsMemberListFixture(), "member");
  assert.deepEqual(member.map((section) => section.key), ["myRequests", "live", "cancelled"]);
  assert.equal(visibleListSections(competitionsEmptyListFixture(), "owner").length, 0);
});

test("merge and list grouping keep one row when the same cancelled id appears twice", () => {
  const cancelled = competitionSummaryFixture({
    id: "comp-cancelled-week",
    title: "Most workouts · this week",
    state: "cancelled",
    startsAt: "2026-12-05T06:00:00.000Z",
  });
  const open = {
    ...competitionsEmptyListFixture(),
    cancelled: [cancelled],
  };
  const ended = {
    ...competitionsEmptyListFixture(),
    cancelled: [cancelled],
  };
  const merged = mergeListResponses(open, ended);
  assert.equal(merged.cancelled.length, 1);
  assert.equal(merged.cancelled[0]?.id, "comp-cancelled-week");
  assert.deepEqual(uniqueCompetitionSummaries([cancelled, cancelled]).map((row) => row.id), [
    "comp-cancelled-week",
  ]);
  const sections = visibleListSections({
    ...competitionsEmptyListFixture(),
    cancelled: [cancelled, { ...cancelled }],
  }, "owner");
  assert.deepEqual(sections.map((section) => section.key), ["cancelled"]);
  assert.equal(sections[0]?.rows.length, 1);
  assert.equal(sections[0]?.rows[0]?.id, "comp-cancelled-week");
});

test("empty list viewerRole is owner when the API says so, not inferred as member", () => {
  assert.equal(listViewerRole(competitionsEmptyListFixture()), "member");
  assert.equal(
    listViewerRole({ ...competitionsEmptyListFixture(), viewerRole: "owner" }),
    "owner",
  );
  assert.equal(listViewerRole(competitionsListFixture()), "owner");
  assert.equal(listViewerRole(competitionsMemberListFixture()), "member");
  const merged = mergeListResponses(
    { ...competitionsEmptyListFixture(), viewerRole: "owner" },
    competitionsEmptyListFixture(),
  );
  assert.equal(merged.viewerRole, "owner");
  assert.equal(listViewerRole(merged), "owner");
});

test("countdown copy never reads 0 days", () => {
  const today = competitionCountdown({
    endsAt: new Date("2026-11-23T05:59:59.000Z"),
    now,
    timeZone: zone,
  });
  assert.equal(today.kind === "today" || today.kind === "one_day" || today.kind === "grace", true);
  if (today.kind === "days") assert.notEqual(today.n, 0);
  const live = headerStatusLine(competitionDetailFixture(), now);
  assert.match(live, /Ends in \d+ days/);
  assert.equal(live.includes("0 days"), false);
});

test("detail kinds hide standings until joined and keep cancel/remove server-driven", () => {
  const live = competitionDetailFixture();
  assert.equal(competitionDetailKind(live, now), "live_joined");
  assert.equal(showCompetitionStandings("not_joined"), false);
  assert.equal(showCompetitionStandings("joining_closed"), false);
  assert.equal(showCompetitionStandings("live_joined"), true);
  assert.equal(showStandingsRanks("starting_joined", live.standings), false);
  const notJoined = competitionDetailFixture({
    viewer: {
      ...live.viewer,
      joined: false,
      canJoin: true,
      canLeave: false,
      canCancel: false,
      canRemove: false,
    },
  });
  assert.equal(competitionDetailKind(notJoined, now), "not_joined");
  assert.equal(canShowJoin(notJoined.viewer), true);
  assert.equal(canShowCancel(notJoined.viewer), false);
  const owner = competitionDetailFixture({
    viewer: { ...live.viewer, canCancel: true, canRemove: true },
  });
  assert.equal(canShowCancel(owner.viewer), true);
  assert.equal(canShowRemove(owner.viewer), true);
  const pending = pendingOwnerDetailFixture();
  assert.equal(competitionDetailKind(pending, now), "pending_owner");
  assert.equal(canShowApprove(pending.viewer), true);
  assert.equal(approveDisabledAtCap({
    ...pending,
    limits: { ...pending.limits, openCount: 3, cap: 3 },
  }), true);
});

test("winner card is co-winners or omitted when all zeros", () => {
  const co = coWinnerDetailFixture();
  assert.equal(competitionDetailKind(co, now), "frozen");
  assert.equal(showWinnerCard("frozen", co.winners), true);
  assert.equal(winnerTitle(co.winners), "Maya, Sam, and Alex won");
  const firstStanding = co.standings?.[0];
  assert.ok(firstStanding);
  assert.equal(standingRankLabel(firstStanding, true), "1=");
  const zeros = allZeroDetailFixture();
  assert.equal(showWinnerCard("frozen", zeros.winners), false);
  assert.equal(showAllZeroNotice("frozen", zeros.winners, zeros.standings), true);
  assert.equal(showStandingsRanks("frozen", zeros.standings), false);
  assert.equal(headerStatusLine(zeros, now), "Results are frozen");
  assert.equal(headerStatusLine(competitionDetailFixture({ state: "cancelled" }), now), "No winner was named");
});

test("form limit states disable submit without hiding the form", () => {
  const draft = emptyCompetitionForm(now, zone);
  assert.equal(draft.title.length > 0, true);
  const retitled = applyCompetitionFormChange(draft, { metric: "workout_count" }, zone);
  assert.equal(retitled.titleDirty, false);
  assert.notEqual(retitled.title, draft.title);
  assert.deepEqual(
    competitionFormNotice({ limits: { nextRequestAllowedDay: null, openCount: 0, pendingCount: 1 }, ownerFirstName: "Josue", role: "member" }),
    { kind: "pending" },
  );
  assert.equal(competitionFormSubmitDisabled({
    limits: { nextRequestAllowedDay: null, openCount: 0, pendingCount: 1 },
    role: "member",
  }), true);
  assert.equal(competitionFormSubmitDisabled({
    limits: { nextRequestAllowedDay: "Monday", openCount: 0, pendingCount: 0 },
    role: "member",
  }), true);
  assert.equal(competitionFormSubmitDisabled({
    limits: { nextRequestAllowedDay: null, openCount: 3, pendingCount: 0 },
    role: "owner",
  }), true);
  assert.equal(competitionFormNotice({
    limits: { nextRequestAllowedDay: null, openCount: 3, pendingCount: 0 },
    ownerFirstName: "Josue",
    role: "owner",
  }).kind, "cap");
});
