import { z } from "zod";

import {
  communityReactionTypes,
  contentReportReasons,
  contentReportTargetTypes,
  runWorkoutSubtypes,
  workoutDistanceUnits,
  workoutMetricTypes,
  workoutSessionSegmentTypes,
  workoutTypes,
} from "@repin/types";

import { isValidTimeZone } from "./calendar";
import { COMMUNITY_FEED_CLIENT_VERSION } from "./general-posts";
import {
  canonicalWorkoutFormatSchema,
  durationMinutesFromFormat,
  formatToColumns,
  normalizeFormat,
  workoutFormatSchema,
} from "./workout-format";
import {
  isWorkoutOccurredAtAllowed,
  workoutOccurredAtFutureIssue,
  WORKOUT_OCCURRED_AT_FUTURE_MESSAGE,
} from "./workout-occurred-at";

export {
  amrapFormatSchema,
  columnsToFormat,
  durationMinutesFromFormat,
  emomFormatSchema,
  emptyFormatColumns,
  formatToColumns,
  forTimeFormatSchema,
  requiresUpdatedClient,
  roundsFormatSchema,
  workoutFormatSchema,
} from "./workout-format";

export {
  WORKOUT_OCCURRED_AT_CLOCK_SKEW_MS,
  WORKOUT_OCCURRED_AT_FUTURE_MESSAGE,
  WORKOUT_OCCURRED_AT_LATEST_ZONE,
  isoDatetimeOffsetMinutesEastOfUtc,
  isWorkoutOccurredAtAllowed,
  workoutOccurredAtFutureIssue,
} from "./workout-occurred-at";

export {
  addCalendarDays,
  addZonedDays,
  exclusiveDeadlineAtEndOfLocalDay,
  exclusiveDeadlineFromInput,
  formatZonedYmd,
  inclusiveCalendarDate,
  inclusiveCalendarYmd,
  isValidTimeZone,
  monthBounds,
  startOfZonedDay,
  sundayWeekBounds,
  sundayWeekBoundsFromOffset,
  zonedDayDiff,
  zonedLocalToUtc,
  zonedParts,
  type ZonedParts,
} from "./calendar";

export {
  crewAlertAllowed,
  crewAlertTypes,
  crewCopy,
  crewMarkLetters,
  crewMarkTiles,
  crewNotificationPrefsSchema,
  crewPagePermissions,
  crewPageQuerySchema,
  crewPhotoPathPattern,
  crewSundayWeekBounds,
  defaultCrewNotificationPrefs,
  firstNameForToast,
  formatCreatedLabel,
  formatMemberCount,
  formatWorkoutsThisWeek,
  isCrewPhotoPathForGroup,
  isInSundayWeek,
  notificationSummary,
  resolveCrewNotificationPrefs,
  transferCrewSchema,
  updateCrewSchema,
  type CrewAlertType,
  type CrewNotificationPrefs,
} from "./crew";

export {
  answerPrPromptsSchema,
  personalRecordKindSchema,
  prKeySchema,
  restorePrBadgesSchema,
  shareSessionPrsSchema,
} from "./pr";

export {
  dashboardDistanceSports,
  dashboardDistanceUnits,
  dashboardHistoryDefaultLimit,
  dashboardHistoryMaxLimit,
  dashboardPeriodBounds,
  dashboardPreviewLimit,
  dashboardSportFilterOptions,
  dashboardSportLabel,
  dashboardSportSchema,
  decodeWorkoutCursor,
  encodeWorkoutCursor,
  formatDashboardDistance,
  formatMonthRangeLabel,
  formatPerformedDateGroup,
  formatPerformedDateTime,
  formatRecordedDuration,
  formatTotalsDistance,
  formatTotalsTime,
  formatWeekRangeLabel,
  homeLocalBounds,
  identityThisWeekLabel,
  inclusiveDateRangeBounds,
  ianaTimeZoneQuerySchema,
  isDashboardDistanceSport,
  metersFromLoggedDistance,
  metersToDashboardUnit,
  personalRecordsQuerySchema,
  personalWorkoutListQuerySchema,
  profileDashboardCopy,
  timeZoneDisplayName,
  totalsCoverageLine,
  totalsEmptyLabel,
  totalsHelpParagraphs,
  workoutStatsQuerySchema,
  type DashboardDistanceUnit,
  type TotalsCoverageInput,
  type WorkoutListCursor,
} from "./profile-dashboard";

