import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import {
  aggregateCompetitionTotals,
  autoCheckInDaysFromSessions,
  checkInDayNumber,
  checkInStreak,
  checkInTodayAndYesterday,
  competitionCreditClosesAt,
  competitionJoinClosesAt,
  competitionLocalDayKey,
  competitionWinners,
  deriveCompetitionState,
  isCompetitionSessionAdmitted,
  isCreatorRequestStillVisible,
  localDateInCheckInWindow,
  qualifyingCompetitionSessions,
  rankCompetitionTotals,
  sessionMatchesCompetitionSport,
  shiftLocalDate,
  totalForQualifyingSessions,
  unionCheckInDates,
  type CompetitionAdmissionWindow,
  type CompetitionCreditSession,
} from "../src/competition-credit";
import { sessionDistanceMeters, sessionRecordedSeconds } from "../src/goal-credit";

const startsAt = new Date("2026-11-23T06:00:00.000Z"); // Nov 23 00:00 America/Chicago
const endsAt = new Date("2026-11-30T05:59:59.000Z"); // Nov 29 23:59:59 CT
const creditClosesAt = competitionCreditClosesAt(endsAt)!;
const joinedAt = startsAt;
const nowDuring = new Date("2026-11-27T18:00:00.000Z");
const timeZone = "America/Chicago";

const window: CompetitionAdmissionWindow = {
  startsAt,
  endsAt,
  creditClosesAt,
  joinedAt,
};

function session(overrides: Partial<CompetitionCreditSession> = {}): CompetitionCreditSession {
  return {
    id: "session-1",
    userId: "user-1",
    createdAt: new Date("2026-11-24T18:00:00.000Z"),
    occurredAt: new Date("2026-11-24T17:00:00.000Z"),
    workoutType: "run",
    metrics: [{ metricType: "distance", numericValue: 5, unit: "mi" }],
    movements: [],
    segments: [],
    durationMinutes: 40,
    ...overrides,
  };
}

test("same-day start uses midnight as the window and join time as credit start", () => {
  const createdAt = new Date("2026-11-23T18:00:00.000Z");
  const later = new Date("2026-11-23T20:00:00.000Z");
  const sameDay = {
    startsAt,
    endsAt,
    creditClosesAt,
    joinedAt: createdAt,
  };
  assert.equal(deriveCompetitionState({
    now: createdAt,
    startsAt,
    endsAt,
    creditClosesAt,
    cancelledAt: null,
    settledAt: null,
  }), "active");
  assert.equal(
    isCompetitionSessionAdmitted(
      session({
        occurredAt: new Date("2026-11-23T12:00:00.000Z"),
        createdAt: new Date("2026-11-23T12:30:00.000Z"),
      }),
      sameDay,
      later,
    ),
    false,
  );
  assert.equal(
    isCompetitionSessionAdmitted(
      session({
        occurredAt: new Date("2026-11-23T18:30:00.000Z"),
        createdAt: new Date("2026-11-23T18:45:00.000Z"),
      }),
      sameDay,
      later,
    ),
    true,
  );
});

test("admission requires occurred_at at or after max(start, joined) and created_at at or after join", () => {
  assert.equal(isCompetitionSessionAdmitted(session(), window, nowDuring), true);
  assert.equal(
    isCompetitionSessionAdmitted(
      session({ occurredAt: new Date("2026-11-22T18:00:00.000Z") }),
      window,
      nowDuring,
    ),
    false,
  );
  assert.equal(
    isCompetitionSessionAdmitted(
      session({ createdAt: new Date("2026-11-22T18:00:00.000Z") }),
      window,
      nowDuring,
    ),
    false,
  );
  const lateJoin = { ...window, joinedAt: new Date("2026-11-25T12:00:00.000Z") };
  assert.equal(
    isCompetitionSessionAdmitted(
      session({
        occurredAt: new Date("2026-11-24T17:00:00.000Z"),
        createdAt: new Date("2026-11-26T12:00:00.000Z"),
      }),
      lateJoin,
      nowDuring,
    ),
    false,
  );
  assert.equal(
    isCompetitionSessionAdmitted(
      session({
        occurredAt: new Date("2026-11-26T13:00:00.000Z"),
        createdAt: new Date("2026-11-26T14:00:00.000Z"),
      }),
      lateJoin,
      nowDuring,
    ),
    true,
  );
});

