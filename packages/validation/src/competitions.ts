import {
  checkInWhichValues,
  competitionApprovalStatuses,
  competitionDisplayUnits,
  competitionDistanceSports,
  competitionKinds,
  competitionListStates,
  competitionMetrics,
  competitionSportFilters,
  competitionStates,
  competitionWindows,
  type CompetitionDisplayUnit,
  type CompetitionKind,
  type CompetitionMetric,
  type CompetitionSportFilter,
  type CompetitionWindow,
} from "@repin/types";
import { z } from "zod";

import {
  addZonedDays,
  isValidTimeZone,
  monthBounds,
  startOfZonedDay,
  sundayWeekBounds,
  zonedDayDiff,
  zonedLocalToUtc,
  zonedParts,
} from "./calendar";

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

const ianaTimeZoneSchema = z.string().trim().min(1).max(64).superRefine((value, context) => {
  if (!isValidTimeZone(value)) {
    context.addIssue({
      code: "custom",
      message: "Choose a valid time zone",
    });
  }
});

export const competitionKindSchema = z.enum(competitionKinds);
export const competitionMetricSchema = z.enum(competitionMetrics);
export const competitionStateSchema = z.enum(competitionStates);
export const competitionApprovalStatusSchema = z.enum(competitionApprovalStatuses);
export const competitionDisplayUnitSchema = z.enum(competitionDisplayUnits);
export const competitionSportFilterSchema = z.enum(competitionSportFilters);
export const competitionDistanceSportSchema = z.enum(competitionDistanceSports);
export const competitionWindowSchema = z.enum(competitionWindows);

const timedMetrics = ["workout_count", "distance", "minutes", "active_days"] as const;
const raceMetrics = ["distance", "minutes", "workout_count"] as const;
const testMetrics = ["max_reps", "heaviest_single", "fastest_time"] as const;
const checkinMetrics = ["checkin_days"] as const;

export const COMPETITION_TITLE_MAX = 60;
export const COMPETITION_OPEN_CAP = 3;
export const COMPETITION_WINDOW_MAX_DAYS = 31;
export const COMPETITION_REQUEST_LIMIT_DAYS = 7;
export const COMPETITION_REQUEST_LIMIT_COUNT = 3;

/**
 * Create / propose / approve / resend allow timed and check-in.
 * Race and test stay schema-valid but are not enabled.
 */
export function isKindEnabledInP1(kind: CompetitionKind) {
  return kind === "timed" || kind === "checkin";
}

export function metricsForKind(kind: CompetitionKind): readonly CompetitionMetric[] {
  if (kind === "timed") return timedMetrics;
  if (kind === "race") return raceMetrics;
  if (kind === "checkin") return checkinMetrics;
  return testMetrics;
}

export const competitionErrorCodes = [
  "competition_cap_reached",
  "request_pending_exists",
  "request_limit_week",
  "start_in_past",
  "join_closed",
  "already_removed",
  "not_pending",
  "already_settled",
  "kind_not_enabled",
  "distance_sport_required",
  "checkin_not_allowed",
  "checkin_locked",
  "checkin_already_done",
  "checkin_not_joined",
  "checkin_manual_disabled",
] as const;

export type CompetitionErrorCode = (typeof competitionErrorCodes)[number];

export const competitionErrorMessages: Record<CompetitionErrorCode, string> = {
  competition_cap_reached:
    "Your crew has 3 challenges open. You can start another once one ends or is cancelled.",
  request_pending_exists:
    "You already have a request waiting. You can send another once it's decided or withdrawn.",
  request_limit_week:
    "You've sent 3 requests in the last 7 days. You can send another on {day}.",
  start_in_past: "Pick a start that's today or later.",
  join_closed: "Joining closed 24 hours after it started.",
  already_removed: "Your entry was removed. You can't rejoin this challenge.",
  not_pending: "This request is no longer waiting for approval.",
  already_settled: "Results are frozen, so this can't be changed.",
  kind_not_enabled: "Races and tests aren't available yet.",
  distance_sport_required: "Distance challenges need a sport.",
  checkin_not_allowed: "You can't check in right now.",
  checkin_locked: "That day is locked.",
  checkin_already_done: "You're already checked in for that day.",
  checkin_not_joined: "Join this challenge to check in.",
  checkin_manual_disabled: "This one counts logged runs only.",
};