export {
  CREW_ACTIVITY_DAYS,
  CREW_ACTIVITY_LIMIT,
  ENTRY_ROW_DIVIDER_INSET,
  ENTRY_ROW_HALF_INSET,
  ENTRY_ROW_HEIGHT,
  ENTRY_ROW_PAIR_GAP,
  HIGHLIGHT_BADGE_LIMIT,
  HIGHLIGHT_CONSISTENT_DAYS,
  HIGHLIGHT_HOME_WEEKLY_LIMIT,
  HIGHLIGHT_WEEKLY_MIN,
  LATEST_COMMENT_PREVIEW_MAX,
  REACTION_EMOJI_SIZE,
  REACTION_HIT,
  REACTION_PILLS_GAP,
  REACTION_PILL_HEIGHT,
  REACTION_PILL_INNER_GAP,
  REACTION_PILL_ONE_DIGIT_WIDTH,
  REACTION_PILL_PAD_X,
  REACTION_PILL_TWO_DIGIT_WIDTH,
  REACTION_PILL_ZERO_WIDTH,
  REACTION_VERTICAL_HITSLOP,
  activityCommentLine,
  activityEntryLabel,
  activityItemLine,
  activityReactionLine,
  communityHighlightRows,
  communityReactionOptions,
  communityRevampCopy,
  crewActivityQuerySchema,
  crewWeekQuerySchema,
  crewWeekQuerySchemaValues,
  crewWeekWindow,
  resolveCrewWeekWindow,
  emptyReactionSummary,
  formatEntryCount,
  groupActivityItems,
  groupWhoReacted,
  highlightCheeredLine,
  highlightConsistentLine,
  highlightCountLine,
  highlightCountOf,
  highlightsEntryLabel,
  homeHighlightsFromCrew,
  localWeekdayIndex,
  optimisticReactionSummary,
  reactionAccessibilityLabel,
  reactionPillHitSlop,
  reactionPillWidth,
  staleBannerCopy,
  staleBannerTime,
  truncateCommentPreview,
  weekdayLetters,
  type CrewWeekQuery,
} from "./community-revamp";

export {
  HOME_ACTIVITY_LIMIT,
  HOME_DEADLINE_WINDOW_DAYS,
  HOME_GOAL_LIMIT,
  HOME_GOAL_LIMIT_SHORT,
  HOME_HIGHLIGHT_LIMIT,
  HOME_HIGHLIGHT_LIMIT_SHORT,
  HOME_PROMPT_LIMIT_FOLDED,
  HOME_PROMPT_LIMIT_SHORT,
  HOME_RING_LABEL_MAX,
  HOME_WEEK_END_MAX_DAYS,
  countWeeklyStreak,
  crewPromptLine,
  currentWeekStartKey,
  daysElapsedInWeek,
  daysRemainingInWeek,
  foldedDeadlineLine,
  formatRelativeShort,
  formatRingNumber,
  highlightRows,
  homeComingUp,
  homeComingUpHasCardContent,
  homeCopy,
  homeGoalRowModel,
  homeStreakLabel,
  isBehindPace,
  nearestPercent,
  ringFillSweepDeg,
  selectHomeGoals,
  type HomeComingUp,
  type HomeDeadlineRow,
  type HomeGoalNudgeKind,
  type HomeGoalRowModel,
} from "./home";