test("admission rejects future occurred_at even if the API already does", () => {
  assert.equal(
    isCompetitionSessionAdmitted(
      session({
        occurredAt: new Date("2026-11-28T00:00:00.000Z"),
        createdAt: new Date("2026-11-27T00:00:00.000Z"),
      }),
      window,
      nowDuring,
    ),
    false,
  );
});

test("72h anti-backdating edge: exactly 72h counts, one millisecond over does not", () => {
  const createdAt = new Date("2026-11-27T18:00:00.000Z");
  const exactly72h = new Date(createdAt.getTime() - 72 * 60 * 60 * 1_000);
  const over72h = new Date(createdAt.getTime() - 72 * 60 * 60 * 1_000 - 1);
  assert.equal(
    isCompetitionSessionAdmitted(session({ createdAt, occurredAt: exactly72h }), window, createdAt),
    true,
  );
  assert.equal(
    isCompetitionSessionAdmitted(session({ createdAt, occurredAt: over72h }), window, createdAt),
    false,
  );
});

test("grace edge: created_at at credit_closes_at counts, one millisecond after does not", () => {
  const lastRun = new Date("2026-11-29T23:00:00.000Z");
  assert.equal(
    isCompetitionSessionAdmitted(
      session({ occurredAt: lastRun, createdAt: creditClosesAt }),
      window,
      creditClosesAt,
    ),
    true,
  );
  assert.equal(
    isCompetitionSessionAdmitted(
      session({
        occurredAt: lastRun,
        createdAt: new Date(creditClosesAt.getTime() + 1),
      }),
      window,
      new Date(creditClosesAt.getTime() + 1_000),
    ),
    false,
  );
  assert.equal(
    isCompetitionSessionAdmitted(
      session({
        occurredAt: new Date(endsAt.getTime() + 1),
        createdAt: creditClosesAt,
      }),
      window,
      creditClosesAt,
    ),
    false,
  );
});

test("join window is starts_at plus 24h and credit closes 24h after ends_at", () => {
  assert.equal(
    competitionJoinClosesAt(startsAt).toISOString(),
    "2026-11-24T06:00:00.000Z",
  );
  assert.equal(creditClosesAt.toISOString(), "2026-12-01T05:59:59.000Z");
});

test("states follow the clock: scheduled, active, settling, ended; cancelled and settled stay stored", () => {
  const base = {
    startsAt,
    endsAt,
    creditClosesAt,
    cancelledAt: null as Date | null,
    settledAt: null as Date | null,
  };
  assert.equal(deriveCompetitionState({ ...base, now: new Date("2026-11-22T06:00:00.000Z") }), "scheduled");
  assert.equal(deriveCompetitionState({ ...base, now: startsAt }), "active");
  assert.equal(deriveCompetitionState({ ...base, now: nowDuring }), "active");
  assert.equal(deriveCompetitionState({ ...base, now: new Date(endsAt.getTime() + 1) }), "settling");
  assert.equal(deriveCompetitionState({ ...base, now: creditClosesAt }), "ended");
  assert.equal(deriveCompetitionState({
    ...base,
    now: nowDuring,
    cancelledAt: nowDuring,
  }), "cancelled");
  assert.equal(deriveCompetitionState({
    ...base,
    now: nowDuring,
    settledAt: nowDuring,
  }), "ended");
});

