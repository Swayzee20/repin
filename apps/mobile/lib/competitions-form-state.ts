import type {
  CompetitionDetail,
  CompetitionDisplayUnit,
  CompetitionKind,
  CompetitionMetric,
  CompetitionSportFilter,
  CompetitionWindow,
} from "@repin/types";
import {
  COMPETITION_OPEN_CAP,
  COMPETITION_TITLE_MAX,
  COMPETITION_WINDOW_MAX_DAYS,
  addZonedDays,
  challengesCopy,
  checkInActivityFromSport,
  competitionErrorMessages,
  competitionPeriodLabel,
  competitionPresetEndsAt,
  competitionRuleLine,
  competitionStartDayAllowed,
  competitionTitlePattern,
  competitionWindowInclusiveDays,
  competitionsCopy,
  createCompetitionSchema,
  defaultCheckInGoalDays,
  endOfZonedDay,
  formatCompetitionDateRange,
  interpolateCompetitionCopy,
  startOfZonedDay,
  suggestedCheckInTitle,
  zonedLocalToUtc,
  zonedParts,
  type CheckInActivity,
  type CheckInLength,
  type CreateCompetitionInput,
} from "@repin/validation";

export type CompetitionFormMetric = Extract<
  CompetitionMetric,
  "workout_count" | "distance" | "minutes" | "active_days"
>;

export type CompetitionFormKind = Extract<CompetitionKind, "timed" | "checkin">;

export type CompetitionFormRole = "owner" | "member";

export type CompetitionFormDraft = {
  allowManual: boolean;
  checkInActivity: CheckInActivity;
  checkInEveryDay: boolean;
  checkInGoalDays: number;
  checkInLength: CheckInLength;
  displayUnit: CompetitionDisplayUnit;
  endsAt: Date;
  kind: CompetitionFormKind;
  metric: CompetitionFormMetric;
  minMinutesPerDay: number | null;
  sportFilter: CompetitionSportFilter | null;
  startsAt: Date;
  startsDirty: boolean;
  title: string;
  titleDirty: boolean;
  window: CompetitionWindow;
};

export type CompetitionFormLimits = {
  nextRequestAllowedDay: string | null;
  openCount: number;
  pendingCount: number;
};

export const competitionTypeTiles: { label: string; value: CompetitionFormMetric }[] = [
  { label: "Workouts", value: "workout_count" },
  { label: "Distance", value: "distance" },
  { label: "Minutes", value: "minutes" },
  { label: "Days", value: "active_days" },
];

export const competitionDistanceSports: { label: string; value: CompetitionSportFilter }[] = [
  { label: "Run", value: "run" },
  { label: "Walk", value: "walk" },
  { label: "Cycling", value: "cycling" },
  { label: "Run+Walk", value: "run_walk" },
];

export const competitionWorkoutSports: { label: string; value: CompetitionSportFilter | null }[] = [
  { label: "Any", value: null },
  ...competitionDistanceSports,
];

export const competitionUnitTiles: { label: string; value: CompetitionDisplayUnit }[] = [
  { label: "mi", value: "mi" },
  { label: "km", value: "km" },
  { label: "m", value: "m" },
];

export const competitionWindowTiles: { label: string; value: CompetitionWindow }[] = [
  { label: "This week", value: "this_week" },
  { label: "This month", value: "this_month" },
  { label: "Custom", value: "custom" },
];

export function defaultCompetitionStart(now: Date, timeZone: string) {
  return addZonedDays(startOfZonedDay(now, timeZone), 1, timeZone);
}

export function minCompetitionStart(now: Date, timeZone: string) {
  return startOfZonedDay(now, timeZone);
}

/** Device-local Date whose Y/M/D matches the competition zone's calendar day. */
export function calendarDateForZonedDay(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return new Date(parts.year, parts.month - 1, parts.day);
}

export function startDateFromCalendarValue(value: Date, timeZone: string) {
  return zonedLocalToUtc(
    value.getFullYear(),
    value.getMonth() + 1,
    value.getDate(),
    0,
    0,
    0,
    timeZone,
  );
}

export function endDateFromCalendarValue(value: Date, timeZone: string) {
  return zonedLocalToUtc(
    value.getFullYear(),
    value.getMonth() + 1,
    value.getDate(),
    23,
    59,
    59,
    timeZone,
  );
}

export function resolvedCompetitionEndsAt(
  window: CompetitionWindow,
  startsAt: Date,
  customEndsAt: Date,
  timeZone: string,
) {
  if (window === "custom") return customEndsAt;
  return competitionPresetEndsAt(window, startsAt, timeZone);
}