export {
  COMPETITION_OPEN_CAP,
  COMPETITION_REQUEST_LIMIT_COUNT,
  COMPETITION_REQUEST_LIMIT_DAYS,
  COMPETITION_TITLE_MAX,
  COMPETITION_WINDOW_MAX_DAYS,
  checkInRequestSchema,
  competitionApprovalStatusSchema,
  competitionCountdown,
  competitionDisplayUnitSchema,
  competitionDistanceSportSchema,
  competitionErrorCodes,
  competitionErrorMessages,
  competitionKindSchema,
  competitionMetricSchema,
  competitionPeriodLabel,
  competitionPresetEndsAt,
  competitionRuleLine,
  competitionSportFilterSchema,
  competitionStartDayAllowed,
  competitionStartDayHasPassed,
  competitionStartIsFuture,
  competitionStateSchema,
  competitionTitlePattern,
  competitionWindowInclusiveDays,
  competitionWindowSchema,
  createCompetitionSchema,
  editApprovedCompetitionSchema,
  editCompetitionSchema,
  editPendingCompetitionSchema,
  endOfZonedDay,
  formatCompetitionDateRange,
  isKindEnabledInP1,
  listCompetitionsQuerySchema,
  metricsForKind,
  nextRequestAllowedDay,
  parseCreateCompetition,
  type CheckInRequestInput,
  type CompetitionCountdown,
  type CompetitionErrorCode,
  type CreateCompetitionInput,
} from "./competitions";

export {
  COMPETITION_OWNER_FALLBACK,
  competitionCreatorFirstName,
  competitionOwnerFirstName,
  competitionsCopy,
  competitionsCopyFamilyIds,
  competitionsCopyStrings,
  competitionsRequestChipLabel,
  competitionsRowAccessibility,
  competitionsRowTitle,
  dailyMinimumLabel,
  emptyCompetitionsAction,
  emptyCompetitionsBody,
  interpolateCompetitionCopy,
  memberSubmitLabel,
  pendingLimitNotice,
  requestSentToast,
  staleCompetitionsCopy,
  weekLimitNotice,
} from "./competitions-copy";

export {
  competitionsHomeCopy,
  competitionsHomeCopyFamilyIds,
  formatHomeCompetitionDate,
  homeComingUpCompetitionRows,
  homeCompetitionRankOrdinal,
  homeCompetitionRequestsAccessibility,
  homeCompetitionRequestsValue,
  homeShowsCompetitionRequests,
  type HomeComingUpCompetitionRow,
} from "./competitions-copy-home";

export {
  CHECKIN_LENGTHS,
  challengesCopy,
  challengesCopyFamilyIds,
  checkInActivityFromSport,
  checkInActivityWording,
  checkInCreateNotice,
  checkInHeaderRule,
  checkInHighlightLine,
  checkInJoinHelper,
  checkInPreviewHelper,
  checkInPreviewRule,
  checkInTotalDaysLabel,
  checkInWording,
  defaultCheckInGoalDays,
  kindPhrase,
  leaderboardPreviewHelper,
  requestListSubtitle,
  serialCommaNames,
  suggestedCheckInTitle,
  undoCheckInActionLabel,
  viewCheckInWorkoutActionLabel,
  type CheckInActivity,
  type CheckInActivityWording,
  type CheckInLength,
} from "./challenges-copy";

export {
  cancelConfirmBody,
  competitionsDetailCopy,
  competitionsDetailCopyFamilyIds,
  declineConfirmBody,
  formatWinnerNames,
  joinHelperCopy,
  leaveConfirmBody,
  leaveToast,
  membersInCopy,
  removeConfirmBody,
  standingAccessibility,
  waitingNotice,
  winnerCardAccessibility,
  winnerValueLine,
} from "./competitions-copy-detail";

export {
  createGoalSchema,
  goalChipAccessibility,
  goalCopy,
  goalIdSchema,
  parseOptionalDurationMinutes,
  reopenGoalSchema,
  resolvedSchedule,
  resolvedTimeTargetSeconds,
  resolvedVolumeMetric,
  restoreGoalBadgesSchema,
  shareSessionGoalsSchema,
  updateGoalSchema,
  type VolumeMetric,
} from "./goals";