test("mixed mi/km sums in unrounded meters and comparisons ignore display rounding", () => {
  const miles = session({
    id: "mi",
    metrics: [{ metricType: "distance", numericValue: 1, unit: "mi" }],
  });
  const km = session({
    id: "km",
    metrics: [{ metricType: "distance", numericValue: 1, unit: "km" }],
  });
  const meters = sessionDistanceMeters(miles)! + sessionDistanceMeters(km)!;
  assert.equal(meters, 1_609.344 + 1_000);
  const displayMi = Math.round((meters / 1_609.344) * 100) / 100;
  assert.equal(displayMi, 1.62);
  assert.ok(meters > 1.62 * 1_609.344);
  assert.equal(
    totalForQualifyingSessions({
      sessions: [miles, km],
      metric: "distance",
      timeZone,
    }),
    meters,
  );
});

test("run_walk matches run or walk and reuses goals' exact match for other sports", () => {
  assert.equal(sessionMatchesCompetitionSport({ workoutType: "run" }, "run_walk"), true);
  assert.equal(sessionMatchesCompetitionSport({ workoutType: "walk" }, "run_walk"), true);
  assert.equal(sessionMatchesCompetitionSport({ workoutType: "cycling" }, "run_walk"), false);
  assert.equal(sessionMatchesCompetitionSport({ workoutType: "run" }, "run"), true);
  assert.equal(sessionMatchesCompetitionSport({ workoutType: "walk" }, "run"), false);
  assert.equal(sessionMatchesCompetitionSport({ workoutType: "run" }, null), true);
});

test("duplicate sessions count once per competition", () => {
  const first = session({ id: "dup", metrics: [{ metricType: "distance", numericValue: 3, unit: "mi" }] });
  const copy = session({ id: "dup", metrics: [{ metricType: "distance", numericValue: 3, unit: "mi" }] });
  const admitted = qualifyingCompetitionSessions({
    sessions: [first, copy],
    metric: "distance",
    sportFilter: "run",
    window,
    now: nowDuring,
  });
  assert.equal(admitted.length, 1);
  assert.equal(
    totalForQualifyingSessions({ sessions: admitted, metric: "distance", timeZone }),
    sessionDistanceMeters(first),
  );
});

test("ties share a rank with no hidden tiebreaker: 1, 1, 3", () => {
  const ranked = rankCompetitionTotals([
    { userId: "maya", value: 10 },
    { userId: "sam", value: 10 },
    { userId: "alex", value: 4 },
  ]);
  assert.deepEqual(
    ranked.map((row) => ({ userId: row.userId, rank: row.rank, tied: row.tied })),
    [
      { userId: "maya", rank: 1, tied: true },
      { userId: "sam", rank: 1, tied: true },
      { userId: "alex", rank: 3, tied: false },
    ],
  );
});

test("three or more co-winners all sit at rank 1 when value > 0", () => {
  const ranked = rankCompetitionTotals([
    { userId: "maya", value: 18 },
    { userId: "sam", value: 18 },
    { userId: "alex", value: 18 },
    { userId: "lee", value: 7 },
  ]);
  const winners = competitionWinners(ranked);
  assert.equal(winners.length, 3);
  assert.deepEqual(winners.map((row) => row.userId).sort(), ["alex", "maya", "sam"]);
  assert.equal(ranked.find((row) => row.userId === "lee")?.rank, 4);
});

test("all-zero totals have no winners and no ranks", () => {
  const ranked = rankCompetitionTotals([
    { userId: "maya", value: 0 },
    { userId: "sam", value: 0 },
    { userId: "alex", value: 0 },
  ]);
  assert.equal(ranked.every((row) => row.rank === null), true);
  assert.deepEqual(competitionWinners(ranked), []);
});

test("active_days uses local calendar days in a non-UTC zone, including across midnight", () => {
  const evening = session({
    id: "evening",
    occurredAt: new Date("2026-11-25T05:30:00.000Z"), // Nov 24 23:30 CT
    createdAt: new Date("2026-11-25T06:00:00.000Z"),
    durationMinutes: 20,
    metrics: [],
  });
  const afterMidnight = session({
    id: "morning",
    occurredAt: new Date("2026-11-25T06:30:00.000Z"), // Nov 25 00:30 CT
    createdAt: new Date("2026-11-25T07:00:00.000Z"),
    durationMinutes: 20,
    metrics: [],
  });
  assert.equal(competitionLocalDayKey(evening.occurredAt, timeZone), "2026-11-24");
  assert.equal(competitionLocalDayKey(afterMidnight.occurredAt, timeZone), "2026-11-25");
  assert.equal(
    totalForQualifyingSessions({
      sessions: [evening, afterMidnight],
      metric: "active_days",
      timeZone,
    }),
    2,
  );
});

