import type {
  CompetitionDetail,
  CompetitionStandingRow,
  CompetitionSummary,
  HomeCompetitionCheckInProgress,
} from "@repin/types";
import {
  addZonedDays,
  challengesCopy,
  checkInActivityFromSport,
  checkInHeaderRule,
  checkInJoinHelper,
  checkInTotalDaysLabel,
  checkInWording,
  competitionWindowInclusiveDays,
  formatCompetitionDateRange,
  interpolateCompetitionCopy,
  kindPhrase,
  requestListSubtitle,
  serialCommaNames,
  startOfZonedDay,
  zonedDayDiff,
  zonedParts,
  type CheckInActivity,
} from "@repin/validation";

import { formatCompetitionDay } from "./competitions-form-state";

/** Mirrors `checkInGrid` in theme.ts so this module stays UI-free. */
const GRID = {
  gap: 2,
  gapNarrow: 1.5,
  minCellWidth: 7,
} as const;

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS_LONG = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
] as const;
const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export type CheckInCellState = "done" | "missed" | "today" | "upcoming";

export type CheckInGridLayout = {
  cellWidth: number;
  gap: number;
  rows: number;
  cellsPerRow: number;
};

type CheckInGridGap = number;

export function isCheckInChallenge(row: Pick<CompetitionSummary, "kind" | "metric">) {
  return row.kind === "checkin" || row.metric === "checkin_days";
}

export function checkInLength(row: Pick<CompetitionSummary, "startsAt" | "endsAt" | "timeZone">) {
  if (!row.endsAt) return 1;
  return Math.max(1, competitionWindowInclusiveDays(
    new Date(row.startsAt),
    new Date(row.endsAt),
    row.timeZone,
  ));
}

export function checkInDayNumber(
  row: Pick<CompetitionSummary, "startsAt" | "endsAt" | "timeZone">,
  now: Date,
) {
  const today = startOfZonedDay(now, row.timeZone);
  const start = startOfZonedDay(new Date(row.startsAt), row.timeZone);
  const length = checkInLength(row);
  if (today.getTime() < start.getTime()) return 0;
  const n = zonedDayDiff(start, today, row.timeZone) + 1;
  if (n < 1) return 0;
  if (n > length) return length;
  return n;
}

export function localYmd(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  const month = String(parts.month).padStart(2, "0");
  const day = String(parts.day).padStart(2, "0");
  return `${parts.year}-${month}-${day}`;
}

export function checkInWindowDates(
  row: Pick<CompetitionSummary, "startsAt" | "endsAt" | "timeZone">,
) {
  const length = checkInLength(row);
  const dates: string[] = [];
  for (let index = 0; index < length; index += 1) {
    dates.push(localYmd(addZonedDays(new Date(row.startsAt), index, row.timeZone), row.timeZone));
  }
  return dates;
}

export function checkInGridLayout(rowWidth: number, length: number): CheckInGridLayout {
  const fit = (gap: CheckInGridGap) => (rowWidth - gap * Math.max(0, length - 1)) / Math.max(1, length);
  let gap: CheckInGridGap = GRID.gap;
  let cellWidth = fit(gap);
  if (cellWidth < GRID.minCellWidth) {
    gap = GRID.gapNarrow;
    cellWidth = fit(gap);
  }
  if (cellWidth >= GRID.minCellWidth) {
    return { cellWidth, gap, rows: 1, cellsPerRow: length };
  }
  const cellsPerRow = Math.ceil(length / 2);
  const wrapGap = GRID.gap;
  return {
    cellWidth: (rowWidth - wrapGap * Math.max(0, cellsPerRow - 1)) / Math.max(1, cellsPerRow),
    gap: wrapGap,
    rows: 2,
    cellsPerRow,
  };
}

export function checkInCellState(input: {
  date: string;
  doneDates: ReadonlySet<string>;
  finished: boolean;
  today: string;
}): CheckInCellState {
  if (input.doneDates.has(input.date)) return "done";
  if (input.finished) return "missed";
  if (input.date === input.today) return "today";
  if (input.date > input.today) return "upcoming";
  return "missed";
}