export const createCompetitionSchema = z
  .object({
    title: z.string().trim().min(1).max(COMPETITION_TITLE_MAX),
    kind: competitionKindSchema,
    metric: competitionMetricSchema,
    sportFilter: competitionSportFilterSchema.nullable().optional(),
    displayUnit: competitionDisplayUnitSchema.nullable().optional(),
    minMinutesPerDay: z.number().int().positive().nullable().optional(),
    goalDays: z.number().int().min(1).max(COMPETITION_WINDOW_MAX_DAYS).nullable().optional(),
    autoCredit: z.boolean().optional(),
    allowManual: z.boolean().optional(),
    targetValue: z.number().positive().nullable().optional(),
    movementId: z.uuid().nullable().optional(),
    movementName: z.string().trim().min(1).max(80).nullable().optional(),
    prKey: z.string().trim().min(1).max(80).nullable().optional(),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime().nullable().optional(),
    timeZone: ianaTimeZoneSchema,
  })
  .strict()
  .superRefine((value, context) => {
    const allowed = metricsForKind(value.kind);
    if (!allowed.includes(value.metric)) {
      context.addIssue({
        code: "custom",
        message: "That metric doesn't match this challenge type",
        path: ["metric"],
      });
    }
    if (value.metric === "distance") {
      if (!value.sportFilter || !competitionDistanceSports.includes(
        value.sportFilter as (typeof competitionDistanceSports)[number],
      )) {
        context.addIssue({
          code: "custom",
          message: competitionErrorMessages.distance_sport_required,
          path: ["sportFilter"],
        });
      }
      const unit = value.displayUnit ?? "mi";
      if (unit !== "mi" && unit !== "km" && unit !== "m") {
        context.addIssue({
          code: "custom",
          message: "Choose miles, kilometers, or meters",
          path: ["displayUnit"],
        });
      }
    }
    if (value.minMinutesPerDay != null && value.metric !== "active_days") {
      context.addIssue({
        code: "custom",
        message: "A daily minimum is only for active-day challenges",
        path: ["minMinutesPerDay"],
      });
    }
    if (value.kind === "race") {
      if (value.targetValue == null) {
        context.addIssue({
          code: "custom",
          message: "Races need a target",
          path: ["targetValue"],
        });
      }
    } else if (value.kind === "timed" || value.kind === "test" || value.kind === "checkin") {
      if (!value.endsAt) {
        context.addIssue({
          code: "custom",
          message: "Pick an end date",
          path: ["endsAt"],
        });
      } else {
        const days = competitionWindowInclusiveDays(
          new Date(value.startsAt),
          new Date(value.endsAt),
          value.timeZone,
        );
        if (days < 1 || days > COMPETITION_WINDOW_MAX_DAYS) {
          context.addIssue({
            code: "custom",
            message: "Windows are 1 to 31 days",
            path: ["endsAt"],
          });
        }
        if (value.kind === "checkin") {
          if (value.goalDays == null) {
            context.addIssue({
              code: "custom",
              message: "Check-in challenges need a goal of 1 to 31 days",
              path: ["goalDays"],
            });
          } else if (value.goalDays > days) {
            context.addIssue({
              code: "custom",
              message: "Goal days can't be longer than the window",
              path: ["goalDays"],
            });
          }
        }
      }
    }
    if (value.kind !== "checkin") {
      if (value.goalDays != null) {
        context.addIssue({
          code: "custom",
          message: "Goal days are only for check-in challenges",
          path: ["goalDays"],
        });
      }
      if (value.autoCredit != null) {
        context.addIssue({
          code: "custom",
          message: "Auto-credit is only for check-in challenges",
          path: ["autoCredit"],
        });
      }
      if (value.allowManual != null) {
        context.addIssue({
          code: "custom",
          message: "Manual check-in is only for check-in challenges",
          path: ["allowManual"],
        });
      }
    }
  });

