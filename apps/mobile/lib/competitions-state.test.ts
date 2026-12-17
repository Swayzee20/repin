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
  applyCancelledCompetitionToList,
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
  competitionFormPayload,
  competitionFormSubmitDisabled,
  emptyCompetitionForm,
  formatCompetitionDay,
  formatStartsValue,
  minCompetitionStart,
  startDateFromCalendarValue,
  validateCompetitionForm,
} from "./competitions-form-state";
import {
  clearCancelledCompetition,
  consumeCompetitionsFlash,
  peekCancelledCompetition,
  rememberCancelledCompetition,
  setCompetitionsFlash,
} from "./competitions-flash";
import { competitionsListHref, navigateAfterCompetitionCancel } from "./competitions-routes";
import { getWorkoutDataRevision } from "./data-freshness";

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
  assert.match(listRowSubtitle(live, now, "live"), /Leaderboard challenge · ends in \d+ days · you’re 3rd/);
  const starting = list.starting[0];
  assert.ok(starting);
  assert.match(listRowSubtitle(starting, now, "starting"), /Leaderboard challenge · starts Dec 1 · 4 of 6 in/);
  const request = list.requests[0];
  assert.ok(request);
  assert.equal(request.createdByDisplayName, "Maya L.");
  assert.equal(listRowSubtitle(request, now, "requests"), "Leaderboard challenge · from Maya · starts Dec 1");
  assert.equal(
    listRowSubtitle({ ...request, createdByDisplayName: null }, now, "requests"),
    "Leaderboard challenge · from Member · starts Dec 1",
  );
  assert.equal(
    listRowSubtitle({ ...request, createdByDisplayName: "   " }, now, "requests"),
    "Leaderboard challenge · from Member · starts Dec 1",
  );
  const member = competitionsMemberListFixture();
  assert.equal(listRowSubtitle(member.live[0]!, now, "live"), "Leaderboard challenge · Your entry was removed");
  assert.equal(listRowSubtitle(member.cancelled[0]!, now, "cancelled"), "Cancelled · Nov 22");
  assert.equal(
    listRowSubtitle(member.myRequests[0]!, now, "myRequests"),
    "Leaderboard challenge · Waiting for approval · starts Dec 1",
  );
});

test("cancelled subtitle uses cancelledAt in the competition zone, not startsAt or UTC", () => {
  const eveningCt = "2026-12-07T00:18:00.000Z";
  const startsDec7 = "2026-12-07T06:00:00.000Z";
  const row = competitionSummaryFixture({
    cancelledAt: eveningCt,
    startsAt: startsDec7,
    state: "cancelled",
    timeZone: zone,
  });
  assert.equal(listRowSubtitle(row, now, "cancelled"), "Cancelled · Dec 6");
  assert.equal(formatCompetitionDay(new Date(eveningCt), zone), "Dec 6");
  assert.equal(formatCompetitionDay(new Date(eveningCt), "UTC"), "Dec 7");
  assert.equal(formatCompetitionDay(new Date(startsDec7), zone), "Dec 7");
  const missingCancelledAt = competitionSummaryFixture({
    startsAt: startsDec7,
    state: "cancelled",
    timeZone: zone,
  });
  assert.equal(
    listRowSubtitle(missingCancelledAt, new Date(eveningCt), "cancelled"),
    "Cancelled · Dec 6",
  );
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
  const twoIds = uniqueCompetitionSummaries([
    cancelled,
    { ...cancelled, id: "comp-cancelled-week-2" },
  ]);
  assert.deepEqual(twoIds.map((row) => row.id), ["comp-cancelled-week", "comp-cancelled-week-2"]);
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

test("check-in create payload always sends autoCredit true", () => {
  const draft = applyCompetitionFormChange(emptyCompetitionForm(now, zone), { kind: "checkin" }, zone);
  const payload = competitionFormPayload(draft, zone);
  assert.equal(payload.kind, "checkin");
  assert.equal(payload.metric, "checkin_days");
  assert.equal(payload.autoCredit, true);
  assert.equal(payload.allowManual, true);
  assert.equal(payload.goalDays, 20);
  const loggedOnly = applyCompetitionFormChange(draft, { allowManual: false }, zone);
  assert.equal(competitionFormPayload(loggedOnly, zone).autoCredit, true);
  assert.equal(competitionFormPayload(loggedOnly, zone).allowManual, false);
});

test("form allows a same-day start in the competition zone and labels it Today", () => {
  const today = minCompetitionStart(now, zone);
  const draft = applyCompetitionFormChange(emptyCompetitionForm(now, zone), { startsAt: today }, zone);
  assert.equal(validateCompetitionForm(draft, zone, now), null);
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1_000);
  const tooEarly = applyCompetitionFormChange(draft, { startsAt: yesterday }, zone);
  assert.equal(validateCompetitionForm(tooEarly, zone, now), "Pick a start that's today or later.");
  assert.match(formatStartsValue(today, now, zone, "CST"), /^Today, 12:00 AM CST$/);
  const fromPicker = startDateFromCalendarValue(new Date(2026, 10, 22), zone);
  assert.equal(fromPicker.toISOString(), today.toISOString());
});

test("cancelled rows move into Cancelled immediately and flash survives navigation", () => {
  const live = competitionsListFixture().live[0];
  assert.ok(live);
  const patched = applyCancelledCompetitionToList(competitionsListFixture(), live);
  assert.equal(patched.live.some((row) => row.id === live.id), false);
  assert.equal(patched.cancelled[0]?.id, live.id);
  assert.equal(patched.cancelled[0]?.state, "cancelled");
  assert.deepEqual(uniqueCompetitionSummaries([live, live]).map((row) => row.id), [live.id]);
  const revisionBefore = getWorkoutDataRevision();
  rememberCancelledCompetition("g1", live);
  assert.equal(peekCancelledCompetition("g1")?.id, live.id);
  assert.equal(peekCancelledCompetition("g2"), null);
  assert.equal(getWorkoutDataRevision(), revisionBefore + 1);
  setCompetitionsFlash("Challenge cancelled");
  assert.equal(consumeCompetitionsFlash(), "Challenge cancelled");
  assert.equal(consumeCompetitionsFlash(), null);
  clearCancelledCompetition("g1");
  assert.equal(peekCancelledCompetition("g1"), null);
});

test("cancel navigation pops to the crew list and only uses replace when the list is not in the stack", () => {
  const href = competitionsListHref({ groupId: "g1" });
  const dismissToCalls: unknown[] = [];
  const replaceCalls: unknown[] = [];
  const setParamsCalls: unknown[] = [];
  navigateAfterCompetitionCancel({
    dismissTo: (next) => { dismissToCalls.push(next); },
    replace: (next) => { replaceCalls.push(next); },
  }, { groupId: "g1", twoPane: false });
  assert.deepEqual(dismissToCalls, [href]);
  assert.equal(replaceCalls.length, 0);
  navigateAfterCompetitionCancel({
    replace: (next) => { replaceCalls.push(next); },
  }, { groupId: "g1", twoPane: false });
  assert.deepEqual(replaceCalls, [href]);
  navigateAfterCompetitionCancel({
    replace: (next) => { replaceCalls.push(next); },
    setParams: (params) => { setParamsCalls.push(params); },
  }, { groupId: "g1", twoPane: true });
  assert.deepEqual(setParamsCalls, [{
    competitionId: "",
    groupId: "g1",
    pane: "competitions",
    post: "",
    section: "",
  }]);
  assert.equal(replaceCalls.length, 1);
});