export {
  commentPushBody,
  crewPushAlertTypes,
  crewPushBody,
  crewPushTitle,
  crewPushHref,
  firstPostLine,
  newPostPushTitle,
  expoPushTokenPattern,
  isPushRecipientEligible,
  newWorkoutPushBody,
  parseCrewPushPayload,
  pushCopy,
  pushPlatforms,
  reactionPushBody,
  REACTION_PUSH_WINDOW_MS,
  registerPushTokenSchema,
  shouldSendReactionPush,
  unregisterPushTokenSchema,
  type CrewPushAlertType,
  type CrewPushPayload,
  type PushPlatform,
} from "./push";

export {
  COMMUNITY_FEED_CLIENT_VERSION,
  COMMUNITY_FEED_PAGE_SIZE,
  communityFeedQuerySchema,
  completeGeneralPostPhotoSchema,
  createGeneralPostSchema,
  decodeCommunityFeedCursor,
  encodeCommunityFeedCursor,
  extractPublicationUrls,
  formatCharacterCounter,
  formatDeletePostBody,
  formatEmptyBoard,
  formatPinBody,
  formatPostedTo,
  formatPostToCrews,
  formatReplacePinBody,
  GENERAL_POST_BODY_MAX,
  GENERAL_POST_COUNTER_FROM,
  GENERAL_POST_CREW_MAX,
  GENERAL_POST_PHOTO_MAX,
  GENERAL_POST_PHOTO_MAX_BYTES,
  generalPostCopy,
  generalPostDisabledReason,
  generalPostHasContent,
  generalPostPhotoContentTypes,
  isGeneralPostPhotoPath,
  pinGeneralPostSchema,
  reserveGeneralPostPhotoSchema,
  shouldShowCharacterCounter,
  updateGeneralPostSchema,
  type GeneralPostPhotoContentType,
} from "./general-posts";

function isWorkoutDistanceUnit(unit: string | null | undefined): unit is (typeof workoutDistanceUnits)[number] {
  return unit != null && (workoutDistanceUnits as readonly string[]).includes(unit);
}

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  timestamp: z.iso.datetime(),
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const groupIdSchema = z.uuid();
export const uuidSchema = z.uuid();
export const workoutSessionIdSchema = z.uuid();

export const setCommunityReactionSchema = z.object({
  reactionType: z.enum(communityReactionTypes),
}).strict();

export const createCommunityCommentSchema = z.object({
  text: z.string().trim().min(1, "Enter a comment").max(2_000, "Comment is too long"),
}).strict();

export const createContentReportSchema = z.object({
  targetType: z.enum(contentReportTargetTypes),
  targetId: z.uuid(),
  reason: z.enum(contentReportReasons),
  details: z.string().trim().max(500, "Details are too long").optional(),
  alsoBlock: z.boolean().optional(),
}).strict();

export const reviewContentReportSchema = z.object({
  action: z.enum(["remove", "keep", "restore"]),
}).strict();

export const adminSignInSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
}).strict();

export const groupSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(80),
});

export const inviteCodeSchema = z
  .string()
  .trim()
  .transform((code) => code.toUpperCase())
  .pipe(
    z
      .string()
      .regex(
        /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/,
        "Invite code must be 8 letters or numbers",
      ),
  );

export const joinGroupByInviteCodeSchema = z.object({
  inviteCode: inviteCodeSchema,
});

const canonicalWorkoutTypeSchema = z.string().trim().transform((value, context) => {
  const normalized = value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const aliases: Record<string, (typeof workoutTypes)[number]> = {
    functional_fitness: "functional_fitness",
    crossfit: "functional_fitness",
    cycling: "cycling",
    strength: "strength_training",
    strength_training: "strength_training",
    yoga: "other",
  };
  const workoutType = aliases[normalized] ?? workoutTypes.find((type) => type === normalized);
  if (!workoutType) {
    context.addIssue({ code: "custom", message: "Choose a valid workout type" });
    return z.NEVER;
  }
  return workoutType;
});