export function maxCustomEndDate(startsAt: Date, timeZone: string) {
  return endOfZonedDay(
    addZonedDays(startsAt, COMPETITION_WINDOW_MAX_DAYS - 1, timeZone),
    timeZone,
  );
}

export const checkInActivityTiles: { label: string; value: CheckInActivity }[] = [
  { label: challengesCopy["CI-01a"], value: "run" },
  { label: challengesCopy["CI-01b"], value: "walk" },
  { label: challengesCopy["CI-01c"], value: "cycling" },
  { label: challengesCopy["CI-01d"], value: "any" },
];

export const checkInLengthTiles: { label: string; value: CheckInLength }[] = [
  { label: challengesCopy["CI-02a"], value: 7 },
  { label: challengesCopy["CI-02b"], value: 14 },
  { label: challengesCopy["CI-02c"], value: 30 },
];

export function checkInEndsAt(startsAt: Date, length: CheckInLength, timeZone: string) {
  return endOfZonedDay(addZonedDays(startsAt, length - 1, timeZone), timeZone);
}

export function suggestedCompetitionTitle(draft: CompetitionFormDraft, timeZone: string) {
  if (draft.kind === "checkin") {
    return suggestedCheckInTitle(draft.checkInLength, draft.checkInActivity);
  }
  const endsAt = resolvedCompetitionEndsAt(draft.window, draft.startsAt, draft.endsAt, timeZone);
  return competitionTitlePattern({
    displayUnit: draft.displayUnit,
    endsAt,
    metric: draft.metric,
    sportFilter: draft.metric === "workout_count" ? draft.sportFilter : draft.sportFilter,
    startsAt: draft.startsAt,
    timeZone,
    window: draft.window,
  });
}

export function competitionFormRuleLine(draft: CompetitionFormDraft, timeZone: string) {
  const endsAt = draft.kind === "checkin"
    ? checkInEndsAt(draft.startsAt, draft.checkInLength, timeZone)
    : resolvedCompetitionEndsAt(draft.window, draft.startsAt, draft.endsAt, timeZone);
  return competitionRuleLine({
    displayUnit: draft.displayUnit,
    endsAt,
    metric: draft.metric,
    minMinutesPerDay: draft.metric === "active_days" ? draft.minMinutesPerDay : null,
    sportFilter: draft.sportFilter,
    startsAt: draft.startsAt,
    timeZone,
  });
}

export function competitionFormRuleCore(draft: CompetitionFormDraft, timeZone: string) {
  const endsAt = draft.kind === "checkin"
    ? checkInEndsAt(draft.startsAt, draft.checkInLength, timeZone)
    : resolvedCompetitionEndsAt(draft.window, draft.startsAt, draft.endsAt, timeZone);
  const range = formatCompetitionDateRange(draft.startsAt, endsAt, timeZone);
  const full = competitionFormRuleLine(draft, timeZone);
  return full.endsWith(` · ${range}`) ? full.slice(0, -(range.length + 3)) : full;
}

export function competitionFormDates(draft: CompetitionFormDraft, timeZone: string) {
  const endsAt = draft.kind === "checkin"
    ? checkInEndsAt(draft.startsAt, draft.checkInLength, timeZone)
    : resolvedCompetitionEndsAt(draft.window, draft.startsAt, draft.endsAt, timeZone);
  return formatCompetitionDateRange(draft.startsAt, endsAt, timeZone);
}

export function emptyCompetitionForm(now: Date, timeZone: string): CompetitionFormDraft {
  const startsAt = defaultCompetitionStart(now, timeZone);
  const endsAt = competitionPresetEndsAt("this_month", startsAt, timeZone);
  const draft: CompetitionFormDraft = {
    allowManual: true,
    checkInActivity: "run",
    checkInEveryDay: false,
    checkInGoalDays: defaultCheckInGoalDays(30),
    checkInLength: 30,
    displayUnit: "mi",
    endsAt,
    kind: "timed",
    metric: "distance",
    minMinutesPerDay: null,
    sportFilter: "run",
    startsAt,
    startsDirty: false,
    title: "",
    titleDirty: false,
    window: "this_month",
  };
  return { ...draft, title: suggestedCompetitionTitle(draft, timeZone) };
}