export const checkInRequestSchema = z
  .object({
    which: z.enum(checkInWhichValues),
  })
  .strict();

export type CheckInRequestInput = z.infer<typeof checkInRequestSchema>;

export const editPendingCompetitionSchema = createCompetitionSchema;

export const editApprovedCompetitionSchema = z
  .object({
    title: z.string().trim().min(1).max(COMPETITION_TITLE_MAX),
  })
  .strict();

export function editCompetitionSchema(approvalStatus: "pending" | "approved") {
  return approvalStatus === "pending"
    ? editPendingCompetitionSchema
    : editApprovedCompetitionSchema;
}

export const listCompetitionsQuerySchema = z
  .object({
    state: z.enum(competitionListStates),
    timeZone: ianaTimeZoneSchema,
  })
  .strict();

export type CreateCompetitionInput = z.infer<typeof createCompetitionSchema>;

/** True when the start calendar day is today or later in the competition time zone. */
export function competitionStartDayAllowed(startsAt: Date, now: Date, timeZone: string) {
  return startOfZonedDay(startsAt, timeZone).getTime()
    >= startOfZonedDay(now, timeZone).getTime();
}

/** True once the start calendar day is over in the competition time zone. */
export function competitionStartDayHasPassed(startsAt: Date, now: Date, timeZone: string) {
  return startOfZonedDay(now, timeZone).getTime()
    > startOfZonedDay(startsAt, timeZone).getTime();
}

/** @deprecated Use competitionStartDayAllowed. Kept as a day-granularity alias. */
export function competitionStartIsFuture(startsAt: Date, now: Date, timeZone: string) {
  return competitionStartDayAllowed(startsAt, now, timeZone);
}

export function parseCreateCompetition(input: unknown, now: Date) {
  const parsed = createCompetitionSchema.safeParse(input);
  if (!parsed.success) return parsed;
  if (!competitionStartDayAllowed(new Date(parsed.data.startsAt), now, parsed.data.timeZone)) {
    return {
      success: false as const,
      error: {
        issues: [{
          code: "custom" as const,
          message: competitionErrorMessages.start_in_past,
          path: ["startsAt"],
        }],
      },
    };
  }
  return parsed;
}

export function competitionWindowInclusiveDays(
  startsAt: Date,
  endsAt: Date,
  timeZone: string,
) {
  const startDay = startOfZonedDay(startsAt, timeZone);
  const endDay = startOfZonedDay(endsAt, timeZone);
  return zonedDayDiff(startDay, endDay, timeZone) + 1;
}

export function endOfZonedDay(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return zonedLocalToUtc(parts.year, parts.month, parts.day, 23, 59, 59, timeZone);
}

export function competitionPresetEndsAt(
  preset: Exclude<CompetitionWindow, "custom">,
  startsAt: Date,
  timeZone: string,
) {
  if (preset === "this_week") {
    const { weekEnd } = sundayWeekBounds(startsAt, timeZone);
    return endOfZonedDay(addZonedDays(weekEnd, -1, timeZone), timeZone);
  }
  const { monthEnd } = monthBounds(startsAt, timeZone);
  return endOfZonedDay(addZonedDays(monthEnd, -1, timeZone), timeZone);
}

export type CompetitionCountdown =
  | { kind: "days"; n: number }
  | { kind: "one_day" }
  | { kind: "today" }
  | { kind: "grace"; msLeft: number };

const GRACE_MS = 24 * 60 * 60 * 1_000;

export function competitionCountdown(input: {
  now: Date;
  endsAt: Date;
  timeZone: string;
}): CompetitionCountdown {
  if (input.now.getTime() >= input.endsAt.getTime()) {
    return {
      kind: "grace",
      msLeft: Math.max(0, input.endsAt.getTime() + GRACE_MS - input.now.getTime()),
    };
  }
  const remaining = zonedDayDiff(
    startOfZonedDay(input.now, input.timeZone),
    startOfZonedDay(input.endsAt, input.timeZone),
    input.timeZone,
  );
  if (remaining <= 0) return { kind: "today" };
  if (remaining === 1) return { kind: "one_day" };
  return { kind: "days", n: remaining };
}