const workoutMetricSchema = z
  .object({
    metricType: z.enum(workoutMetricTypes),
    label: z.string().trim().max(80).nullable().optional(),
    numericValue: z.number().finite().nullable().optional(),
    textValue: z.string().trim().max(500).nullable().optional(),
    unit: z.string().trim().max(24).nullable().optional(),
  })
  .strict()
  .superRefine((metric, context) => {
    const hasNumeric = metric.numericValue != null;
    const hasText = Boolean(metric.textValue);
    if (!hasNumeric && !hasText) {
      context.addIssue({ code: "custom", message: "Add a value for this metric" });
    }
    if (metric.metricType === "duration") {
      if (!hasNumeric || (metric.numericValue ?? 0) <= 0) {
        context.addIssue({ code: "custom", message: "Duration must be greater than zero", path: ["numericValue"] });
      }
      if (metric.unit !== "seconds") {
        context.addIssue({ code: "custom", message: "Duration must use seconds", path: ["unit"] });
      }
    }
    if (metric.metricType === "distance") {
      if (!hasNumeric || (metric.numericValue ?? 0) <= 0) {
        context.addIssue({ code: "custom", message: "Distance must be greater than zero", path: ["numericValue"] });
      }
      if (!isWorkoutDistanceUnit(metric.unit)) {
        context.addIssue({ code: "custom", message: "Distance must use m, km, or mi", path: ["unit"] });
      }
    }
    if (metric.metricType === "rounds" && (!hasNumeric || !Number.isInteger(metric.numericValue) || (metric.numericValue ?? 0) <= 0)) {
      context.addIssue({ code: "custom", message: "Rounds must be a positive whole number", path: ["numericValue"] });
    }
    if (metric.metricType === "score" && !hasText) {
      context.addIssue({ code: "custom", message: "Enter a score", path: ["textValue"] });
    }
  });

const movementNameSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Exercise name is required").max(160));

const workoutSetSchema = z
  .object({
    reps: z.number().int().positive().nullable().optional(),
    load: z.number().finite().min(0).nullable().optional(),
    loadUnit: z.enum(["lb", "kg"]).nullable().optional(),
    distance: z.number().finite().positive().nullable().optional(),
    distanceUnit: z.enum(workoutDistanceUnits).nullable().optional(),
    calories: z.number().int().nonnegative().nullable().optional(),
    durationSeconds: z.number().int().positive().nullable().optional(),
    count: z.number().int().min(1).max(20).optional(),
  })
  .strict()
  .superRefine((set, context) => {
    if (
      set.reps == null
      && set.load == null
      && set.distance == null
      && set.calories == null
      && set.durationSeconds == null
    ) {
      context.addIssue({ code: "custom", message: "Add at least one result to this set" });
    }
    if (set.load != null && !set.loadUnit) {
      context.addIssue({ code: "custom", message: "Choose lb or kg", path: ["loadUnit"] });
    }
    if ((set.distance == null) !== (set.distanceUnit == null)) {
      context.addIssue({
        code: "custom",
        message: "Set distance and unit must be provided together",
        path: ["distance"],
      });
    }
  });

const workoutMovementSchema = z
  .object({
    movementId: z.uuid().nullable().optional(),
    movementName: movementNameSchema,
    sets: z.array(workoutSetSchema).max(100),
  })
  .strict();

const workoutMovementInputSchema = workoutMovementSchema
  .superRefine((movement, context) => {
    const expandedCount = movement.sets.reduce((total, set) => total + (set.count ?? 1), 0);
    if (expandedCount > 100) {
      context.addIssue({ code: "custom", message: "A movement can have at most 100 sets", path: ["sets"] });
    }
  })
  .transform((movement) => ({
    ...movement,
    sets: movement.sets.flatMap(({ count, ...set }) =>
      Array.from({ length: count ?? 1 }, () => set),
    ),
  }));