test("active_days with min_minutes_per_day only counts days that meet the minute floor", () => {
  const short = session({
    id: "short",
    occurredAt: new Date("2026-11-24T18:00:00.000Z"),
    createdAt: new Date("2026-11-24T19:00:00.000Z"),
    durationMinutes: 20,
    metrics: [{ metricType: "duration", numericValue: 20 * 60, unit: "s" }],
  });
  const long = session({
    id: "long",
    occurredAt: new Date("2026-11-25T18:00:00.000Z"),
    createdAt: new Date("2026-11-25T19:00:00.000Z"),
    durationMinutes: 40,
    metrics: [{ metricType: "duration", numericValue: 40 * 60, unit: "s" }],
  });
  const twoShortSameDay = [
    session({
      id: "a",
      occurredAt: new Date("2026-11-26T16:00:00.000Z"),
      createdAt: new Date("2026-11-26T17:00:00.000Z"),
      durationMinutes: 20,
      metrics: [{ metricType: "duration", numericValue: 20 * 60, unit: "s" }],
    }),
    session({
      id: "b",
      occurredAt: new Date("2026-11-26T20:00:00.000Z"),
      createdAt: new Date("2026-11-26T21:00:00.000Z"),
      durationMinutes: 15,
      metrics: [{ metricType: "duration", numericValue: 15 * 60, unit: "s" }],
    }),
  ];
  assert.equal(
    totalForQualifyingSessions({
      sessions: [short, long, ...twoShortSameDay],
      metric: "active_days",
      minMinutesPerDay: 30,
      timeZone,
    }),
    2,
  );
});

test("DST spring-forward still maps local days in America/Chicago", () => {
  const before = new Date("2026-03-08T07:30:00.000Z"); // Mar 8 01:30 CST
  const after = new Date("2026-03-08T08:30:00.000Z"); // Mar 8 03:30 CDT
  assert.equal(competitionLocalDayKey(before, timeZone), "2026-03-08");
  assert.equal(competitionLocalDayKey(after, timeZone), "2026-03-08");
  assert.equal(competitionLocalDayKey(new Date("2026-03-09T04:30:00.000Z"), timeZone), "2026-03-08");
  assert.equal(competitionLocalDayKey(new Date("2026-03-09T05:00:00.000Z"), timeZone), "2026-03-09");
});

test("Sunday week start in America/Chicago is Saturday 06:00Z in November", () => {
  const saturdayNight = new Date("2026-11-22T05:30:00.000Z"); // Sat 23:30 CT
  const sundayMorning = new Date("2026-11-22T06:30:00.000Z"); // Sun 00:30 CT
  assert.equal(competitionLocalDayKey(saturdayNight, timeZone), "2026-11-21");
  assert.equal(competitionLocalDayKey(sundayMorning, timeZone), "2026-11-22");
});

test("month-end days stay on the last local day of November", () => {
  const lastMoment = new Date("2026-12-01T05:59:59.000Z");
  const nextMonth = new Date("2026-12-01T06:00:00.000Z");
  assert.equal(competitionLocalDayKey(lastMoment, timeZone), "2026-11-30");
  assert.equal(competitionLocalDayKey(nextMonth, timeZone), "2026-12-01");
});

test("minutes reuse sessionRecordedSeconds without copying goal logic", () => {
  const timed = session({
    durationMinutes: null,
    metrics: [{ metricType: "duration", numericValue: 1_800, unit: "s" }],
  });
  assert.equal(sessionRecordedSeconds(timed), 1_800);
  assert.equal(
    totalForQualifyingSessions({ sessions: [timed], metric: "minutes", timeZone }),
    1_800,
  );
});