export function applyCompetitionFormChange(
  draft: CompetitionFormDraft,
  patch: Partial<CompetitionFormDraft>,
  timeZone: string,
  now = new Date(),
): CompetitionFormDraft {
  const next: CompetitionFormDraft = { ...draft, ...patch };
  if (patch.kind && patch.kind !== draft.kind) {
    if (!next.startsDirty) next.startsAt = defaultCompetitionStart(now, timeZone);
    if (!next.titleDirty) next.title = "";
    if (next.kind === "checkin") {
      next.checkInActivity = "run";
      next.checkInLength = 30;
      next.checkInEveryDay = false;
      next.checkInGoalDays = defaultCheckInGoalDays(30);
      next.allowManual = true;
    } else {
      next.metric = "distance";
      next.sportFilter = "run";
      next.window = "this_month";
      next.displayUnit = "mi";
      next.minMinutesPerDay = null;
    }
  }
  if (next.kind === "checkin") {
    if (patch.checkInLength && patch.checkInLength !== draft.checkInLength && !next.checkInEveryDay) {
      next.checkInGoalDays = defaultCheckInGoalDays(next.checkInLength);
    }
    if (next.checkInEveryDay) next.checkInGoalDays = next.checkInLength;
    const maxGoal = Math.max(1, next.checkInLength - (next.checkInEveryDay ? 0 : 1));
    if (next.checkInGoalDays < 1) next.checkInGoalDays = 1;
    if (next.checkInGoalDays > maxGoal) next.checkInGoalDays = maxGoal;
    if (!next.checkInEveryDay && next.checkInGoalDays >= next.checkInLength) {
      next.checkInGoalDays = defaultCheckInGoalDays(next.checkInLength);
    }
    next.endsAt = checkInEndsAt(next.startsAt, next.checkInLength, timeZone);
  } else {
    if (next.metric === "distance" && (next.sportFilter == null || next.sportFilter === "strength_training")) {
      next.sportFilter = "run";
    }
    if (next.metric === "minutes" || next.metric === "active_days") {
      next.sportFilter = null;
    }
    if (next.metric !== "active_days") next.minMinutesPerDay = null;
    if (next.window !== "custom") {
      next.endsAt = competitionPresetEndsAt(next.window, next.startsAt, timeZone);
    } else {
      const max = maxCustomEndDate(next.startsAt, timeZone);
      if (next.endsAt.getTime() > max.getTime()) next.endsAt = max;
      if (next.endsAt.getTime() < next.startsAt.getTime()) {
        next.endsAt = endOfZonedDay(next.startsAt, timeZone);
      }
    }
  }
  if (!next.titleDirty) next.title = suggestedCompetitionTitle(next, timeZone);
  return next;
}

export function draftFromCompetition(detail: CompetitionDetail, timeZone: string): CompetitionFormDraft {
  const startsAt = new Date(detail.startsAt);
  const endsAt = detail.endsAt ? new Date(detail.endsAt) : competitionPresetEndsAt("this_month", startsAt, timeZone);
  const metric: CompetitionFormMetric = (
    ["workout_count", "distance", "minutes", "active_days"] as const
  ).includes(detail.metric as CompetitionFormMetric)
    ? detail.metric as CompetitionFormMetric
    : "distance";
  const lengthDays = competitionWindowInclusiveDays(startsAt, endsAt, timeZone);
  const checkInLength: CheckInLength = lengthDays <= 7 ? 7 : lengthDays <= 14 ? 14 : 30;
  const goal = detail.goalDays ?? defaultCheckInGoalDays(checkInLength);
  return {
    allowManual: detail.allowManual !== false,
    checkInActivity: checkInActivityFromSport(detail.sportFilter),
    checkInEveryDay: goal >= checkInLength,
    checkInGoalDays: goal,
    checkInLength,
    displayUnit: detail.displayUnit === "km" || detail.displayUnit === "m" ? detail.displayUnit : "mi",
    endsAt,
    kind: detail.kind === "checkin" ? "checkin" : "timed",
    metric,
    minMinutesPerDay: detail.minMinutesPerDay,
    sportFilter: detail.sportFilter,
    startsAt,
    startsDirty: true,
    title: detail.title,
    titleDirty: true,
    window: "custom",
  };
}

export function competitionFormPayload(
  draft: CompetitionFormDraft,
  timeZone: string,
): CreateCompetitionInput {
  if (draft.kind === "checkin") {
    const endsAt = checkInEndsAt(draft.startsAt, draft.checkInLength, timeZone);
    const sportFilter = draft.checkInActivity === "any" ? null : draft.checkInActivity;
    return {
      allowManual: draft.allowManual,
      autoCredit: true,
      endsAt: endsAt.toISOString(),
      goalDays: draft.checkInEveryDay ? draft.checkInLength : draft.checkInGoalDays,
      kind: "checkin",
      metric: "checkin_days",
      sportFilter,
      startsAt: draft.startsAt.toISOString(),
      timeZone,
      title: draft.title.trim().slice(0, COMPETITION_TITLE_MAX),
    };
  }
  const endsAt = resolvedCompetitionEndsAt(draft.window, draft.startsAt, draft.endsAt, timeZone);
  return {
    displayUnit: draft.metric === "distance" ? draft.displayUnit : null,
    endsAt: endsAt.toISOString(),
    kind: "timed",
    metric: draft.metric,
    minMinutesPerDay: draft.metric === "active_days" ? draft.minMinutesPerDay : null,
    sportFilter: draft.metric === "minutes" || draft.metric === "active_days" ? null : draft.sportFilter,
    startsAt: draft.startsAt.toISOString(),
    timeZone,
    title: draft.title.trim().slice(0, COMPETITION_TITLE_MAX),
  };
}