const workoutSessionSegmentSchema = z
  .object({
    position: z.number().int().nonnegative(),
    segmentType: z.enum(workoutSessionSegmentTypes),
    distance: z.number().finite().positive().nullable().optional(),
    distanceUnit: z.enum(workoutDistanceUnits).nullable().optional(),
    durationSeconds: z.number().int().positive().nullable().optional(),
    recoverySeconds: z.number().int().positive().nullable().optional(),
    notes: z.string().trim().max(2_000).nullable().optional(),
    configuration: z.record(z.string(), z.unknown()).nullable().optional(),
  })
  .strict()
  .superRefine((segment, context) => {
    if ((segment.distance == null) !== (segment.distanceUnit == null)) {
      context.addIssue({ code: "custom", message: "Segment distance and unit must be provided together", path: ["distance"] });
    }
    if (segment.distance == null && segment.durationSeconds == null && segment.recoverySeconds == null) {
      context.addIssue({ code: "custom", message: "Add at least one result to this segment" });
    }
  });

const canonicalWorkoutSchema = z.object({
  workoutType: z.enum(workoutTypes),
  workoutSubtype: z.enum(runWorkoutSubtypes).nullable(),
  name: z.string().nullable(),
  durationMinutes: z.number().int().min(1).max(1_440).nullable(),
  effort: z.number().int().min(1).max(5).nullable(),
  caption: z.string().max(2_000).nullable(),
  photoPath: z.string().max(500).nullable(),
  occurredAt: z.iso.datetime({ offset: true }),
  logVersion: z.number().int().positive().nullable(),
  format: canonicalWorkoutFormatSchema.nullable(),
  metrics: z.array(workoutMetricSchema).max(20),
  movements: z.array(workoutMovementSchema).max(50),
  segments: z.array(workoutSessionSegmentSchema).max(500),
}).superRefine((workout, context) => {
  const seen = new Set<string>();
  const allowedMetricTypes: Record<(typeof workoutTypes)[number], Set<string>> = {
    run: new Set(["distance", "duration"]),
    walk: new Set(["distance", "duration"]),
    cycling: new Set(["distance", "duration"]),
    strength_training: new Set(),
    powerlifting: new Set(),
    hiit: new Set(["duration"]),
    functional_fitness: new Set(["duration", "rounds", "score"]),
    other: new Set(["duration"]),
  };
  workout.metrics.forEach((metric, index) => {
    if (seen.has(metric.metricType)) {
      context.addIssue({ code: "custom", message: "Each metric can only be added once", path: ["metrics", index, "metricType"] });
    }
    seen.add(metric.metricType);
    if (!allowedMetricTypes[workout.workoutType].has(metric.metricType)) {
      context.addIssue({ code: "custom", message: "This result does not apply to the selected workout type", path: ["metrics", index, "metricType"] });
    }
  });
  if (workout.format && workout.workoutType !== "functional_fitness") {
    context.addIssue({
      code: "custom",
      message: "Formats are only supported for Functional Fitness",
      path: ["format"],
    });
  }
  if (workout.format) {
    if (workout.metrics.length) {
      context.addIssue({
        code: "custom",
        message: "Format workouts cannot include metrics",
        path: ["metrics"],
      });
    }
    if (workout.segments.length) {
      context.addIssue({
        code: "custom",
        message: "Format workouts cannot include segments",
        path: ["segments"],
      });
    }
    if (workout.movements.length < 1 || workout.movements.length > 20) {
      context.addIssue({
        code: "custom",
        message: "Add between 1 and 20 exercises",
        path: ["movements"],
      });
    }
    let totalSets = 0;
    workout.movements.forEach((movement, index) => {
      if (movement.sets.length < 1 || movement.sets.length > 20) {
        context.addIssue({
          code: "custom",
          message: "Each exercise can have between 1 and 20 sets",
          path: ["movements", index, "sets"],
        });
      }
      totalSets += movement.sets.length;
    });
    if (totalSets > 100) {
      context.addIssue({
        code: "custom",
        message: "A workout can have at most 100 sets",
        path: ["movements"],
      });
    }
  }
  const allowsMovements = ["strength_training", "powerlifting"].includes(workout.workoutType)
    || Boolean(workout.workoutType === "functional_fitness" && workout.format);
  if (workout.movements.length && !allowsMovements) {
    context.addIssue({ code: "custom", message: "Exercises are only supported for strength workouts", path: ["movements"] });
  }
  if (workout.workoutSubtype && workout.workoutType !== "run") {
    context.addIssue({ code: "custom", message: "Workout subtype is only supported for Run", path: ["workoutSubtype"] });
  }
  if (workout.segments.length && (workout.workoutType !== "run" || workout.workoutSubtype !== "interval")) {
    context.addIssue({ code: "custom", message: "Segments currently require an Interval Run", path: ["segments"] });
  }
  if (workout.workoutSubtype === "interval" && workout.segments.length === 0) {
    context.addIssue({ code: "custom", message: "Add at least one interval segment", path: ["segments"] });
  }
  const segmentPositions = new Set<number>();
  workout.segments.forEach((segment, index) => {
    if (segmentPositions.has(segment.position)) {
      context.addIssue({ code: "custom", message: "Segment positions must be unique", path: ["segments", index, "position"] });
    }
    segmentPositions.add(segment.position);
  });
}).superRefine((workout, context) => {
  if (!isWorkoutOccurredAtAllowed(workout.occurredAt)) {
    context.addIssue({
      code: "custom",
      message: WORKOUT_OCCURRED_AT_FUTURE_MESSAGE,
      path: ["occurredAt"],
    });
  }
});