export function orderCheckInStandings(rows: readonly CompetitionStandingRow[]) {
  const viewer = rows.filter((row) => row.isViewer);
  const rest = rows
    .filter((row) => !row.isViewer)
    .slice()
    .sort((left, right) => {
      const byName = left.displayName.localeCompare(right.displayName, undefined, {
        sensitivity: "base",
      });
      if (byName !== 0) return byName;
      return left.userId.localeCompare(right.userId);
    });
  return [...viewer, ...rest];
}

export function formatDayMonD(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return `${WEEKDAYS_SHORT[parts.weekday]}, ${MONTHS_SHORT[parts.month - 1]} ${parts.day}`;
}

export function formatMonD(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return `${MONTHS_SHORT[parts.month - 1]} ${parts.day}`;
}

export function formatSpokenDate(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return `${WEEKDAYS_LONG[parts.weekday]}, ${MONTHS_LONG[parts.month - 1]} ${parts.day}`;
}

export function formatSpokenMonthDay(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return `${MONTHS_LONG[parts.month - 1]} ${parts.day}`;
}

export function yesterdayDate(now: Date, timeZone: string) {
  return addZonedDays(startOfZonedDay(now, timeZone), -1, timeZone);
}

export function zoneAbbrev(timeZone: string, at = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

export function formatCheckInTime(iso: string, timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  }
}

export function formatCheckInDistanceMiles(meters: number | null | undefined) {
  if (meters == null || !Number.isFinite(meters)) return null;
  const miles = meters / 1_609.344;
  const rounded = miles >= 10 ? miles.toFixed(1) : miles.toFixed(1);
  return `${rounded} mi`;
}

export function formatSpokenDistanceMiles(meters: number | null | undefined) {
  if (meters == null || !Number.isFinite(meters)) return null;
  const miles = meters / 1_609.344;
  const shown = miles.toFixed(1);
  return `${shown} mile`;
}

export function checkInActivity(row: Pick<CompetitionSummary, "sportFilter">): CheckInActivity {
  return checkInActivityFromSport(row.sportFilter);
}

export function checkInGoalDays(row: Pick<CompetitionSummary, "goalDays" | "startsAt" | "endsAt" | "timeZone">) {
  return row.goalDays ?? checkInLength(row);
}

export function checkInEveryDay(row: Pick<CompetitionSummary, "goalDays" | "startsAt" | "endsAt" | "timeZone">) {
  return checkInGoalDays(row) >= checkInLength(row);
}

export function checkInDatesLine(row: Pick<CompetitionSummary, "startsAt" | "endsAt" | "timeZone">) {
  if (!row.endsAt) return formatCompetitionDay(new Date(row.startsAt), row.timeZone);
  return formatCompetitionDateRange(new Date(row.startsAt), new Date(row.endsAt), row.timeZone);
}

export function checkInRuleLine(row: CompetitionSummary) {
  return checkInHeaderRule({
    activity: checkInActivity(row),
    dates: checkInDatesLine(row),
    everyDay: checkInEveryDay(row),
    goalDays: checkInGoalDays(row),
    length: checkInLength(row),
  });
}

export function checkInHeaderStatus(row: CompetitionSummary, now: Date) {
  if (row.state === "ended") return challengesCopy["CI-53"];
  if (row.state === "scheduled") {
    return interpolateCompetitionCopy(challengesCopy["CI-21"].starting, {
      date: formatCompetitionDay(new Date(row.startsAt), row.timeZone),
      k: row.membersIn,
      m: row.membersTotal,
    });
  }
  const length = checkInLength(row);
  const day = checkInDayNumber(row, now);
  if (day >= length && row.state !== "settling") {
    return interpolateCompetitionCopy(challengesCopy["CI-21"].last, {
      L: length,
      k: row.membersIn,
      m: row.membersTotal,
    });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-21"].live, {
    d: Math.max(1, day),
    L: length,
    k: row.membersIn,
    m: row.membersTotal,
  });
}