export function validateCompetitionForm(draft: CompetitionFormDraft, timeZone: string, now: Date) {
  const payload = competitionFormPayload(draft, timeZone);
  const parsed = createCompetitionSchema.safeParse(payload);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? "Check this challenge.";
  if (!competitionStartDayAllowed(new Date(payload.startsAt), now, timeZone)) {
    return competitionErrorMessages.start_in_past;
  }
  return null;
}

export function showsSportField(metric: CompetitionFormMetric) {
  return metric === "distance" || metric === "workout_count";
}

export function sportFieldOptional(metric: CompetitionFormMetric) {
  return metric === "workout_count";
}

export function showsUnitField(metric: CompetitionFormMetric) {
  return metric === "distance";
}

export function showsDailyMinimum(metric: CompetitionFormMetric) {
  return metric === "active_days";
}

export function showsCustomEnds(window: CompetitionWindow) {
  return window === "custom";
}

export type CompetitionFormNotice =
  | { kind: "owner" }
  | { kind: "member"; owner: string }
  | { kind: "pending" }
  | { kind: "week"; day: string }
  | { kind: "cap" };

export function competitionFormNotice(input: {
  limits: CompetitionFormLimits;
  ownerFirstName: string;
  role: CompetitionFormRole;
}): CompetitionFormNotice {
  if (input.role === "member" && input.limits.pendingCount >= 1) return { kind: "pending" };
  if (input.role === "member" && input.limits.nextRequestAllowedDay) {
    return { kind: "week", day: input.limits.nextRequestAllowedDay };
  }
  if (input.role === "owner" && input.limits.openCount >= COMPETITION_OPEN_CAP) return { kind: "cap" };
  if (input.role === "owner") return { kind: "owner" };
  return { kind: "member", owner: input.ownerFirstName };
}

export function competitionFormSubmitDisabled(input: {
  limits: CompetitionFormLimits;
  role: CompetitionFormRole;
}) {
  if (input.role === "member" && input.limits.pendingCount >= 1) return true;
  if (input.role === "member" && input.limits.nextRequestAllowedDay) return true;
  if (input.role === "owner" && input.limits.openCount >= COMPETITION_OPEN_CAP) return true;
  return false;
}

export function formatCompetitionDay(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[parts.month - 1]} ${parts.day}`;
}

export function formatStartsValue(date: Date, now: Date, timeZone: string, zoneAbbrev: string) {
  const start = startOfZonedDay(date, timeZone);
  const today = startOfZonedDay(now, timeZone);
  const tomorrow = defaultCompetitionStart(now, timeZone);
  if (start.getTime() === today.getTime()) {
    return interpolateCompetitionCopy(competitionsCopy["FRM-13-today"], { zone: zoneAbbrev });
  }
  if (start.getTime() === tomorrow.getTime()) {
    return interpolateCompetitionCopy(competitionsCopy["FRM-13"], { zone: zoneAbbrev });
  }
  return `${formatCompetitionDay(date, timeZone)}, 12:00 AM ${zoneAbbrev}`;
}

export function formatEndsValue(date: Date, timeZone: string, zoneAbbrev: string) {
  return `${formatCompetitionDay(date, timeZone)}, 11:59 PM ${zoneAbbrev}`;
}

export function zoneAbbreviation(timeZone: string, at = new Date()) {
  try {
    const name = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value;
    return name ?? timeZone;
  } catch {
    return timeZone;
  }
}

export function periodForDraft(draft: CompetitionFormDraft, timeZone: string) {
  const endsAt = resolvedCompetitionEndsAt(draft.window, draft.startsAt, draft.endsAt, timeZone);
  return competitionPeriodLabel({
    endsAt,
    startsAt: draft.startsAt,
    timeZone,
    window: draft.window,
  });
}

export function inclusiveWindowDays(draft: CompetitionFormDraft, timeZone: string) {
  const endsAt = resolvedCompetitionEndsAt(draft.window, draft.startsAt, draft.endsAt, timeZone);
  return competitionWindowInclusiveDays(draft.startsAt, endsAt, timeZone);
}