export function nextRequestAllowedDay(input: {
  requestTimes: Date[];
  now: Date;
  timeZone: string;
}): Date | null {
  const rollingMs = COMPETITION_REQUEST_LIMIT_DAYS * 24 * 60 * 60 * 1_000;
  const recent = input.requestTimes
    .filter((time) => time.getTime() <= input.now.getTime())
    .sort((left, right) => right.getTime() - left.getTime());
  const third = recent[COMPETITION_REQUEST_LIMIT_COUNT - 1];
  if (!third) return null;
  const freesAt = new Date(third.getTime() + rollingMs);
  if (freesAt.getTime() <= input.now.getTime()) return null;
  return startOfZonedDay(freesAt, input.timeZone);
}

function sportLabel(sport: CompetitionSportFilter | null | undefined) {
  if (!sport) return null;
  if (sport === "run_walk") return "run + walk";
  return sport.replaceAll("_", " ");
}

function distanceUnitWord(unit: CompetitionDisplayUnit | null | undefined) {
  if (unit === "km") return "km";
  if (unit === "m") return "meters";
  return "miles";
}

function distanceSportVerb(sport: CompetitionSportFilter | null | undefined) {
  if (sport === "walk") return "walked";
  if (sport === "cycling") return "cycled";
  if (sport === "run_walk") return "run or walked";
  return "run";
}

export function formatCompetitionDateRange(
  startsAt: Date,
  endsAt: Date,
  timeZone: string,
) {
  const start = zonedParts(startsAt, timeZone);
  const end = zonedParts(endsAt, timeZone);
  const startMonth = MONTH_SHORT[start.month - 1];
  const endMonth = MONTH_SHORT[end.month - 1];
  if (start.year === end.year && start.month === end.month) {
    if (start.day === end.day) return `${startMonth} ${start.day}`;
    return `${startMonth} ${start.day}–${end.day}`;
  }
  if (start.year === end.year) {
    return `${startMonth} ${start.day}–${endMonth} ${end.day}`;
  }
  return `${startMonth} ${start.day}, ${start.year}–${endMonth} ${end.day}, ${end.year}`;
}

export function competitionPeriodLabel(input: {
  window: CompetitionWindow;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
}) {
  if (input.window === "this_week") return "this week";
  if (input.window === "this_month") {
    return MONTH_SHORT[zonedParts(input.startsAt, input.timeZone).month - 1];
  }
  return formatCompetitionDateRange(input.startsAt, input.endsAt, input.timeZone);
}

export function competitionTitlePattern(input: {
  metric: CompetitionMetric;
  sportFilter?: CompetitionSportFilter | null;
  displayUnit?: CompetitionDisplayUnit | null;
  window: CompetitionWindow;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
}) {
  const period = competitionPeriodLabel(input);
  if (input.metric === "distance") {
    return `Most ${distanceUnitWord(input.displayUnit)} · ${period}`;
  }
  if (input.metric === "minutes") return `Most minutes · ${period}`;
  if (input.metric === "active_days") return `Most active days · ${period}`;
  const sport = sportLabel(input.sportFilter);
  if (sport) return `Most ${sport} workouts · ${period}`;
  return `Most workouts · ${period}`;
}

export function competitionRuleLine(input: {
  metric: CompetitionMetric;
  sportFilter?: CompetitionSportFilter | null;
  displayUnit?: CompetitionDisplayUnit | null;
  minMinutesPerDay?: number | null;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
}) {
  const range = formatCompetitionDateRange(input.startsAt, input.endsAt, input.timeZone);
  if (input.metric === "distance") {
    return `Most ${distanceUnitWord(input.displayUnit)} ${distanceSportVerb(input.sportFilter)} · ${range}`;
  }
  if (input.metric === "minutes") return `Most minutes · ${range}`;
  if (input.metric === "active_days") {
    if (input.minMinutesPerDay) {
      return `Most active days · ${input.minMinutesPerDay}+ min · ${range}`;
    }
    return `Most active days · ${range}`;
  }
  const sport = sportLabel(input.sportFilter);
  if (sport) return `Most ${sport} workouts · ${range}`;
  return `Most workouts · ${range}`;
}