export function checkInListSubtitle(row: CompetitionSummary, now: Date, section: string) {
  const kind = kindPhrase(row.kind === "checkin" ? "checkin" : "timed");
  if (row.viewer.removed) {
    return interpolateCompetitionCopy(challengesCopy["LST-CH-20"], { kind });
  }
  if (section === "requests") {
    return requestListSubtitle(
      kind,
      row.createdByDisplayName?.trim().split(/\s+/)[0] || "Member",
      formatCompetitionDay(new Date(row.startsAt), row.timeZone),
    );
  }
  if (section === "myRequests") {
    if (row.approvalStatus === "declined") {
      return interpolateCompetitionCopy(challengesCopy["LST-CH-10"], { kind });
    }
    if (row.approvalStatus === "expired") {
      return interpolateCompetitionCopy(challengesCopy["LST-CH-11"], { kind });
    }
    return interpolateCompetitionCopy(challengesCopy["LST-CH-09"], {
      kind,
      date: formatCompetitionDay(new Date(row.startsAt), row.timeZone),
    });
  }
  if (section === "starting" || row.state === "scheduled") {
    return interpolateCompetitionCopy(challengesCopy["CI-61"], {
      date: formatCompetitionDay(new Date(row.startsAt), row.timeZone),
      k: row.membersIn,
      m: row.membersTotal,
    });
  }
  if (section === "ended" || row.state === "ended") {
    return interpolateCompetitionCopy(challengesCopy["CI-76"], {
      k: row.goalHitCount ?? 0,
      m: row.membersIn,
    });
  }
  const progress = row.progress;
  const length = progress?.length ?? checkInLength(row);
  const day = progress?.dayNumber ?? checkInDayNumber(row, now);
  const done = progress?.done ?? 0;
  const goal = progress?.goal ?? checkInGoalDays(row);
  return interpolateCompetitionCopy(challengesCopy["CI-60"], {
    d: Math.max(1, day),
    L: length,
    n: done,
    N: goal,
  });
}

export function comingUpCheckInSubtitle(progress: HomeCompetitionCheckInProgress) {
  const template = progress.checkedInToday
    ? challengesCopy["CI-78"].done
    : challengesCopy["CI-78"].open;
  const day = Number.isFinite(progress.dayNumber) ? progress.dayNumber : 1;
  const length = Number.isFinite(progress.length) ? progress.length : 1;
  return interpolateCompetitionCopy(template, {
    d: Math.max(1, day),
    L: length,
  });
}

export function comingUpCheckInEmphasis(progress: HomeCompetitionCheckInProgress) {
  return !progress.checkedInToday;
}

export function personRowStat(row: CompetitionStandingRow) {
  const n = Math.round(row.value ?? 0);
  const goal = row.goalDays ?? n;
  const streak = row.streak ?? 0;
  if (goal > 0 && n >= goal) {
    return interpolateCompetitionCopy(challengesCopy["CI-50"].days, { n });
  }
  if (streak >= 2) {
    return interpolateCompetitionCopy(challengesCopy["CI-42"].streak, { n, N: goal, s: streak });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-42"].days, { n, N: goal });
}

export function personRowHitGoal(row: CompetitionStandingRow) {
  const n = Math.round(row.value ?? 0);
  const goal = row.goalDays ?? 0;
  return goal > 0 && n >= goal;
}

export function personRowAccessibility(row: CompetitionStandingRow) {
  const n = Math.round(row.value ?? 0);
  const goal = row.goalDays ?? n;
  const name = row.isViewer ? "You" : row.displayName;
  if (personRowHitGoal(row)) {
    return interpolateCompetitionCopy(challengesCopy["VO-C5"], { name, n });
  }
  const streak = row.streak ?? 0;
  const streakPart = streak >= 2 ? `${streak}-day streak, ` : "";
  const template = row.checkedInToday ? challengesCopy["VO-C3"].done : challengesCopy["VO-C3"].open;
  return interpolateCompetitionCopy(template, { name, n, N: goal, streakPart });
}

export function yourDaysStat(input: {
  done: number;
  finished: boolean;
  goal: number;
  streak: number;
}) {
  const remaining = Math.max(0, input.goal - input.done);
  if (input.finished) {
    if (input.done >= input.goal && input.goal > 0) {
      return interpolateCompetitionCopy(challengesCopy["CI-45"].finishedHit, {
        n: input.done,
        N: input.goal,
      });
    }
    return interpolateCompetitionCopy(challengesCopy["CI-45"].finished, {
      n: input.done,
      N: input.goal,
    });
  }
  if (input.done >= input.goal && input.goal > 0) {
    return interpolateCompetitionCopy(challengesCopy["CI-45"].goalHit, { n: input.done });
  }
  if (input.streak >= 2) {
    return interpolateCompetitionCopy(challengesCopy["CI-45"].inProgress, {
      n: input.done,
      N: input.goal,
      remaining,
      s: input.streak,
    });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-45"].inProgressNoStreak, {
    n: input.done,
    N: input.goal,
    remaining,
  });
}