test("aggregate totals honor join time, sport filter, and duplicate sessions per entrant", () => {
  const mayaJoin = new Date("2026-11-23T06:00:00.000Z");
  const samJoin = new Date("2026-11-25T12:00:00.000Z");
  const totals = aggregateCompetitionTotals({
    entries: [
      { userId: "maya", joinedAt: mayaJoin },
      { userId: "sam", joinedAt: samJoin },
    ],
    sessions: [
      session({
        id: "m1",
        userId: "maya",
        occurredAt: new Date("2026-11-24T17:00:00.000Z"),
        createdAt: new Date("2026-11-24T18:00:00.000Z"),
        metrics: [{ metricType: "distance", numericValue: 4, unit: "mi" }],
      }),
      session({
        id: "m1",
        userId: "maya",
        occurredAt: new Date("2026-11-24T17:00:00.000Z"),
        createdAt: new Date("2026-11-24T18:00:00.000Z"),
        metrics: [{ metricType: "distance", numericValue: 4, unit: "mi" }],
      }),
      session({
        id: "s-before",
        userId: "sam",
        occurredAt: new Date("2026-11-24T17:00:00.000Z"),
        createdAt: new Date("2026-11-24T18:00:00.000Z"),
        metrics: [{ metricType: "distance", numericValue: 10, unit: "mi" }],
      }),
      session({
        id: "s-after",
        userId: "sam",
        workoutType: "walk",
        occurredAt: new Date("2026-11-26T17:00:00.000Z"),
        createdAt: new Date("2026-11-26T18:00:00.000Z"),
        metrics: [{ metricType: "distance", numericValue: 2, unit: "mi" }],
      }),
    ],
    metric: "distance",
    sportFilter: "run",
    timeZone,
    startsAt,
    endsAt,
    creditClosesAt,
    now: nowDuring,
  });
  assert.equal(totals.find((row) => row.userId === "maya")?.value, 4 * 1_609.344);
  assert.equal(totals.find((row) => row.userId === "sam")?.value, 0);
});

test("declined and expired requests hide 7 days after decided_at or starts_at", () => {
  const decidedAt = new Date("2026-11-20T12:00:00.000Z");
  assert.equal(isCreatorRequestStillVisible({
    approvalStatus: "declined",
    decidedAt,
    startsAt,
    now: new Date("2026-11-27T11:59:59.000Z"),
  }), true);
  assert.equal(isCreatorRequestStillVisible({
    approvalStatus: "declined",
    decidedAt,
    startsAt,
    now: new Date("2026-11-27T12:00:00.000Z"),
  }), false);
  assert.equal(isCreatorRequestStillVisible({
    approvalStatus: "expired",
    decidedAt: null,
    startsAt,
    now: new Date("2026-11-30T05:59:59.000Z"),
  }), true);
  assert.equal(isCreatorRequestStillVisible({
    approvalStatus: "expired",
    decidedAt: null,
    startsAt,
    now: new Date("2026-11-30T06:00:00.000Z"),
  }), false);
});

test("check-in auto days union sport_filter, null=all, and one credit per local day", () => {
  const run = session({ id: "run", workoutType: "run" });
  const walk = session({
    id: "walk",
    workoutType: "walk",
    occurredAt: new Date("2026-11-24T18:00:00.000Z"),
    createdAt: new Date("2026-11-24T18:30:00.000Z"),
  });
  const secondRun = session({
    id: "run-2",
    workoutType: "run",
    occurredAt: new Date("2026-11-24T20:00:00.000Z"),
    createdAt: new Date("2026-11-24T20:30:00.000Z"),
  });
  const runOnly = autoCheckInDaysFromSessions({
    sessions: [run, walk, secondRun],
    sportFilter: "run",
    window,
    timeZone,
    now: nowDuring,
  });
  assert.deepEqual(runOnly.map((day) => day.localDate), ["2026-11-24"]);
  assert.equal(runOnly[0]?.session.id, "run");

  const anyWorkout = autoCheckInDaysFromSessions({
    sessions: [run, walk],
    sportFilter: null,
    window,
    timeZone,
    now: nowDuring,
  });
  assert.equal(anyWorkout.length, 1);
  assert.equal(anyWorkout[0]?.session.id, "run");

  const walkDay = session({
    id: "walk-next",
    workoutType: "walk",
    occurredAt: new Date("2026-11-25T18:00:00.000Z"),
    createdAt: new Date("2026-11-25T18:30:00.000Z"),
  });
  const allTypes = autoCheckInDaysFromSessions({
    sessions: [run, walkDay],
    sportFilter: null,
    window,
    timeZone,
    now: nowDuring,
  });
  assert.deepEqual(allTypes.map((day) => day.localDate), ["2026-11-24", "2026-11-25"]);
});