export const createWorkoutSchema = z.object({
  workoutType: canonicalWorkoutTypeSchema,
  workoutSubtype: z.enum(runWorkoutSubtypes).nullable().optional().default(null),
  name: z
    .string()
    .trim()
    .max(120)
    .optional(),
  durationMinutes: z.number().int().min(1).max(1_440).nullable().optional().default(null),
  effort: z.number().int().min(1).max(5).nullable().optional().default(null),
  caption: z
    .string()
    .trim()
    .max(2_000)
    .optional(),
  photoPath: z.string().trim().max(500).nullable().optional().default(null),
  occurredAt: z.iso.datetime({ offset: true }).optional(),
  logVersion: z.number().int().positive().nullable().optional().default(null),
  format: workoutFormatSchema.nullable().optional(),
  // Accepted only to normalize requests from clients deployed before v1.
  title: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2_000).optional(),
  completedAt: z.iso.datetime({ offset: true }).optional(),
  metrics: z.array(workoutMetricSchema).max(20).optional().default([]),
  movements: z.array(workoutMovementInputSchema).max(50).optional().default([]),
  segments: z.array(workoutSessionSegmentSchema).max(500).optional().default([]),
}).superRefine((workout, context) => {
  if (!workout.occurredAt && !workout.completedAt) {
    context.addIssue({ code: "custom", message: "Workout date and time are required", path: ["occurredAt"] });
  }
}).transform((workout) => {
  const durationSeconds = workout.metrics.find((metric) => metric.metricType === "duration")?.numericValue;
  const format = normalizeFormat(workout.format);
  return {
    workoutType: workout.workoutType,
    workoutSubtype: workout.workoutSubtype,
    name: workout.name !== undefined ? workout.name || null : workout.title ?? null,
    durationMinutes: durationMinutesFromFormat(
      format,
      durationSeconds == null
        ? workout.durationMinutes
        : Math.max(1, Math.min(1_440, Math.round(durationSeconds / 60))),
    ),
    effort: workout.effort,
    caption: workout.caption !== undefined ? workout.caption || null : workout.notes ?? null,
    photoPath: workout.photoPath,
    occurredAt: workout.occurredAt ?? workout.completedAt ?? "",
    logVersion: workout.logVersion ?? null,
    format,
    metrics: workout.metrics,
    movements: workout.movements,
    segments: workout.segments,
  };
}).pipe(canonicalWorkoutSchema);

