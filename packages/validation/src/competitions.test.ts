import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import {
  COMPETITION_WINDOW_MAX_DAYS,
  competitionCountdown,
  competitionErrorMessages,
  competitionPresetEndsAt,
  competitionRuleLine,
  competitionStartDayAllowed,
  competitionStartDayHasPassed,
  competitionStartIsFuture,
  competitionTitlePattern,
  competitionWindowInclusiveDays,
  checkInRequestSchema,
  createCompetitionSchema,
  formatCompetitionDateRange,
  editCompetitionSchema,
  isKindEnabledInP1,
  listCompetitionsQuerySchema,
  nextRequestAllowedDay,
  parseCreateCompetition,
} from "./competitions";
import { zonedLocalToUtc } from "./calendar";

const chicago = "America/Chicago";
const tokyo = "Asia/Tokyo";

function chicagoLocal(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
) {
  return zonedLocalToUtc(year, month, day, hour, minute, second, chicago);
}

test("create schema accepts timed P1 payloads and rejects distance without a sport", () => {
  const startsAt = chicagoLocal(2026, 12, 1, 0, 0, 0).toISOString();
  const endsAt = chicagoLocal(2026, 12, 14, 23, 59, 59).toISOString();
  const timed = createCompetitionSchema.safeParse({
    title: "Most miles · Dec",
    kind: "timed",
    metric: "distance",
    sportFilter: "run",
    displayUnit: "mi",
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(timed.success, true);

  const missingSport = createCompetitionSchema.safeParse({
    title: "Most miles · Dec",
    kind: "timed",
    metric: "distance",
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(missingSport.success, false);

  const runWalk = createCompetitionSchema.safeParse({
    title: "Most miles · Dec",
    kind: "timed",
    metric: "distance",
    sportFilter: "run_walk",
    displayUnit: "km",
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(runWalk.success, true);
});

test("create schema parses races, tests, and check-in; P1 enables timed and check-in", () => {
  assert.equal(isKindEnabledInP1("timed"), true);
  assert.equal(isKindEnabledInP1("checkin"), true);
  assert.equal(isKindEnabledInP1("race"), false);
  assert.equal(isKindEnabledInP1("test"), false);

  const race = createCompetitionSchema.safeParse({
    title: "First to 30 miles",
    kind: "race",
    metric: "distance",
    sportFilter: "run",
    displayUnit: "mi",
    targetValue: 48280.32,
    startsAt: chicagoLocal(2026, 12, 1, 0, 0, 0).toISOString(),
    timeZone: chicago,
  });
  assert.equal(race.success, true);

  const raceNoTarget = createCompetitionSchema.safeParse({
    title: "First to 30 miles",
    kind: "race",
    metric: "distance",
    sportFilter: "run",
    startsAt: chicagoLocal(2026, 12, 1, 0, 0, 0).toISOString(),
    timeZone: chicago,
  });
  assert.equal(raceNoTarget.success, false);

  const testKind = createCompetitionSchema.safeParse({
    title: "Max pull-ups",
    kind: "test",
    metric: "max_reps",
    startsAt: chicagoLocal(2026, 12, 1, 0, 0, 0).toISOString(),
    endsAt: chicagoLocal(2026, 12, 7, 23, 59, 59).toISOString(),
    timeZone: chicago,
  });
  assert.equal(testKind.success, true);
});

test("create schema rejects timed competitions without an end and windows past 31 days", () => {
  const startsAt = chicagoLocal(2026, 11, 1, 0, 0, 0).toISOString();
  const missingEnd = createCompetitionSchema.safeParse({
    title: "Most workouts · Nov",
    kind: "timed",
    metric: "workout_count",
    startsAt,
    timeZone: chicago,
  });
  assert.equal(missingEnd.success, false);

  const thirtyOne = createCompetitionSchema.safeParse({
    title: "Most workouts · Nov",
    kind: "timed",
    metric: "workout_count",
    startsAt,
    endsAt: chicagoLocal(2026, 12, 1, 23, 59, 59).toISOString(),
    timeZone: chicago,
  });
  assert.equal(thirtyOne.success, true);

  const thirtyTwo = createCompetitionSchema.safeParse({
    title: "Most workouts · Nov",
    kind: "timed",
    metric: "workout_count",
    startsAt,
    endsAt: chicagoLocal(2026, 12, 2, 23, 59, 59).toISOString(),
    timeZone: chicago,
  });
  assert.equal(thirtyTwo.success, false);
});

test("create schema trims titles and rejects empty or over-60 titles", () => {
  const startsAt = chicagoLocal(2026, 12, 1, 0, 0, 0).toISOString();
  const endsAt = chicagoLocal(2026, 12, 7, 23, 59, 59).toISOString();
  const trimmed = createCompetitionSchema.safeParse({
    title: "  Most miles · Dec  ",
    kind: "timed",
    metric: "minutes",
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(trimmed.success, true);
  if (trimmed.success) assert.equal(trimmed.data.title, "Most miles · Dec");

  const empty = createCompetitionSchema.safeParse({
    title: "   ",
    kind: "timed",
    metric: "minutes",
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(empty.success, false);

  const tooLong = createCompetitionSchema.safeParse({
    title: "x".repeat(61),
    kind: "timed",
    metric: "minutes",
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(tooLong.success, false);
});

test("minMinutesPerDay is only valid for active_days", () => {
  const startsAt = chicagoLocal(2026, 12, 1, 0, 0, 0).toISOString();
  const endsAt = chicagoLocal(2026, 12, 7, 23, 59, 59).toISOString();
  const days = createCompetitionSchema.safeParse({
    title: "Most active days · Dec",
    kind: "timed",
    metric: "active_days",
    minMinutesPerDay: 30,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(days.success, true);

  const onWorkouts = createCompetitionSchema.safeParse({
    title: "Most workouts · Dec",
    kind: "timed",
    metric: "workout_count",
    minMinutesPerDay: 30,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(onWorkouts.success, false);
});

test("startsAt may be today in the competition zone against a fixture now, never the wall clock", () => {
  const now = chicagoLocal(2026, 11, 22, 12, 0, 0);
  const today = parseCreateCompetition({
    title: "Most miles · Nov",
    kind: "timed",
    metric: "distance",
    sportFilter: "run",
    displayUnit: "mi",
    startsAt: chicagoLocal(2026, 11, 22, 0, 0, 0).toISOString(),
    endsAt: chicagoLocal(2026, 11, 28, 23, 59, 59).toISOString(),
    timeZone: chicago,
  }, now);
  assert.equal(today.success, true);

  const yesterday = parseCreateCompetition({
    title: "Most miles · Nov",
    kind: "timed",
    metric: "distance",
    sportFilter: "run",
    displayUnit: "mi",
    startsAt: chicagoLocal(2026, 11, 21, 0, 0, 0).toISOString(),
    endsAt: chicagoLocal(2026, 11, 28, 23, 59, 59).toISOString(),
    timeZone: chicago,
  }, now);
  assert.equal(yesterday.success, false);
  if (!yesterday.success) {
    assert.equal(yesterday.error.issues[0]?.message, competitionErrorMessages.start_in_past);
  }

  const future = parseCreateCompetition({
    title: "Most miles · Nov",
    kind: "timed",
    metric: "distance",
    sportFilter: "run",
    displayUnit: "mi",
    startsAt: chicagoLocal(2026, 11, 23, 0, 0, 0).toISOString(),
    endsAt: chicagoLocal(2026, 11, 30, 23, 59, 59).toISOString(),
    timeZone: chicago,
  }, now);
  assert.equal(future.success, true);
  assert.equal(competitionStartIsFuture(chicagoLocal(2026, 11, 23, 0, 0, 0), now, chicago), true);
  assert.equal(competitionStartDayAllowed(chicagoLocal(2026, 11, 22, 0, 0, 0), now, chicago), true);
});

test("today vs tomorrow follows the competition zone around midnight, not UTC", () => {
  const startToday = chicagoLocal(2026, 11, 22, 0, 0, 0);
  const justBeforeMidnight = chicagoLocal(2026, 11, 22, 23, 59, 59);
  const chicagoMidnightNext = chicagoLocal(2026, 11, 23, 0, 0, 0);
  const utcMidnightNext = new Date("2026-11-23T00:00:00.000Z");

  assert.equal(competitionStartDayAllowed(startToday, justBeforeMidnight, chicago), true);
  assert.equal(competitionStartDayHasPassed(startToday, justBeforeMidnight, chicago), false);
  assert.equal(competitionStartDayAllowed(startToday, chicagoMidnightNext, chicago), false);
  assert.equal(competitionStartDayHasPassed(startToday, chicagoMidnightNext, chicago), true);
  assert.equal(competitionStartDayAllowed(startToday, utcMidnightNext, chicago), true);
  assert.equal(competitionStartDayHasPassed(startToday, utcMidnightNext, chicago), false);

  const tokyoNow = zonedLocalToUtc(2026, 11, 23, 10, 0, 0, tokyo);
  assert.equal(competitionStartDayAllowed(startToday, tokyoNow, chicago), true);
  assert.equal(competitionStartDayAllowed(startToday, tokyoNow, tokyo), false);
});

test("edit schema allows anything while pending and only the title after approval", () => {
  const pending = editCompetitionSchema("pending").safeParse({
    title: "Most minutes · Dec",
    kind: "timed",
    metric: "minutes",
    startsAt: chicagoLocal(2026, 12, 1, 0, 0, 0).toISOString(),
    endsAt: chicagoLocal(2026, 12, 7, 23, 59, 59).toISOString(),
    timeZone: chicago,
  });
  assert.equal(pending.success, true);

  const approvedTitle = editCompetitionSchema("approved").safeParse({
    title: "Crew miles · Dec",
  });
  assert.equal(approvedTitle.success, true);

  const approvedRules = editCompetitionSchema("approved").safeParse({
    title: "Crew miles · Dec",
    metric: "minutes",
  });
  assert.equal(approvedRules.success, false);
});

test("list query requires open or ended plus an IANA zone", () => {
  const ok = listCompetitionsQuerySchema.safeParse({
    state: "open",
    timeZone: chicago,
  });
  assert.equal(ok.success, true);
  const badState = listCompetitionsQuerySchema.safeParse({
    state: "live",
    timeZone: chicago,
  });
  assert.equal(badState.success, false);
  const badZone = listCompetitionsQuerySchema.safeParse({
    state: "ended",
    timeZone: "Not/AZone",
  });
  assert.equal(badZone.success, false);
});

test("this week and this month presets follow sundayWeekBounds and monthBounds from the start", () => {
  const start = chicagoLocal(2026, 11, 23, 0, 0, 0);
  const weekEnd = competitionPresetEndsAt("this_week", start, chicago);
  assert.equal(weekEnd.toISOString(), chicagoLocal(2026, 11, 28, 23, 59, 59).toISOString());
  const monthEnd = competitionPresetEndsAt("this_month", start, chicago);
  assert.equal(monthEnd.toISOString(), chicagoLocal(2026, 11, 30, 23, 59, 59).toISOString());
});

test("inclusive window days count 1–31 calendar days, including a DST change", () => {
  assert.equal(
    competitionWindowInclusiveDays(
      chicagoLocal(2026, 11, 23, 0, 0, 0),
      chicagoLocal(2026, 11, 23, 23, 59, 59),
      chicago,
    ),
    1,
  );
  assert.equal(
    competitionWindowInclusiveDays(
      chicagoLocal(2026, 11, 1, 0, 0, 0),
      chicagoLocal(2026, 12, 1, 23, 59, 59),
      chicago,
    ),
    COMPETITION_WINDOW_MAX_DAYS,
  );
  assert.equal(
    competitionWindowInclusiveDays(
      chicagoLocal(2026, 3, 1, 0, 0, 0),
      chicagoLocal(2026, 3, 31, 23, 59, 59),
      chicago,
    ),
    31,
  );
});

test("date labels at evening CT stay on that calendar day, not the next UTC day", () => {
  const evening = chicagoLocal(2026, 12, 6, 18, 18, 0);
  assert.equal(evening.toISOString(), "2026-12-07T00:18:00.000Z");
  assert.equal(formatCompetitionDateRange(evening, evening, chicago), "Dec 6");
  assert.equal(
    formatCompetitionDateRange(
      chicagoLocal(2026, 12, 1, 0, 0, 0),
      chicagoLocal(2026, 12, 6, 23, 59, 59),
      chicago,
    ),
    "Dec 1–6",
  );
});

test("countdown uses calendar days in the stored zone and never Ends in 0 days", () => {
  const endsAt = chicagoLocal(2026, 11, 28, 23, 59, 59);
  assert.deepEqual(
    competitionCountdown({
      now: chicagoLocal(2026, 11, 22, 12, 0, 0),
      endsAt,
      timeZone: chicago,
    }),
    { kind: "days", n: 6 },
  );
  assert.deepEqual(
    competitionCountdown({
      now: chicagoLocal(2026, 11, 27, 9, 0, 0),
      endsAt,
      timeZone: chicago,
    }),
    { kind: "one_day" },
  );
  assert.deepEqual(
    competitionCountdown({
      now: chicagoLocal(2026, 11, 28, 0, 0, 0),
      endsAt,
      timeZone: chicago,
    }),
    { kind: "today" },
  );
  assert.deepEqual(
    competitionCountdown({
      now: chicagoLocal(2026, 11, 28, 23, 0, 0),
      endsAt,
      timeZone: chicago,
    }),
    { kind: "today" },
  );
  const afterEnd = competitionCountdown({
    now: chicagoLocal(2026, 11, 29, 0, 0, 1),
    endsAt,
    timeZone: chicago,
  });
  assert.equal(afterEnd.kind, "grace");
  if (afterEnd.kind === "grace") assert.equal(afterEnd.msLeft > 0, true);
});

test("countdown stays on the competition zone when the viewer is elsewhere", () => {
  const endsAt = chicagoLocal(2026, 11, 28, 23, 59, 59);
  const fridayEveningChicago = chicagoLocal(2026, 11, 27, 22, 0, 0);
  assert.deepEqual(
    competitionCountdown({
      now: fridayEveningChicago,
      endsAt,
      timeZone: chicago,
    }),
    { kind: "one_day" },
  );
  assert.equal(
    zonedLocalToUtc(2026, 11, 28, 13, 0, 0, tokyo).toISOString(),
    fridayEveningChicago.toISOString(),
  );
});

test("countdown across a DST spring-forward still uses calendar days", () => {
  const endsAt = chicagoLocal(2026, 3, 14, 23, 59, 59);
  assert.deepEqual(
    competitionCountdown({
      now: chicagoLocal(2026, 3, 7, 12, 0, 0),
      endsAt,
      timeZone: chicago,
    }),
    { kind: "days", n: 7 },
  );
  assert.deepEqual(
    competitionCountdown({
      now: chicagoLocal(2026, 3, 8, 3, 30, 0),
      endsAt,
      timeZone: chicago,
    }),
    { kind: "days", n: 6 },
  );
});

test("countdown midnight edge: last millisecond of the previous day is Ends in 1 day", () => {
  const endsAt = chicagoLocal(2026, 11, 28, 23, 59, 59);
  assert.deepEqual(
    competitionCountdown({
      now: chicagoLocal(2026, 11, 27, 23, 59, 59),
      endsAt,
      timeZone: chicago,
    }),
    { kind: "one_day" },
  );
  assert.deepEqual(
    competitionCountdown({
      now: chicagoLocal(2026, 11, 28, 0, 0, 0),
      endsAt,
      timeZone: chicago,
    }),
    { kind: "today" },
  );
});

test("nextRequestAllowedDay is the first calendar day the 3-in-7 rolling window frees", () => {
  const now = chicagoLocal(2026, 11, 22, 15, 0, 0);
  const times = [
    chicagoLocal(2026, 11, 16, 10, 0, 0),
    chicagoLocal(2026, 11, 18, 10, 0, 0),
    chicagoLocal(2026, 11, 20, 15, 0, 0),
  ];
  const next = nextRequestAllowedDay({ requestTimes: times, now, timeZone: chicago });
  assert.ok(next);
  assert.equal(next.toISOString(), chicagoLocal(2026, 11, 23, 0, 0, 0).toISOString());

  const underLimit = nextRequestAllowedDay({
    requestTimes: times.slice(0, 2),
    now,
    timeZone: chicago,
  });
  assert.equal(underLimit, null);

  const alreadyFree = nextRequestAllowedDay({
    requestTimes: times,
    now: chicagoLocal(2026, 11, 23, 16, 0, 0),
    timeZone: chicago,
  });
  assert.equal(alreadyFree, null);
});

test("title and rule patterns follow Distance, with 30+ min only on the rule line", () => {
  const startsAt = chicagoLocal(2026, 11, 23, 0, 0, 0);
  const monthEnd = chicagoLocal(2026, 11, 30, 23, 59, 59);
  const customEnd = chicagoLocal(2026, 12, 14, 23, 59, 59);

  assert.equal(
    competitionTitlePattern({
      metric: "distance",
      displayUnit: "mi",
      window: "this_month",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most miles · Nov",
  );
  assert.equal(
    competitionTitlePattern({
      metric: "distance",
      displayUnit: "mi",
      window: "this_week",
      startsAt,
      endsAt: chicagoLocal(2026, 11, 28, 23, 59, 59),
      timeZone: chicago,
    }),
    "Most miles · this week",
  );
  assert.equal(
    competitionTitlePattern({
      metric: "distance",
      displayUnit: "km",
      window: "custom",
      startsAt,
      endsAt: customEnd,
      timeZone: chicago,
    }),
    "Most km · Nov 23–Dec 14",
  );
  assert.equal(
    competitionTitlePattern({
      metric: "workout_count",
      window: "this_month",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most workouts · Nov",
  );
  assert.equal(
    competitionTitlePattern({
      metric: "workout_count",
      sportFilter: "run",
      window: "this_month",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most run workouts · Nov",
  );
  assert.equal(
    competitionTitlePattern({
      metric: "minutes",
      window: "this_month",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most minutes · Nov",
  );
  assert.equal(
    competitionTitlePattern({
      metric: "active_days",
      window: "this_month",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most active days · Nov",
  );

  assert.equal(
    competitionRuleLine({
      metric: "distance",
      sportFilter: "run",
      displayUnit: "mi",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most miles run · Nov 23–30",
  );
  assert.equal(
    competitionRuleLine({
      metric: "distance",
      sportFilter: "walk",
      displayUnit: "mi",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most miles walked · Nov 23–30",
  );
  assert.equal(
    competitionRuleLine({
      metric: "distance",
      sportFilter: "cycling",
      displayUnit: "mi",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most miles cycled · Nov 23–30",
  );
  assert.equal(
    competitionRuleLine({
      metric: "distance",
      sportFilter: "run_walk",
      displayUnit: "mi",
      startsAt,
      endsAt: customEnd,
      timeZone: chicago,
    }),
    "Most miles run or walked · Nov 23–Dec 14",
  );
  assert.equal(
    competitionRuleLine({
      metric: "workout_count",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most workouts · Nov 23–30",
  );
  assert.equal(
    competitionRuleLine({
      metric: "active_days",
      minMinutesPerDay: 30,
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }),
    "Most active days · 30+ min · Nov 23–30",
  );
  assert.equal(
    competitionTitlePattern({
      metric: "active_days",
      window: "this_month",
      startsAt,
      endsAt: monthEnd,
      timeZone: chicago,
    }).includes("30+"),
    false,
  );
});

test("create schema accepts check-in payloads with goalDays inside the window and rejects bad combos", () => {
  const startsAt = chicagoLocal(2026, 12, 1, 0, 0, 0).toISOString();
  const endsAt = chicagoLocal(2026, 12, 30, 23, 59, 59).toISOString();
  const checkin = createCompetitionSchema.safeParse({
    title: "30-day run",
    kind: "checkin",
    metric: "checkin_days",
    sportFilter: "run",
    goalDays: 20,
    autoCredit: true,
    allowManual: true,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(checkin.success, true);

  const anyWorkout = createCompetitionSchema.safeParse({
    title: "30-day workout",
    kind: "checkin",
    metric: "checkin_days",
    sportFilter: null,
    goalDays: 20,
    autoCredit: true,
    allowManual: false,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(anyWorkout.success, true);

  const everyDay = createCompetitionSchema.safeParse({
    title: "30-day run",
    kind: "checkin",
    metric: "checkin_days",
    goalDays: 30,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(everyDay.success, true);

  const missingGoal = createCompetitionSchema.safeParse({
    title: "30-day run",
    kind: "checkin",
    metric: "checkin_days",
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(missingGoal.success, false);

  const goalPastWindow = createCompetitionSchema.safeParse({
    title: "30-day run",
    kind: "checkin",
    metric: "checkin_days",
    goalDays: 31,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(goalPastWindow.success, false);

  const wrongMetric = createCompetitionSchema.safeParse({
    title: "30-day run",
    kind: "checkin",
    metric: "active_days",
    goalDays: 20,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(wrongMetric.success, false);

  const timedWithGoal = createCompetitionSchema.safeParse({
    title: "Most miles · Dec",
    kind: "timed",
    metric: "distance",
    sportFilter: "run",
    displayUnit: "mi",
    goalDays: 20,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(timedWithGoal.success, false);

  const timedWithCheckinMetric = createCompetitionSchema.safeParse({
    title: "Most miles · Dec",
    kind: "timed",
    metric: "checkin_days",
    goalDays: 20,
    startsAt,
    endsAt,
    timeZone: chicago,
  });
  assert.equal(timedWithCheckinMetric.success, false);
});

test("check-in request body is today or yesterday and never a date", () => {
  assert.equal(checkInRequestSchema.safeParse({ which: "today" }).success, true);
  assert.equal(checkInRequestSchema.safeParse({ which: "yesterday" }).success, true);
  assert.equal(checkInRequestSchema.safeParse({ which: "today", date: "2026-12-06" }).success, false);
  assert.equal(checkInRequestSchema.safeParse({ which: "2026-12-06" }).success, false);
  assert.equal(checkInRequestSchema.safeParse({}).success, false);
});

test("error messages say crew, never group", () => {
  for (const [code, message] of Object.entries(competitionErrorMessages)) {
    assert.equal(
      message.toLowerCase().includes("group"),
      false,
      `${code}: ${message}`,
    );
  }
  assert.match(competitionErrorMessages.competition_cap_reached, /crew/);
  assert.match(competitionErrorMessages.checkin_not_joined, /challenge/);
  assert.match(competitionErrorMessages.checkin_manual_disabled, /logged runs only/);
  assert.match(competitionErrorMessages.checkin_not_allowed, /can't check in/);
  assert.match(competitionErrorMessages.checkin_locked, /locked/);
  assert.match(competitionErrorMessages.checkin_already_done, /already checked in/);
});