test("check-in auto follows 72h admission; a pre-join run on join day is not auto-credited", () => {
  const lateLog = session({
    id: "late",
    occurredAt: new Date("2026-11-24T17:00:00.000Z"),
    createdAt: new Date("2026-11-28T18:00:00.000Z"),
  });
  assert.equal(
    autoCheckInDaysFromSessions({
      sessions: [lateLog],
      sportFilter: "run",
      window,
      timeZone,
      now: new Date("2026-11-28T19:00:00.000Z"),
    }).length,
    0,
  );

  const within72h = session({
    id: "ok",
    occurredAt: new Date("2026-11-24T17:00:00.000Z"),
    createdAt: new Date("2026-11-27T16:00:00.000Z"),
  });
  assert.equal(
    autoCheckInDaysFromSessions({
      sessions: [within72h],
      sportFilter: "run",
      window,
      timeZone,
      now: new Date("2026-11-27T18:00:00.000Z"),
    })[0]?.localDate,
    "2026-11-24",
  );

  const joinDay = {
    startsAt,
    endsAt,
    creditClosesAt,
    joinedAt: new Date("2026-11-23T18:00:00.000Z"),
  };
  const preJoin = session({
    id: "pre-join",
    occurredAt: new Date("2026-11-23T12:00:00.000Z"),
    createdAt: new Date("2026-11-23T12:30:00.000Z"),
  });
  assert.equal(
    autoCheckInDaysFromSessions({
      sessions: [preJoin],
      sportFilter: "run",
      window: joinDay,
      timeZone,
      now: new Date("2026-11-23T20:00:00.000Z"),
    }).length,
    0,
  );
});

test("check-in streak ends today if done else yesterday, and window helpers use local dates", () => {
  assert.equal(checkInStreak(["2026-12-04", "2026-12-05", "2026-12-06"], "2026-12-06"), 3);
  assert.equal(checkInStreak(["2026-12-04", "2026-12-05"], "2026-12-06"), 2);
  assert.equal(checkInStreak(["2026-12-06"], "2026-12-06"), 0);
  assert.equal(shiftLocalDate("2026-12-01", -1, timeZone), "2026-11-30");
  const { today, yesterday } = checkInTodayAndYesterday(
    new Date("2026-12-06T06:00:00.000Z"),
    timeZone,
  );
  assert.equal(today, "2026-12-06");
  assert.equal(yesterday, "2026-12-05");
  assert.equal(localDateInCheckInWindow("2026-11-23", startsAt, endsAt, timeZone), true);
  assert.equal(localDateInCheckInWindow("2026-11-22", startsAt, endsAt, timeZone), false);
  assert.equal(checkInDayNumber(new Date("2026-11-23T18:00:00.000Z"), startsAt, endsAt, timeZone), 1);
  assert.equal(checkInDayNumber(new Date("2026-11-29T18:00:00.000Z"), startsAt, endsAt, timeZone), 7);
  assert.deepEqual(
    unionCheckInDates(["2026-11-24"], [{ localDate: "2026-11-24" }, { localDate: "2026-11-25" }]),
    ["2026-11-24", "2026-11-25"],
  );
});