export function parseWorkoutWrite(body: unknown, now = new Date()) {
  const parsed = createWorkoutSchema.safeParse(body);
  if (!parsed.success) return parsed;
  if (isWorkoutOccurredAtAllowed(parsed.data.occurredAt, now)) return parsed;
  return {
    success: false as const,
    error: { issues: [workoutOccurredAtFutureIssue()] },
  };
}

export function workoutWriteFields(
  workout: z.infer<typeof createWorkoutSchema>,
) {
  return {
    workoutType: workout.workoutType,
    workoutSubtype: workout.workoutSubtype,
    name: workout.name,
    durationMinutes: workout.durationMinutes,
    effort: workout.effort,
    caption: workout.caption,
    photoPath: workout.photoPath,
    occurredAt: workout.occurredAt,
    metrics: workout.metrics,
    movements: workout.movements,
    segments: workout.segments,
    ...formatToColumns(workout.format),
  };
}

export const movementSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  recent: z.enum(["true", "false"]).optional().transform((value) => value === "true"),
});

export const movementLastSessionQuerySchema = z.object({
  movementId: z.uuid().optional(),
  movementName: movementNameSchema.optional(),
  excludeSessionId: z.uuid().optional(),
}).superRefine((query, context) => {
  const hasId = Boolean(query.movementId);
  const hasName = Boolean(query.movementName);
  if (hasId === hasName) {
    context.addIssue({
      code: "custom",
      message: "Provide movementId or movementName",
      path: [hasId ? "movementName" : "movementId"],
    });
  }
});

export const homeQuerySchema = z.object({
  view: z.enum(["home", "community", "profile"]).optional(),
  feed: z.enum(["day", "mixed"]).optional(),
  cursor: z.string().trim().min(1).max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  v: z.coerce.number().int().min(1).max(10).optional(),
  groupId: z.uuid().optional(),
  timeZone: z.string().trim().min(1).max(64).optional().superRefine((value, context) => {
    if (value && !isValidTimeZone(value)) {
      context.addIssue({
        code: "custom",
        message: "Choose a valid time zone",
      });
    }
  }),
  timezoneOffsetMinutes: z.coerce.number().int().min(-840).max(840).optional(),
  start: z.iso.datetime().optional(),
  end: z.iso.datetime().optional(),
  includeReactions: z.enum(["true", "false"]).optional().transform((value) => value === "true"),
  includeComments: z.enum(["true", "false"]).optional().transform((value) => value === "true"),
}).superRefine((query, context) => {
  if (!query.timeZone && query.timezoneOffsetMinutes == null) {
    context.addIssue({
      code: "custom",
      message: "Choose a valid time zone",
      path: ["timeZone"],
    });
  }
  if (query.feed === "mixed") return;
  if (Boolean(query.start) !== Boolean(query.end)) {
    context.addIssue({ code: "custom", message: "Start and end must be supplied together", path: [query.start ? "end" : "start"] });
    return;
  }
  if (!query.start || !query.end) return;
  const start = new Date(query.start).getTime();
  const end = new Date(query.end).getTime();
  if (end <= start) {
    context.addIssue({ code: "custom", message: "End must be after start", path: ["end"] });
  } else if (end - start > 26 * 60 * 60 * 1_000) {
    context.addIssue({ code: "custom", message: "The requested range must represent one calendar day", path: ["end"] });
  }
});

/**
 * Older Community clients still read `communityWorkouts`. Mixed-feed clients
 * that send `v=2` hydrate workouts from `communityFeed` instead, so the extra
 * workout-only query can be skipped (D17).
 */
export function skipLegacyCommunityWorkoutsQuery(query: {
  view?: "home" | "community" | "profile";
  feed?: "day" | "mixed";
  v?: number;
}) {
  return query.view === "community"
    && query.feed === "mixed"
    && (query.v ?? 0) >= COMMUNITY_FEED_CLIENT_VERSION;
}