export function calendarCellAccessibility(input: {
  date: Date;
  state: CheckInCellState;
  timeZone: string;
}) {
  const spoken = formatSpokenMonthDay(input.date, input.timeZone);
  if (input.state === "done") return interpolateCompetitionCopy(challengesCopy["VO-C4"].done, { date: spoken });
  if (input.state === "missed") return interpolateCompetitionCopy(challengesCopy["VO-C4"].missed, { date: spoken });
  if (input.state === "today") return interpolateCompetitionCopy(challengesCopy["VO-C4"].today, { date: spoken });
  return interpolateCompetitionCopy(challengesCopy["VO-C4"].upcoming, { date: spoken });
}

export function checkInSummaryTitle(k: number, m: number) {
  if (k === 0) return challengesCopy["CI-75"];
  return interpolateCompetitionCopy(challengesCopy["CI-51"], { k, m });
}

export function checkInSummaryBody(input: {
  activity: CheckInActivity;
  goal: number;
  hitNames: string[];
  k: number;
  m: number;
  total: number;
}) {
  const wording = checkInWording(input.activity);
  const totalLabel = checkInTotalDaysLabel(input.total, wording.noun);
  if (input.k === 0) {
    if (input.total <= 0) return "";
    return interpolateCompetitionCopy(challengesCopy["CI-52"].nobody, {
      total: input.total,
      noun: wording.noun,
    }).replace(`${input.total} ${wording.noun} days`, totalLabel);
  }
  if (input.k === input.m) {
    return interpolateCompetitionCopy(challengesCopy["CI-52"].everyone, {
      verb: wording.summaryVerb,
      N: input.goal,
      total: input.total,
      noun: wording.noun,
    }).replace(`${input.total} ${wording.noun} days`, totalLabel);
  }
  return interpolateCompetitionCopy(challengesCopy["CI-52"].some, {
    names: serialCommaNames(input.hitNames),
    verb: wording.summaryVerb,
    N: input.goal,
    total: input.total,
    noun: wording.noun,
  }).replace(`${input.total} ${wording.noun} days`, totalLabel);
}

export function checkInSummaryAccessibility(input: {
  activity: CheckInActivity;
  goal: number;
  hitNames: string[];
  k: number;
  m: number;
}) {
  const wording = checkInWording(input.activity);
  if (input.k === 0) return challengesCopy["CI-75"];
  if (input.k === input.m) {
    return interpolateCompetitionCopy(challengesCopy["VO-C6"].everyone, {
      k: input.k,
      m: input.m,
      verb: wording.summaryVerb,
      N: input.goal,
    });
  }
  return interpolateCompetitionCopy(challengesCopy["VO-C6"].some, {
    k: input.k,
    m: input.m,
    names: serialCommaNames(input.hitNames),
    verb: wording.summaryVerb,
    N: input.goal,
  });
}

export function todayCardEyebrow(now: Date, timeZone: string) {
  return interpolateCompetitionCopy(challengesCopy["CI-22"], {
    DayMonD: formatDayMonD(now, timeZone),
    zone: zoneAbbrev(timeZone, now),
  });
}

