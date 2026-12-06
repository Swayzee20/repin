import type {
  CompetitionDetail,
  CompetitionDisplayUnit,
  CompetitionMetric,
  CompetitionSportFilter,
  CompetitionWindow,
} from "@repin/types";
import {
  COMPETITION_OPEN_CAP,
  COMPETITION_TITLE_MAX,
  COMPETITION_WINDOW_MAX_DAYS,
  addZonedDays,
  competitionErrorMessages,
  competitionPeriodLabel,
  competitionPresetEndsAt,
  competitionRuleLine,
  competitionStartDayAllowed,
  competitionTitlePattern,
  competitionWindowInclusiveDays,
  competitionsCopy,
  createCompetitionSchema,
  endOfZonedDay,
  interpolateCompetitionCopy,
  startOfZonedDay,
  zonedLocalToUtc,
  zonedParts,
  type CreateCompetitionInput,
} from "@repin/validation";

export type CompetitionFormMetric = Extract<
  CompetitionMetric,
  "workout_count" | "distance" | "minutes" | "active_days"
>;

export type CompetitionFormRole = "owner" | "member";

export type CompetitionFormDraft = {
  displayUnit: CompetitionDisplayUnit;
  endsAt: Date;
  metric: CompetitionFormMetric;
  minMinutesPerDay: number | null;
  sportFilter: CompetitionSportFilter | null;
  startsAt: Date;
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

export function suggestedCompetitionTitle(draft: CompetitionFormDraft, timeZone: string) {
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
  const endsAt = resolvedCompetitionEndsAt(draft.window, draft.startsAt, draft.endsAt, timeZone);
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

export function emptyCompetitionForm(now: Date, timeZone: string): CompetitionFormDraft {
  const startsAt = defaultCompetitionStart(now, timeZone);
  const endsAt = competitionPresetEndsAt("this_month", startsAt, timeZone);
  const draft: CompetitionFormDraft = {
    displayUnit: "mi",
    endsAt,
    metric: "distance",
    minMinutesPerDay: null,
    sportFilter: "run",
    startsAt,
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
): CompetitionFormDraft {
  const next: CompetitionFormDraft = { ...draft, ...patch };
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
  return {
    displayUnit: detail.displayUnit === "km" || detail.displayUnit === "m" ? detail.displayUnit : "mi",
    endsAt,
    metric,
    minMinutesPerDay: detail.minMinutesPerDay,
    sportFilter: detail.sportFilter,
    startsAt,
    title: detail.title,
    titleDirty: true,
    window: "custom",
  };
}

export function competitionFormPayload(
  draft: CompetitionFormDraft,
  timeZone: string,
): CreateCompetitionInput {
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
  if (!parsed.success) return parsed.error.issues[0]?.message ?? "Check this competition.";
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

