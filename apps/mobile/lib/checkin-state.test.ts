import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import { challengesCopy, checkInHighlightLine, checkInJoinHelper } from "@repin/validation";

import {
  backfillLabel,
  checkInCellState,
  checkInGridLayout,
  checkInHeaderStatus,
  checkInListSubtitle,
  checkInSummaryTitle,
  comingUpCheckInEmphasis,
  comingUpCheckInSubtitle,
  formatMonD,
  isCheckInChallenge,
  orderCheckInStandings,
} from "./checkin-state";
import { checkInDetailFixture, competitionStandingFixture, competitionSummaryFixture } from "./competitions-fixtures";
import { competitionFormPayload, applyCompetitionFormChange, emptyCompetitionForm } from "./competitions-form-state";

const now = new Date("2026-11-22T15:41:00.000Z");
const zone = "America/Chicago";
const foldedStripWidth = 262.5;
const unfoldedStripWidth = 364;

function source(relative: string) {
  return readFileSync(new URL(relative, import.meta.url), "utf8");
}

test("grid cell states cover done, missed, today, and upcoming", () => {
  const done = new Set(["2026-11-20", "2026-11-21"]);
  assert.equal(checkInCellState({
    date: "2026-11-21",
    doneDates: done,
    finished: false,
    today: "2026-11-22",
  }), "done");
  assert.equal(checkInCellState({
    date: "2026-11-19",
    doneDates: done,
    finished: false,
    today: "2026-11-22",
  }), "missed");
  assert.equal(checkInCellState({
    date: "2026-11-22",
    doneDates: done,
    finished: false,
    today: "2026-11-22",
  }), "today");
  assert.equal(checkInCellState({
    date: "2026-11-23",
    doneDates: done,
    finished: false,
    today: "2026-11-22",
  }), "upcoming");
  assert.equal(checkInCellState({
    date: "2026-11-23",
    doneDates: done,
    finished: true,
    today: "2026-11-22",
  }), "missed");
});

test("check-in strip fits folded and unfolded Duo widths at L=30", () => {
  const folded = checkInGridLayout(foldedStripWidth, 30);
  assert.equal(folded.rows, 1);
  assert.equal(folded.gap, 1.5);
  assert.equal(folded.cellWidth >= 7, true);
  assert.equal(Number(folded.cellWidth.toFixed(1)), 7.3);

  const unfolded = checkInGridLayout(unfoldedStripWidth, 30);
  assert.equal(unfolded.rows, 1);
  assert.equal(unfolded.gap, 2);
  assert.equal(unfolded.cellWidth >= 7, true);

  const wrap = checkInGridLayout(240, 30);
  assert.equal(wrap.rows, 2);
  assert.equal(wrap.cellsPerRow, 15);
  assert.equal(wrap.cellWidth >= 7, true);
});

test("crew progress orders the viewer first, then A–Z, never by score", () => {
  const ordered = orderCheckInStandings([
    competitionStandingFixture({ userId: "b", displayName: "Zed", value: 20, isViewer: false }),
    competitionStandingFixture({ userId: "a", displayName: "Ada", value: 2, isViewer: false }),
    competitionStandingFixture({ userId: "me", displayName: "You", value: 1, isViewer: true }),
    competitionStandingFixture({ userId: "c", displayName: "Maya L.", value: 19, isViewer: false }),
  ]);
  assert.deepEqual(ordered.map((row) => row.displayName), ["You", "Ada", "Maya L.", "Zed"]);
});

test("today card copy covers open, last-day, tap undo, and yesterday lock", () => {
  const live = checkInDetailFixture();
  assert.equal(isCheckInChallenge(live), true);
  assert.equal(live.viewer.canCheckIn, true);
  assert.equal(live.viewer.canUndoCheckIn, false);
  assert.equal(live.yesterdayOpen, true);
  const lastDay = checkInHeaderStatus({
    ...live,
    startsAt: "2026-10-24T05:00:00.000Z",
    endsAt: "2026-11-23T05:59:59.000Z",
  }, now);
  assert.match(lastDay, /last day/);
  const yesterday = new Date("2026-11-21T15:41:00.000Z");
  assert.equal(
    backfillLabel({ grace: false, timeZone: zone, yesterday }),
    "Missed yesterday? Check in for Sat, Nov 21",
  );
  assert.equal(
    backfillLabel({ grace: true, timeZone: zone, yesterday }),
    `Missed the last day? Check in for ${formatMonD(yesterday, zone)}`,
  );
  const todayCard = source("../ui/competitions/checkin-today-card.tsx");
  assert.match(todayCard, /canUndoToday/);
  assert.match(todayCard, /canUndoYesterday/);
  assert.match(todayCard, /VO-UNDO/);
  assert.match(todayCard, /canCheckIn/);
  assert.match(todayCard, /allowManual !== false/);
});

test("list and home check-in subtitles use CI-60 / CI-76 / CI-78", () => {
  const live = competitionSummaryFixture({
    kind: "checkin",
    metric: "checkin_days",
    goalDays: 20,
    progress: { done: 6, goal: 20, dayNumber: 7, length: 30, checkedInToday: false },
  });
  assert.equal(
    checkInListSubtitle(live, now, "live"),
    "Check-in challenge · day 7 of 30 · you: 6 of 20 days",
  );
  assert.equal(
    checkInListSubtitle({ ...live, state: "ended", goalHitCount: 2, membersIn: 5 }, now, "ended"),
    "Check-in challenge · 2 of 5 hit the goal",
  );
  assert.equal(checkInSummaryTitle(2, 5), "2 of 5 hit the goal");
  assert.equal(checkInSummaryTitle(0, 5), challengesCopy["CI-75"]);
  const progress = { done: 6, goal: 20, dayNumber: 21, length: 30, checkedInToday: false };
  assert.equal(comingUpCheckInSubtitle(progress), "Day 21 of 30 · check in today");
  assert.equal(comingUpCheckInEmphasis(progress), true);
  assert.equal(
    comingUpCheckInSubtitle({ ...progress, checkedInToday: true }),
    "Day 21 of 30 · checked in",
  );
  const missingProgress = checkInListSubtitle({ ...live, progress: undefined }, now, "live");
  assert.equal(missingProgress.includes("NaN"), false);
  assert.match(missingProgress, /Check-in challenge · day \d+ of \d+ · you: 0 of 20 days/);
  assert.equal(
    checkInListSubtitle({ ...live, state: "ended", goalHitCount: undefined, membersIn: 5 }, now, "ended"),
    "Check-in challenge · 0 of 5 hit the goal",
  );
  assert.equal(
    comingUpCheckInSubtitle({ done: 0, goal: 0, dayNumber: Number.NaN, length: Number.NaN, checkedInToday: false }),
    "Day 1 of 1 · check in today",
  );
});

test("join helper and highlights line match FINAL copy", () => {
  assert.equal(
    checkInJoinHelper("run"),
    "Once you join, runs you post to this crew check you in.",
  );
  assert.equal(checkInJoinHelper("run"), challengesCopy["CI-77"].replace("{nouns}", "runs"));
  assert.equal(
    checkInHighlightLine("30-day run", 7),
    "Checked in to 30-day run · day 7",
  );
  const payload = competitionFormPayload(
    applyCompetitionFormChange(emptyCompetitionForm(now, zone), { kind: "checkin" }, zone),
    zone,
  );
  assert.equal(payload.autoCredit, true);
});