export function todayOpenBody(streak: number, dayNumber: number) {
  if (streak >= 2) {
    return interpolateCompetitionCopy(challengesCopy["CI-24"], { s: streak });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-73"], { d: Math.max(1, dayNumber) });
}

export function autoDoneSubtitle(input: {
  activity: CheckInActivity;
  distanceMeters: number | null;
  startedAt: string;
  timeZone: string;
}) {
  const time = formatCheckInTime(input.startedAt, input.timeZone);
  const distance = formatCheckInDistanceMiles(input.distanceMeters);
  const noun = checkInWording(input.activity).noun;
  if (distance) {
    return interpolateCompetitionCopy(challengesCopy["CI-30"], {
      distance,
      activity: noun,
      time,
    });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-30-noDistance"], {
    activity: noun,
    time,
  });
}

export function autoDoneAccessibility(input: {
  activity: CheckInActivity;
  distanceMeters: number | null;
  startedAt: string;
  timeZone: string;
}) {
  const time = formatCheckInTime(input.startedAt, input.timeZone);
  const distance = formatSpokenDistanceMiles(input.distanceMeters);
  const noun = checkInWording(input.activity).noun;
  if (distance) {
    return interpolateCompetitionCopy(challengesCopy["VO-C8"], {
      distance,
      noun,
      time,
    });
  }
  return interpolateCompetitionCopy(challengesCopy["VO-C8-noDistance"], { noun, time });
}

export function tapDoneSubtitle(streak: number) {
  if (streak >= 2) {
    return interpolateCompetitionCopy(challengesCopy["CI-31"].streak, { s: streak });
  }
  return challengesCopy["CI-31"].tap;
}

export function backfillLabel(input: {
  grace: boolean;
  timeZone: string;
  yesterday: Date;
}) {
  if (input.grace) {
    return interpolateCompetitionCopy(challengesCopy["CI-79"], {
      MonD: formatMonD(input.yesterday, input.timeZone),
    });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-33"], {
    DayMonD: formatDayMonD(input.yesterday, input.timeZone),
  });
}

export function backfillAccessibility(input: {
  grace: boolean;
  timeZone: string;
  yesterday: Date;
}) {
  if (input.grace) {
    return interpolateCompetitionCopy(challengesCopy["VO-C7"].last, {
      spoken: formatSpokenMonthDay(input.yesterday, input.timeZone),
    });
  }
  return interpolateCompetitionCopy(challengesCopy["VO-C7"].yesterday, {
    spoken: formatSpokenDate(input.yesterday, input.timeZone),
  });
}

export function backfillToast(yesterday: Date, timeZone: string) {
  return interpolateCompetitionCopy(challengesCopy["CI-71"], {
    DayMonD: formatDayMonD(yesterday, timeZone),
  });
}

export function viewerStanding(detail: CompetitionDetail) {
  return (detail.standings ?? []).find((row) => row.isViewer) ?? null;
}

export function checkInFinishedCounts(detail: CompetitionDetail) {
  const rows = orderCheckInStandings(detail.standings ?? []);
  const goal = checkInGoalDays(detail);
  const hit = rows.filter((row) => Math.round(row.value ?? 0) >= goal && goal > 0);
  const total = rows.reduce((sum, row) => sum + Math.round(row.value ?? 0), 0);
  return {
    goal,
    hitNames: hit.map((row) => row.displayName.trim().split(/\s+/)[0] || row.displayName),
    k: hit.length,
    m: rows.length,
    total,
  };
}

export function showCheckInTodayCard(kind: string) {
  return kind === "live_joined" || kind === "grace";
}

export function showCheckInCrewProgress(kind: string) {
  return kind !== "pending_owner"
    && kind !== "pending_creator"
    && kind !== "declined"
    && kind !== "expired";
}

export function checkInJoinHelperFor(row: CompetitionSummary) {
  return checkInJoinHelper(checkInActivity(row));
}
