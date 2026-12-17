import "server-only";

import type {
  CheckInWhich,
  CompetitionApprovalStatus,
  CompetitionCheckInTodayState,
  CompetitionDetail,
  CompetitionKind,
  CompetitionLimits,
  CompetitionListState,
  CompetitionListResponse,
  CompetitionMetric,
  CompetitionRemovedFooterRow,
  CompetitionStandingRow,
  CompetitionState,
  CompetitionSummary,
  CompetitionViewerRole,
  CompetitionViewerStatus,
  CompetitionWinner,
  HomeCompetitionCheckInProgress,
  HomeCompetitionRow,
} from "@repin/types";
import {
  COMPETITION_OPEN_CAP,
  COMPETITION_REQUEST_LIMIT_DAYS,
  competitionCountdown,
  competitionErrorMessages,
  competitionStartDayHasPassed,
  formatCompetitionDateRange,
  formatZonedYmd,
  isKindEnabledInP1,
  nextRequestAllowedDay,
  type CreateCompetitionInput,
} from "@repin/validation";
import {
  and,
  asc,
  count,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";

import {
  aggregateCompetitionTotals,
  autoCheckInDaysFromSessions,
  checkInDayNumber,
  checkInDayNumberForLocalDate,
  checkInStreak,
  checkInTodayAndYesterday,
  checkInWindowLength,
  competitionCreditClosesAt,
  competitionJoinClosesAt,
  competitionWinners,
  deriveCompetitionState,
  isCreatorRequestStillVisible,
  isOpenCompetitionState,
  localDateInCheckInWindow,
  rankCompetitionTotals,
  unionCheckInDates,
  type CheckInAutoDay,
  type CompetitionCreditSession,
} from "./competition-credit";
import { getDatabase, type Database, type DatabaseTransaction } from "./connection";
import { sessionDistanceMeters, type GoalSessionSnapshot } from "./goal-credit";
import { activeMembership, openGroup, viewerActiveMembership } from "./membership";
import * as schema from "./schema";
import { communityPostVisibleToSql, competitionVisibleToSql } from "./visibility";

type Queryable = Database | DatabaseTransaction;
type CompetitionRow = typeof schema.competitions.$inferSelect;
type EntryRow = typeof schema.competitionEntries.$inferSelect;

const PENDING_UNIQUE = "competitions_group_creator_pending_unique";
const CHECKIN_UNIQUE = "competition_checkins_competition_id_user_id_local_date_pk";
const TABLE_MISS_TTL_MS = 30_000;
const CHECKIN_FORBIDDEN = new Set([
  "checkin_not_allowed",
  "checkin_locked",
  "checkin_not_joined",
  "checkin_manual_disabled",
]);

let tablePresentCache: { present: true } | { present: false; checkedAt: number } | null = null;

export class CompetitionRequestError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "CompetitionRequestError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function competitionsEnabled() {
  return process.env.COMPETITIONS_ENABLED === "true";
}

export function resetCompetitionsAvailabilityCacheForTests() {
  tablePresentCache = null;
}

export async function competitionsTablesPresent(database: Queryable = getDatabase()) {
  if (tablePresentCache?.present) return true;
  if (
    tablePresentCache
    && !tablePresentCache.present
    && Date.now() - tablePresentCache.checkedAt < TABLE_MISS_TTL_MS
  ) {
    return false;
  }
  try {
    const result = await database.execute(
      sql`select to_regclass('public.competitions') is not null as present`,
    );
    const rows = (result as { rows?: Array<{ present?: boolean | string | null }> }).rows ?? [];
    const present = rows[0]?.present === true || rows[0]?.present === "t";
    tablePresentCache = present ? { present: true } : { present: false, checkedAt: Date.now() };
    return present;
  } catch {
    tablePresentCache = { present: false, checkedAt: Date.now() };
    return false;
  }
}

export async function competitionsAvailable(database: Queryable = getDatabase()) {
  if (!competitionsEnabled()) return false;
  return competitionsTablesPresent(database);
}

function conflict(code: keyof typeof competitionErrorMessages, message?: string) {
  const statusCode = code === "kind_not_enabled"
      || code === "start_in_past"
      || code === "distance_sport_required"
    ? 400
    : CHECKIN_FORBIDDEN.has(code)
      ? 403
      : 409;
  return new CompetitionRequestError(
    code,
    message ?? competitionErrorMessages[code],
    statusCode,
  );
}

function assertStartDayAllowed(startsAt: Date, now: Date, timeZone: string) {
  if (competitionStartDayHasPassed(startsAt, now, timeZone)) throw conflict("start_in_past");
}

function isPendingUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const databaseError = error as { cause?: unknown; code?: unknown; constraint?: unknown; message?: unknown };
  if (
    databaseError.code === "23505"
    && (databaseError.constraint === PENDING_UNIQUE
      || (typeof databaseError.message === "string" && databaseError.message.includes(PENDING_UNIQUE)))
  ) {
    return true;
  }
  return databaseError.cause ? isPendingUniqueViolation(databaseError.cause) : false;
}

function isCheckInUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const databaseError = error as {
    cause?: unknown;
    code?: unknown;
    constraint?: unknown;
    message?: unknown;
  };
  if (
    databaseError.code === "23505"
    && (databaseError.constraint === CHECKIN_UNIQUE
      || (typeof databaseError.message === "string"
        && databaseError.message.includes(CHECKIN_UNIQUE)))
  ) {
    return true;
  }
  return databaseError.cause ? isCheckInUniqueViolation(databaseError.cause) : false;
}

async function requireOpenCrewMember(
  database: Queryable,
  input: { groupId: string; userId: string },
) {
  const [row] = await database
    .select({
      groupId: schema.groups.id,
      ownerId: schema.groups.ownerId,
      role: schema.groupMembers.role,
      closedAt: schema.groups.closedAt,
    })
    .from(schema.groupMembers)
    .innerJoin(schema.groups, eq(schema.groupMembers.groupId, schema.groups.id))
    .where(and(
      eq(schema.groupMembers.groupId, input.groupId),
      viewerActiveMembership(input.userId),
      openGroup,
    ))
    .limit(1);
  return row ?? null;
}

function isCurrentOwner(membership: { ownerId: string; role: string }, userId: string) {
  return membership.role === "owner" || membership.ownerId === userId;
}

function crewViewerRole(
  membership: { ownerId: string; role: string },
  userId: string,
): "owner" | "member" {
  return isCurrentOwner(membership, userId) ? "owner" : "member";
}

function asApproval(value: string): CompetitionApprovalStatus {
  if (
    value === "pending"
    || value === "approved"
    || value === "declined"
    || value === "expired"
    || value === "withdrawn"
  ) {
    return value;
  }
  return "pending";
}

function derivedState(row: CompetitionRow, now: Date): CompetitionState {
  return deriveCompetitionState({
    now,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    creditClosesAt: row.creditClosesAt,
    cancelledAt: row.cancelledAt,
    settledAt: row.settledAt,
  });
}

function isActiveEntry(entry: Pick<EntryRow, "withdrawnAt" | "removedAt">) {
  return entry.withdrawnAt == null && entry.removedAt == null;
}

async function lockCrew(database: DatabaseTransaction, groupId: string) {
  const [crew] = await database
    .select({
      id: schema.groups.id,
      ownerId: schema.groups.ownerId,
      closedAt: schema.groups.closedAt,
    })
    .from(schema.groups)
    .where(eq(schema.groups.id, groupId))
    .limit(1)
    .for("update");
  return crew ?? null;
}

async function countOpenApproved(
  database: Queryable,
  groupId: string,
  now: Date,
) {
  const rows = await database
    .select({
      id: schema.competitions.id,
      startsAt: schema.competitions.startsAt,
      endsAt: schema.competitions.endsAt,
      creditClosesAt: schema.competitions.creditClosesAt,
      cancelledAt: schema.competitions.cancelledAt,
      settledAt: schema.competitions.settledAt,
      state: schema.competitions.state,
    })
    .from(schema.competitions)
    .where(and(
      eq(schema.competitions.groupId, groupId),
      eq(schema.competitions.approvalStatus, "approved"),
      isNull(schema.competitions.cancelledAt),
    ));
  return rows.filter((row) => isOpenCompetitionState(deriveCompetitionState({
    now,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    creditClosesAt: row.creditClosesAt,
    cancelledAt: row.cancelledAt,
    settledAt: row.settledAt,
  }))).length;
}

async function requestTimestamps(
  database: Queryable,
  input: { groupId: string; userId: string },
) {
  const rows = await database
    .select({
      requestedAt: schema.competitions.requestedAt,
      approvalStatus: schema.competitions.approvalStatus,
    })
    .from(schema.competitions)
    .where(and(
      eq(schema.competitions.groupId, input.groupId),
      eq(schema.competitions.createdBy, input.userId),
      inArray(schema.competitions.approvalStatus, ["pending", "declined", "expired", "withdrawn"]),
    ));
  return rows.map((row) => row.requestedAt);
}

function weekLimitError(times: Date[], now: Date, timeZone: string) {
  const day = nextRequestAllowedDay({ requestTimes: times, now, timeZone });
  const label = day ? formatCompetitionDateRange(day, day, timeZone) : "a later day";
  return conflict(
    "request_limit_week",
    competitionErrorMessages.request_limit_week.replace("{day}", label),
  );
}

async function assertMemberRequestLimits(
  database: Queryable,
  input: { groupId: string; userId: string; timeZone: string; now: Date },
) {
  const pending = await database
    .select({ id: schema.competitions.id })
    .from(schema.competitions)
    .where(and(
      eq(schema.competitions.groupId, input.groupId),
      eq(schema.competitions.createdBy, input.userId),
      eq(schema.competitions.approvalStatus, "pending"),
    ))
    .limit(1);
  if (pending[0]) throw conflict("request_pending_exists");
  const times = await requestTimestamps(database, input);
  const rollingMs = COMPETITION_REQUEST_LIMIT_DAYS * 24 * 60 * 60 * 1_000;
  const recent = times.filter((time) => input.now.getTime() - time.getTime() < rollingMs);
  if (recent.length >= 3) throw weekLimitError(times, input.now, input.timeZone);
}

async function countActiveMembers(database: Queryable, groupId: string) {
  const [row] = await database
    .select({ value: count() })
    .from(schema.groupMembers)
    .where(and(eq(schema.groupMembers.groupId, groupId), activeMembership));
  return row?.value ?? 0;
}

async function loadEntries(database: Queryable, competitionId: string) {
  return database
    .select()
    .from(schema.competitionEntries)
    .where(eq(schema.competitionEntries.competitionId, competitionId));
}

async function expirePendingInCrew(database: DatabaseTransaction, groupId: string, now: Date) {
  const rows = await database
    .select({
      id: schema.competitions.id,
      approvalStatus: schema.competitions.approvalStatus,
      startsAt: schema.competitions.startsAt,
      timeZone: schema.competitions.timeZone,
    })
    .from(schema.competitions)
    .where(and(
      eq(schema.competitions.groupId, groupId),
      eq(schema.competitions.approvalStatus, "pending"),
    ))
    .for("update");
  let expired = 0;
  for (const row of rows) {
    if (!competitionStartDayHasPassed(row.startsAt, now, row.timeZone)) continue;
    await database
      .update(schema.competitions)
      .set({
        approvalStatus: "expired",
        updatedAt: now,
      })
      .where(and(
        eq(schema.competitions.id, row.id),
        eq(schema.competitions.approvalStatus, "pending"),
      ));
    expired += 1;
  }
  return expired;
}

async function expireOneIfNeeded(
  database: DatabaseTransaction,
  row: CompetitionRow,
  now: Date,
) {
  if (row.approvalStatus !== "pending" || !competitionStartDayHasPassed(row.startsAt, now, row.timeZone)) {
    return row;
  }
  const [updated] = await database
    .update(schema.competitions)
    .set({ approvalStatus: "expired", updatedAt: now })
    .where(and(
      eq(schema.competitions.id, row.id),
      eq(schema.competitions.approvalStatus, "pending"),
    ))
    .returning();
  return updated ?? { ...row, approvalStatus: "expired", updatedAt: now };
}

async function loadCreditSessions(
  database: Queryable,
  input: {
    groupId: string;
    userIds: string[];
    startsAt: Date;
    endsAt: Date | null;
    creditClosesAt: Date | null;
  },
): Promise<CompetitionCreditSession[]> {
  if (!input.userIds.length) return [];
  const posts = await database
    .select({
      sessionId: schema.communityPosts.workoutSessionId,
      userId: schema.communityPosts.userId,
    })
    .from(schema.communityPosts)
    .innerJoin(
      schema.workoutSessions,
      eq(schema.communityPosts.workoutSessionId, schema.workoutSessions.id),
    )
    .where(and(
      eq(schema.communityPosts.groupId, input.groupId),
      eq(schema.communityPosts.kind, "workout"),
      isNotNull(schema.communityPosts.workoutSessionId),
      isNull(schema.communityPosts.removedAt),
      inArray(schema.communityPosts.userId, input.userIds),
      communityPostVisibleToSql(schema.communityPosts.userId, schema.communityPosts.id),
      gte(schema.workoutSessions.occurredAt, input.startsAt),
      input.endsAt ? lte(schema.workoutSessions.occurredAt, input.endsAt) : undefined,
      input.creditClosesAt
        ? lte(schema.workoutSessions.createdAt, input.creditClosesAt)
        : undefined,
    ));
  const sessionIds = [...new Set(posts.flatMap((post) => post.sessionId ? [post.sessionId] : []))];
  if (!sessionIds.length) return [];
  const [sessions, metrics, segments] = await Promise.all([
    database
      .select({
        id: schema.workoutSessions.id,
        userId: schema.workoutSessions.userId,
        occurredAt: schema.workoutSessions.occurredAt,
        createdAt: schema.workoutSessions.createdAt,
        workoutType: schema.workoutSessions.workoutType,
        workoutFormat: schema.workoutSessions.workoutFormat,
        formatDurationSeconds: schema.workoutSessions.formatDurationSeconds,
        timeCapSeconds: schema.workoutSessions.timeCapSeconds,
        scoreFinished: schema.workoutSessions.scoreFinished,
        scoreTimeSeconds: schema.workoutSessions.scoreTimeSeconds,
        name: schema.workoutSessions.name,
        durationMinutes: schema.workoutSessions.durationMinutes,
      })
      .from(schema.workoutSessions)
      .where(inArray(schema.workoutSessions.id, sessionIds)),
    database
      .select({
        workoutSessionId: schema.workoutSessionMetrics.workoutSessionId,
        metricType: schema.workoutSessionMetrics.metricType,
        numericValue: schema.workoutSessionMetrics.numericValue,
        unit: schema.workoutSessionMetrics.unit,
      })
      .from(schema.workoutSessionMetrics)
      .where(inArray(schema.workoutSessionMetrics.workoutSessionId, sessionIds)),
    database
      .select({
        workoutSessionId: schema.workoutSessionSegments.workoutSessionId,
        segmentType: schema.workoutSessionSegments.segmentType,
        distance: schema.workoutSessionSegments.distance,
        distanceUnit: schema.workoutSessionSegments.distanceUnit,
        durationSeconds: schema.workoutSessionSegments.durationSeconds,
      })
      .from(schema.workoutSessionSegments)
      .where(inArray(schema.workoutSessionSegments.workoutSessionId, sessionIds)),
  ]);
  const metricsBySession = new Map<string, GoalSessionSnapshot["metrics"]>();
  for (const metric of metrics) {
    const list = metricsBySession.get(metric.workoutSessionId) ?? [];
    list.push({
      metricType: metric.metricType,
      numericValue: metric.numericValue,
      unit: metric.unit,
    });
    metricsBySession.set(metric.workoutSessionId, list);
  }
  const segmentsBySession = new Map<string, GoalSessionSnapshot["segments"]>();
  for (const segment of segments) {
    const list = segmentsBySession.get(segment.workoutSessionId) ?? [];
    list.push({
      segmentType: segment.segmentType,
      distance: segment.distance,
      distanceUnit: segment.distanceUnit,
      durationSeconds: segment.durationSeconds,
    });
    segmentsBySession.set(segment.workoutSessionId, list);
  }
  return sessions.map((session) => ({
    id: session.id,
    userId: session.userId,
    createdAt: session.createdAt,
    occurredAt: session.occurredAt,
    workoutType: session.workoutType,
    workoutFormat: session.workoutFormat,
    formatDurationSeconds: session.formatDurationSeconds,
    timeCapSeconds: session.timeCapSeconds,
    scoreFinished: session.scoreFinished,
    scoreTimeSeconds: session.scoreTimeSeconds,
    name: session.name,
    durationMinutes: session.durationMinutes,
    metrics: metricsBySession.get(session.id) ?? [],
    movements: [],
    segments: segmentsBySession.get(session.id) ?? [],
  }));
}

type StoredCheckin = {
  userId: string;
  localDate: string;
  source: string;
  workoutId: string | null;
};

type MemberCheckInProgress = {
  dates: string[];
  done: number;
  streak: number;
  checkedInToday: boolean;
  todaySource: "workout" | "manual" | null;
  todayWorkout: CompetitionCreditSession | null;
  yesterdayDone: boolean;
  autoDays: CheckInAutoDay[];
  manualDates: Set<string>;
};

function isCheckInKind(row: Pick<CompetitionRow, "kind">) {
  return row.kind === "checkin";
}

function checkInLocalDate(value: string | Date) {
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

async function loadCheckins(database: Queryable, competitionId: string): Promise<StoredCheckin[]> {
  const rows = await database
    .select({
      userId: schema.competitionCheckins.userId,
      localDate: schema.competitionCheckins.localDate,
      source: schema.competitionCheckins.source,
      workoutId: schema.competitionCheckins.workoutId,
    })
    .from(schema.competitionCheckins)
    .where(eq(schema.competitionCheckins.competitionId, competitionId));
  return rows.map((row) => ({
    userId: row.userId,
    localDate: checkInLocalDate(row.localDate),
    source: row.source,
    workoutId: row.workoutId,
  }));
}

function todayStateFromProgress(
  progress: MemberCheckInProgress | undefined,
): CompetitionCheckInTodayState {
  if (!progress) return { done: false, source: null, workout: null };
  const workout = progress.todayWorkout;
  return {
    done: progress.checkedInToday,
    source: progress.todaySource,
    workout: workout
      ? {
        id: workout.id,
        distance: sessionDistanceMeters(workout),
        startedAt: workout.occurredAt.toISOString(),
      }
      : null,
  };
}

function memberCheckInAbilities(input: {
  row: CompetitionRow;
  state: CompetitionState;
  joined: boolean;
  progress: MemberCheckInProgress | undefined;
  now: Date;
}): Pick<CompetitionViewerStatus, "canCheckIn" | "canCheckInYesterday" | "canUndoCheckIn"> {
  const empty = { canCheckIn: false, canCheckInYesterday: false, canUndoCheckIn: false };
  if (!isCheckInKind(input.row) || !input.joined) return empty;
  if (input.state === "ended" || input.state === "cancelled" || input.state === "scheduled") {
    return empty;
  }
  const { today, yesterday } = checkInTodayAndYesterday(input.now, input.row.timeZone);
  const todayInWindow = localDateInCheckInWindow(
    today, input.row.startsAt, input.row.endsAt, input.row.timeZone,
  );
  const yesterdayInWindow = localDateInCheckInWindow(
    yesterday, input.row.startsAt, input.row.endsAt, input.row.timeZone,
  );
  const manual = input.row.allowManual;
  const todayDone = Boolean(input.progress?.checkedInToday);
  const yesterdayDone = Boolean(input.progress?.yesterdayDone);
  const hasManualToday = Boolean(input.progress?.manualDates.has(today));
  const hasManualYesterday = Boolean(input.progress?.manualDates.has(yesterday));
  return {
    canCheckIn: manual && todayInWindow && !todayDone,
    canCheckInYesterday: manual && yesterdayInWindow && !yesterdayDone,
    canUndoCheckIn: (hasManualToday && todayInWindow) || (hasManualYesterday && yesterdayInWindow),
  };
}

async function computeCheckInProgressByUser(
  database: Queryable,
  row: CompetitionRow,
  entries: EntryRow[],
  now: Date,
  frozen: boolean,
): Promise<Map<string, MemberCheckInProgress>> {
  const active = entries.filter(isActiveEntry);
  const stored = await loadCheckins(database, row.id);
  const storedByUser = new Map<string, StoredCheckin[]>();
  for (const item of stored) {
    const list = storedByUser.get(item.userId) ?? [];
    list.push(item);
    storedByUser.set(item.userId, list);
  }
  const { today, yesterday } = checkInTodayAndYesterday(now, row.timeZone);
  const ended = frozen || row.settledAt != null;
  let sessionsByUser = new Map<string, CompetitionCreditSession[]>();
  if (!ended && row.autoCredit) {
    const sessions = await loadCreditSessions(database, {
      groupId: row.groupId,
      userIds: active.map((entry) => entry.userId),
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      creditClosesAt: row.creditClosesAt,
    });
    for (const session of sessions) {
      const list = sessionsByUser.get(session.userId) ?? [];
      list.push(session);
      sessionsByUser.set(session.userId, list);
    }
  } else {
    sessionsByUser = new Map();
  }

  const result = new Map<string, MemberCheckInProgress>();
  for (const entry of active) {
    const rows = storedByUser.get(entry.userId) ?? [];
    const manualDates = new Set(
      rows.filter((item) => item.source === "manual").map((item) => item.localDate),
    );
    const storedWorkoutByDate = new Map(
      rows
        .filter((item) => item.source === "workout")
        .map((item) => [item.localDate, item] as const),
    );
    const autoDays = ended || !row.autoCredit
      ? []
      : autoCheckInDaysFromSessions({
        sessions: sessionsByUser.get(entry.userId) ?? [],
        sportFilter: row.sportFilter,
        window: {
          startsAt: row.startsAt,
          endsAt: row.endsAt,
          creditClosesAt: row.creditClosesAt,
          joinedAt: entry.joinedAt,
        },
        timeZone: row.timeZone,
        now,
      });
    const autoByDate = new Map(autoDays.map((day) => [day.localDate, day.session]));
    const dates = ended
      ? [...new Set(rows.map((item) => item.localDate))].sort()
      : unionCheckInDates(manualDates, autoDays);
    const doneSet = new Set(dates);
    const autoToday = autoByDate.get(today) ?? null;
    const storedWorkoutToday = storedWorkoutByDate.get(today);
    const todaySource: "workout" | "manual" | null = autoToday || storedWorkoutToday
      ? "workout"
      : manualDates.has(today)
        ? "manual"
        : null;
    let todayWorkout: CompetitionCreditSession | null = autoToday;
    if (!todayWorkout && storedWorkoutToday?.workoutId) {
      todayWorkout = (sessionsByUser.get(entry.userId) ?? []).find(
        (session) => session.id === storedWorkoutToday.workoutId,
      ) ?? null;
    }
    result.set(entry.userId, {
      dates,
      done: dates.length,
      streak: ended ? 0 : checkInStreak(doneSet, today),
      checkedInToday: doneSet.has(today),
      todaySource,
      todayWorkout,
      yesterdayDone: doneSet.has(yesterday),
      autoDays,
      manualDates,
    });
  }
  return result;
}

function checkInStandingRows(input: {
  progress: Map<string, MemberCheckInProgress>;
  entries: EntryRow[];
  viewerId: string;
  names: Map<string, string>;
  blocked: Set<string>;
  goalDays: number | null;
}): CompetitionStandingRow[] {
  const rows: CompetitionStandingRow[] = [];
  for (const entry of input.entries.filter(isActiveEntry)) {
    if (input.blocked.has(entry.userId)) continue;
    const progress = input.progress.get(entry.userId);
    const displayName = input.names.get(entry.userId) ?? "Member";
    rows.push({
      userId: entry.userId,
      displayName,
      rank: null,
      tied: false,
      value: progress?.done ?? 0,
      isViewer: entry.userId === input.viewerId,
      goalDays: input.goalDays,
      streak: progress?.streak ?? 0,
      days: progress?.dates ?? [],
      checkedInToday: Boolean(progress?.checkedInToday),
    });
  }
  rows.sort((left, right) => {
    const byName = left.displayName.localeCompare(right.displayName, undefined, {
      sensitivity: "base",
    });
    if (byName !== 0) return byName;
    return left.userId.localeCompare(right.userId);
  });
  return rows;
}

async function snapshotCheckInProgress(
  database: DatabaseTransaction,
  row: CompetitionRow,
  entries: EntryRow[],
  now: Date,
) {
  const active = entries.filter(isActiveEntry);
  const progress = await computeCheckInProgressByUser(database, row, entries, now, false);
  const stored = await loadCheckins(database, row.id);
  const storedKeys = new Set(stored.map((item) => `${item.userId}:${item.localDate}`));
  const inserts: Array<typeof schema.competitionCheckins.$inferInsert> = [];
  for (const entry of active) {
    const member = progress.get(entry.userId);
    if (!member) continue;
    for (const day of member.autoDays) {
      if (storedKeys.has(`${entry.userId}:${day.localDate}`)) continue;
      inserts.push({
        competitionId: row.id,
        userId: entry.userId,
        groupId: row.groupId,
        localDate: day.localDate,
        source: "workout",
        workoutId: day.session.id,
      });
    }
  }
  if (inserts.length) {
    await database
      .insert(schema.competitionCheckins)
      .values(inserts)
      .onConflictDoNothing();
  }
  for (const entry of active) {
    const member = progress.get(entry.userId);
    await database
      .update(schema.competitionEntries)
      .set({
        finalValue: member?.done ?? 0,
        finalRank: null,
      })
      .where(and(
        eq(schema.competitionEntries.competitionId, row.id),
        eq(schema.competitionEntries.userId, entry.userId),
      ));
  }
}

function resolveManualCheckInDate(
  row: CompetitionRow,
  state: CompetitionState,
  which: CheckInWhich,
  now: Date,
) {
  if (state === "ended" || state === "cancelled") throw conflict("already_settled");
  if (state === "scheduled") throw conflict("checkin_not_allowed");
  const { today, yesterday } = checkInTodayAndYesterday(now, row.timeZone);
  const ymd = which === "today" ? today : yesterday;
  if (!localDateInCheckInWindow(ymd, row.startsAt, row.endsAt, row.timeZone)) {
    throw conflict("checkin_locked");
  }
  return ymd;
}

async function computeLiveTotals(
  database: Queryable,
  row: CompetitionRow,
  entries: EntryRow[],
  now: Date,
) {
  const active = entries.filter(isActiveEntry);
  const sessions = await loadCreditSessions(database, {
    groupId: row.groupId,
    userIds: active.map((entry) => entry.userId),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    creditClosesAt: row.creditClosesAt,
  });
  const totals = aggregateCompetitionTotals({
    entries: active.map((entry) => ({ userId: entry.userId, joinedAt: entry.joinedAt })),
    sessions,
    metric: row.metric as CompetitionMetric,
    sportFilter: row.sportFilter,
    minMinutesPerDay: row.minMinutesPerDay,
    timeZone: row.timeZone,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    creditClosesAt: row.creditClosesAt,
    now,
  });
  return rankCompetitionTotals(totals);
}

async function settleLockedCompetition(
  database: DatabaseTransaction,
  row: CompetitionRow,
  now: Date,
) {
  if (row.settledAt || row.cancelledAt) return row;
  if (!row.creditClosesAt || now.getTime() < row.creditClosesAt.getTime()) return row;
  const entries = await loadEntries(database, row.id);
  if (isCheckInKind(row)) {
    await snapshotCheckInProgress(database, row, entries, now);
  } else {
    const ranked = await computeLiveTotals(database, row, entries, now);
    const byUser = new Map(ranked.map((item) => [item.userId, item]));
    for (const entry of entries.filter(isActiveEntry)) {
      const rankedRow = byUser.get(entry.userId);
      await database
        .update(schema.competitionEntries)
        .set({
          finalValue: rankedRow?.value ?? 0,
          finalRank: rankedRow?.rank ?? null,
        })
        .where(and(
          eq(schema.competitionEntries.competitionId, row.id),
          eq(schema.competitionEntries.userId, entry.userId),
        ));
    }
  }
  const [updated] = await database
    .update(schema.competitions)
    .set({
      state: "ended",
      settledAt: now,
      updatedAt: now,
    })
    .where(and(
      eq(schema.competitions.id, row.id),
      isNull(schema.competitions.settledAt),
      isNull(schema.competitions.cancelledAt),
    ))
    .returning();
  return updated ?? { ...row, state: "ended", settledAt: now, updatedAt: now };
}

async function settleDueInCrew(database: DatabaseTransaction, groupId: string, now: Date) {
  const due = await database
    .select()
    .from(schema.competitions)
    .where(and(
      eq(schema.competitions.groupId, groupId),
      eq(schema.competitions.approvalStatus, "approved"),
      isNull(schema.competitions.settledAt),
      isNull(schema.competitions.cancelledAt),
      isNotNull(schema.competitions.creditClosesAt),
      lte(schema.competitions.creditClosesAt, now),
    ))
    .for("update");
  for (const row of due) {
    await settleLockedCompetition(database, row, now);
  }
}

async function touchCrewCompetitions(groupId: string, now: Date) {
  await getDatabase().transaction(async (transaction) => {
    await expirePendingInCrew(transaction, groupId, now);
    await settleDueInCrew(transaction, groupId, now);
  });
}

async function blockedIdsForViewer(database: Queryable, viewerId: string) {
  const rows = await database
    .select({
      blockedId: schema.userBlocks.blockedId,
      blockerId: schema.userBlocks.blockerId,
    })
    .from(schema.userBlocks)
    .where(or(
      eq(schema.userBlocks.blockerId, viewerId),
      eq(schema.userBlocks.blockedId, viewerId),
    ));
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.blockerId !== viewerId) ids.add(row.blockerId);
    if (row.blockedId !== viewerId) ids.add(row.blockedId);
  }
  return ids;
}

async function userNames(database: Queryable, userIds: string[]) {
  if (!userIds.length) return new Map<string, string>();
  const rows = await database
    .select({
      id: schema.users.id,
      displayName: schema.users.displayName,
    })
    .from(schema.users)
    .where(inArray(schema.users.id, userIds));
  return new Map(rows.map((row) => [row.id, row.displayName]));
}

function viewerRole(
  row: CompetitionRow,
  membership: { ownerId: string; role: string },
  userId: string,
): CompetitionViewerRole {
  if (isCurrentOwner(membership, userId)) return "owner";
  if (row.createdBy === userId) return "creator";
  return "member";
}

function viewerAbilities(input: {
  row: CompetitionRow;
  state: CompetitionState;
  role: CompetitionViewerRole;
  userId: string;
  entry: EntryRow | undefined;
  now: Date;
}): CompetitionViewerStatus {
  const joined = Boolean(input.entry && isActiveEntry(input.entry));
  const removed = Boolean(input.entry?.removedAt);
  const isCreator = input.row.createdBy === input.userId;
  const isOwner = input.role === "owner";
  const approved = input.row.approvalStatus === "approved";
  const pending = input.row.approvalStatus === "pending";
  const joinOpen = Boolean(
    approved
    && input.state !== "ended"
    && input.state !== "cancelled"
    && input.row.joinClosesAt
    && input.now.getTime() <= input.row.joinClosesAt.getTime(),
  );
  const beforeSettlement = input.state !== "ended" && input.state !== "cancelled";
  return {
    role: input.role,
    joined,
    removed,
    canJoin: joinOpen && !joined && !removed,
    canLeave: joined && beforeSettlement,
    canCancel: approved && beforeSettlement && (isOwner || isCreator),
    canRemove: approved && beforeSettlement && (isOwner || isCreator),
    canApprove: pending && isOwner
      && !competitionStartDayHasPassed(input.row.startsAt, input.now, input.row.timeZone),
    canDecline: pending && isOwner,
    canWithdraw: pending && isCreator,
    canEdit: (pending && isCreator) || (approved && (isOwner || isCreator)),
    canResend: (input.row.approvalStatus === "declined" || input.row.approvalStatus === "expired")
      && isCreator,
  };
}

function headerStatusFor(
  row: CompetitionRow,
  state: CompetitionState,
  role: CompetitionViewerRole,
  now: Date,
) {
  const approval = asApproval(row.approvalStatus);
  if (approval === "pending") {
    return role === "owner" ? "Waiting for your approval." : "Waiting for owner approval.";
  }
  if (approval === "declined") return "Not approved.";
  if (approval === "expired") return "Expired.";
  if (state === "cancelled") {
    return isCheckInKind(row) ? "This challenge was cancelled." : "No winner was declared";
  }
  if (state === "ended") return "Results are frozen";
  if (!row.endsAt) return "";
  if (state === "scheduled") {
    return `Starts ${formatCompetitionDateRange(row.startsAt, row.startsAt, row.timeZone)}`;
  }
  const countdown = competitionCountdown({ now, endsAt: row.endsAt, timeZone: row.timeZone });
  if (countdown.kind === "grace") {
    const hours = Math.floor(countdown.msLeft / (60 * 60 * 1_000));
    const minutes = Math.max(1, Math.ceil((countdown.msLeft % (60 * 60 * 1_000)) / (60 * 1_000)));
    if (hours >= 1) return `Final results in ${hours}h`;
    return `Final results in ${minutes}m`;
  }
  if (countdown.kind === "today") return "Ends today";
  if (countdown.kind === "one_day") return "Ends in 1 day";
  return `Ends in ${countdown.n} days`;
}

async function viewerLimits(
  database: Queryable,
  input: {
    groupId: string;
    userId: string;
    isOwner: boolean;
    timeZone: string;
    now: Date;
  },
): Promise<CompetitionLimits> {
  const openCount = await countOpenApproved(database, input.groupId, input.now);
  if (input.isOwner) {
    return { nextRequestAllowedDay: null, openCount, cap: COMPETITION_OPEN_CAP };
  }
  const times = await requestTimestamps(database, input);
  const day = nextRequestAllowedDay({
    requestTimes: times,
    now: input.now,
    timeZone: input.timeZone,
  });
  return {
    nextRequestAllowedDay: day ? formatZonedYmd(day, input.timeZone) : null,
    openCount,
    cap: COMPETITION_OPEN_CAP,
  };
}

async function withCheckInListFields(input: {
  database: Queryable;
  now: Date;
  row: CompetitionRow;
  state: CompetitionState;
  entries: EntryRow[];
  summary: CompetitionSummary;
  userId: string;
}): Promise<CompetitionSummary> {
  if (!isCheckInKind(input.row)) return input.summary;
  const frozen = input.state === "ended" || input.state === "cancelled";
  const byUser = await computeCheckInProgressByUser(
    input.database,
    input.row,
    input.entries,
    input.now,
    frozen,
  );
  const member = byUser.get(input.userId);
  const length = checkInWindowLength(
    input.row.startsAt,
    input.row.endsAt,
    input.row.timeZone,
  );
  const goal = input.row.goalDays ?? length;
  const progress: HomeCompetitionCheckInProgress = {
    done: member?.done ?? 0,
    goal,
    dayNumber: checkInDayNumber(
      input.now,
      input.row.startsAt,
      input.row.endsAt,
      input.row.timeZone,
    ),
    length,
    checkedInToday: Boolean(member?.checkedInToday),
  };
  const goalHitCount = [...byUser.values()].filter(
    (item) => goal > 0 && item.done >= goal,
  ).length;
  return {
    ...input.summary,
    progress,
    ...(input.state === "ended" || input.state === "cancelled" ? { goalHitCount } : {}),
  };
}

function toSummary(input: {
  row: CompetitionRow;
  state: CompetitionState;
  membersIn: number;
  membersTotal: number;
  viewer: CompetitionViewerStatus;
  createdByDisplayName: string | null;
  ownerDisplayName: string | null;
}): CompetitionSummary {
  return {
    id: input.row.id,
    title: input.row.title,
    kind: input.row.kind as CompetitionKind,
    metric: input.row.metric as CompetitionMetric,
    sportFilter: input.row.sportFilter as CompetitionSummary["sportFilter"],
    displayUnit: input.row.displayUnit as CompetitionSummary["displayUnit"],
    minMinutesPerDay: input.row.minMinutesPerDay,
    goalDays: input.row.goalDays,
    autoCredit: input.row.autoCredit,
    allowManual: input.row.allowManual,
    startsAt: input.row.startsAt.toISOString(),
    endsAt: input.row.endsAt?.toISOString() ?? null,
    cancelledAt: input.row.cancelledAt?.toISOString() ?? null,
    timeZone: input.row.timeZone,
    state: input.state,
    approvalStatus: asApproval(input.row.approvalStatus),
    membersIn: input.membersIn,
    membersTotal: input.membersTotal,
    createdByUserId: input.row.createdBy,
    createdByDisplayName: input.createdByDisplayName,
    viewer: input.viewer,
    ownerDisplayName: input.ownerDisplayName,
  };
}

function visibleToAppLayer(row: CompetitionRow, userId: string, isOwner: boolean, now: Date) {
  const approval = asApproval(row.approvalStatus);
  if (approval === "withdrawn") return false;
  if (approval === "approved") return true;
  if (approval === "pending") return row.createdBy === userId || isOwner;
  if (approval === "declined" || approval === "expired") {
    if (row.createdBy !== userId) return false;
    return isCreatorRequestStillVisible({
      approvalStatus: approval,
      decidedAt: row.decidedAt,
      startsAt: row.startsAt,
      now,
    });
  }
  return false;
}

async function loadVisibleCompetition(
  database: Queryable,
  input: { groupId: string; competitionId: string; userId: string },
) {
  const [row] = await database
    .select()
    .from(schema.competitions)
    .where(and(
      eq(schema.competitions.id, input.competitionId),
      eq(schema.competitions.groupId, input.groupId),
      competitionVisibleToSql(input.userId, schema.competitions.id),
    ))
    .limit(1);
  return row ?? null;
}

async function frozenOrLiveStandings(input: {
  database: Queryable;
  row: CompetitionRow;
  state: CompetitionState;
  entries: EntryRow[];
  viewerId: string;
  names: Map<string, string>;
  now: Date;
  includeStandings: boolean;
  includeRemovedFooter: boolean;
}): Promise<{
  standings: CompetitionStandingRow[] | null;
  winners: CompetitionWinner[];
  removedFooter: CompetitionRemovedFooterRow[] | null;
  viewerRank: number | undefined;
  checkInProgress?: Map<string, MemberCheckInProgress>;
}> {
  if (!input.includeStandings) {
    return { standings: null, winners: [], removedFooter: null, viewerRank: undefined };
  }
  const blocked = await blockedIdsForViewer(input.database, input.viewerId);
  if (isCheckInKind(input.row)) {
    const frozen = input.state === "ended" || input.state === "cancelled";
    const progress = await computeCheckInProgressByUser(
      input.database,
      input.row,
      input.entries,
      input.now,
      frozen,
    );
    const standings = checkInStandingRows({
      progress,
      entries: input.entries,
      viewerId: input.viewerId,
      names: input.names,
      blocked,
      goalDays: input.row.goalDays,
    });
    const removedFooter = input.includeRemovedFooter
      ? input.entries
        .filter((entry) => entry.removedAt)
        .map((entry) => ({
          userId: entry.userId,
          displayName: input.names.get(entry.userId) ?? "Member",
        }))
      : null;
    return {
      standings,
      winners: [],
      removedFooter,
      viewerRank: undefined,
      checkInProgress: progress,
    };
  }
  const useFrozen = input.state === "ended" || input.state === "cancelled";
  let ranked: Array<{ userId: string; value: number; rank: number | null; tied: boolean }>;
  if (useFrozen) {
    ranked = input.entries.filter(isActiveEntry).map((entry) => ({
      userId: entry.userId,
      value: entry.finalValue ?? 0,
      rank: entry.finalRank,
      tied: false,
    }));
    const valueCounts = new Map<number | null, number>();
    for (const row of ranked) {
      valueCounts.set(row.rank, (valueCounts.get(row.rank) ?? 0) + 1);
    }
    ranked = ranked.map((row) => ({
      ...row,
      tied: row.rank != null && (valueCounts.get(row.rank) ?? 0) > 1,
    }));
  } else if (input.state === "scheduled") {
    ranked = input.entries.filter(isActiveEntry).map((entry) => ({
      userId: entry.userId,
      value: 0,
      rank: null,
      tied: false,
    }));
  } else {
    ranked = await computeLiveTotals(input.database, input.row, input.entries, input.now);
  }
  const viewerRank = ranked.find((row) => row.userId === input.viewerId)?.rank ?? undefined;
  const visibleRows = ranked.filter((row) => !blocked.has(row.userId));
  const standings: CompetitionStandingRow[] = visibleRows.map((row) => ({
    userId: row.userId,
    displayName: input.names.get(row.userId) ?? "Member",
    rank: row.rank,
    tied: row.tied,
    value: row.value,
    isViewer: row.userId === input.viewerId,
  }));
  const winners: CompetitionWinner[] = input.state === "cancelled"
    ? []
    : competitionWinners(ranked).map((row) => ({
      userId: row.userId,
      displayName: input.names.get(row.userId) ?? "Member",
      value: row.value,
    }));
  const removedFooter = input.includeRemovedFooter
    ? input.entries
      .filter((entry) => entry.removedAt)
      .map((entry) => ({
        userId: entry.userId,
        displayName: input.names.get(entry.userId) ?? "Member",
      }))
    : null;
  return { standings, winners, removedFooter, viewerRank };
}

async function assembleDetail(input: {
  database: Queryable;
  row: CompetitionRow;
  membership: { ownerId: string; role: string };
  userId: string;
  now: Date;
}): Promise<CompetitionDetail> {
  const state = derivedState(input.row, input.now);
  const entries = await loadEntries(input.database, input.row.id);
  const membersTotal = await countActiveMembers(input.database, input.row.groupId);
  const names = await userNames(
    input.database,
    [input.row.createdBy, input.membership.ownerId, ...entries.map((entry) => entry.userId)]
      .filter((id): id is string => Boolean(id)),
  );
  const entry = entries.find((item) => item.userId === input.userId);
  const role = viewerRole(input.row, input.membership, input.userId);
  const viewer = viewerAbilities({
    row: input.row,
    state,
    role,
    userId: input.userId,
    entry,
    now: input.now,
  });
  const joined = viewer.joined;
  const approved = asApproval(input.row.approvalStatus) === "approved";
  const ranked = await frozenOrLiveStandings({
    database: input.database,
    row: input.row,
    state,
    entries,
    viewerId: input.userId,
    names,
    now: input.now,
    includeStandings: approved && (joined || isCheckInKind(input.row)),
    includeRemovedFooter: role === "owner" || role === "creator",
  });
  if (ranked.viewerRank != null) viewer.rank = ranked.viewerRank;
  const checkInProgress = ranked.checkInProgress?.get(input.userId);
  Object.assign(viewer, memberCheckInAbilities({
    row: input.row,
    state,
    joined,
    progress: checkInProgress,
    now: input.now,
  }));
  const limits = await viewerLimits(input.database, {
    groupId: input.row.groupId,
    userId: input.userId,
    isOwner: role === "owner",
    timeZone: input.row.timeZone,
    now: input.now,
  });
  const extras = isCheckInKind(input.row) && approved
    ? {
      todayState: todayStateFromProgress(checkInProgress),
      yesterdayOpen: Boolean(viewer.canCheckInYesterday),
      goalHit: (checkInProgress?.done ?? 0) >= (input.row.goalDays ?? Number.POSITIVE_INFINITY)
        && (input.row.goalDays ?? 0) > 0,
    }
    : {};
  return {
    ...toSummary({
      row: input.row,
      state,
      membersIn: entries.filter(isActiveEntry).length,
      membersTotal,
      viewer,
      createdByDisplayName: input.row.createdBy
        ? names.get(input.row.createdBy) ?? null
        : null,
      ownerDisplayName: names.get(input.membership.ownerId) ?? null,
    }),
    headerStatus: headerStatusFor(input.row, state, role, input.now),
    standings: ranked.standings,
    winners: ranked.winners,
    removedFooter: ranked.removedFooter,
    limits,
    ...extras,
  };
}

function insertValues(input: CreateCompetitionInput, extra: {
  groupId: string;
  createdBy: string;
  approvalStatus: "pending" | "approved";
  decidedBy: string | null;
  decidedAt: Date | null;
  now: Date;
}) {
  const startsAt = new Date(input.startsAt);
  const endsAt = input.endsAt ? new Date(input.endsAt) : null;
  const creditClosesAt = competitionCreditClosesAt(endsAt);
  const state = extra.approvalStatus === "approved"
    ? deriveCompetitionState({
      now: extra.now,
      startsAt,
      endsAt,
      creditClosesAt,
      cancelledAt: null,
      settledAt: null,
    })
    : "scheduled" as const;
  return {
    groupId: extra.groupId,
    createdBy: extra.createdBy,
    title: input.title.trim(),
    kind: input.kind,
    metric: input.metric,
    sportFilter: input.sportFilter ?? null,
    minMinutesPerDay: input.minMinutesPerDay ?? null,
    targetValue: input.targetValue ?? null,
    movementId: input.movementId ?? null,
    movementName: input.movementName ?? null,
    prKey: input.prKey ?? null,
    displayUnit: input.metric === "distance" ? (input.displayUnit ?? "mi") : input.displayUnit ?? null,
    goalDays: input.kind === "checkin" ? input.goalDays ?? null : null,
    autoCredit: input.kind === "checkin" ? true : false,
    allowManual: input.kind === "checkin" ? input.allowManual ?? true : true,
    timeZone: input.timeZone,
    startsAt,
    endsAt,
    joinClosesAt: competitionJoinClosesAt(startsAt),
    creditClosesAt,
    state,
    approvalStatus: extra.approvalStatus,
    requestedAt: extra.now,
    decidedAt: extra.decidedAt,
    decidedBy: extra.decidedBy,
    createdAt: extra.now,
    updatedAt: extra.now,
  };
}

export async function createCompetitionForMember(input: {
  userId: string;
  groupId: string;
  data: CreateCompetitionInput;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  if (!isKindEnabledInP1(input.data.kind)) throw conflict("kind_not_enabled");
  assertStartDayAllowed(new Date(input.data.startsAt), now, input.data.timeZone);
  try {
    return await getDatabase().transaction(async (transaction) => {
      const membership = await requireOpenCrewMember(transaction, input);
      if (!membership) return null;
      const owner = isCurrentOwner(membership, input.userId);
      const crew = await lockCrew(transaction, input.groupId);
      if (!crew || crew.closedAt) return null;
      if (owner) {
        const openCount = await countOpenApproved(transaction, input.groupId, now);
        if (openCount >= COMPETITION_OPEN_CAP) throw conflict("competition_cap_reached");
      } else {
        await assertMemberRequestLimits(transaction, {
          groupId: input.groupId,
          userId: input.userId,
          timeZone: input.data.timeZone,
          now,
        });
      }
      const [created] = await transaction
        .insert(schema.competitions)
        .values(insertValues(input.data, {
          groupId: input.groupId,
          createdBy: input.userId,
          approvalStatus: owner ? "approved" : "pending",
          decidedBy: owner ? input.userId : null,
          decidedAt: owner ? now : null,
          now,
        }))
        .returning();
      if (!created) throw new Error("Competition could not be created");
      if (owner) {
        await transaction.insert(schema.competitionEntries).values({
          competitionId: created.id,
          userId: input.userId,
          groupId: input.groupId,
          joinedAt: now,
        });
      }
      return assembleDetail({
        database: transaction,
        row: created,
        membership,
        userId: input.userId,
        now,
      });
    });
  } catch (error) {
    if (isPendingUniqueViolation(error)) throw conflict("request_pending_exists");
    throw error;
  }
}

export async function listCompetitionsForMember(input: {
  userId: string;
  groupId: string;
  now?: Date;
  state?: CompetitionListState;
}): Promise<CompetitionListResponse | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  const membership = await requireOpenCrewMember(getDatabase(), input);
  if (!membership) return null;
  await touchCrewCompetitions(input.groupId, now);
  const owner = isCurrentOwner(membership, input.userId);
  const rows = await getDatabase()
    .select()
    .from(schema.competitions)
    .where(and(
      eq(schema.competitions.groupId, input.groupId),
      competitionVisibleToSql(input.userId, schema.competitions.id),
    ))
    .orderBy(asc(schema.competitions.startsAt), asc(schema.competitions.requestedAt));
  const visible = rows.filter((row) => visibleToAppLayer(row, input.userId, owner, now));
  const membersTotal = await countActiveMembers(getDatabase(), input.groupId);
  const allEntries = visible.length
    ? await getDatabase()
      .select()
      .from(schema.competitionEntries)
      .where(inArray(
        schema.competitionEntries.competitionId,
        visible.map((row) => row.id),
      ))
    : [];
  const entriesByCompetition = new Map<string, EntryRow[]>();
  for (const entry of allEntries) {
    const list = entriesByCompetition.get(entry.competitionId) ?? [];
    list.push(entry);
    entriesByCompetition.set(entry.competitionId, list);
  }
  const creatorIds = visible.map((row) => row.createdBy).filter((id): id is string => Boolean(id));
  const names = await userNames(getDatabase(), [...new Set([...creatorIds, membership.ownerId])]);
  const ownerDisplayName = names.get(membership.ownerId) ?? null;
  const empty: CompetitionListResponse = {
    requests: [],
    myRequests: [],
    live: [],
    starting: [],
    ended: [],
    cancelled: [],
    ownerDisplayName,
    viewerRole: crewViewerRole(membership, input.userId),
  };
  for (const row of visible) {
    const state = derivedState(row, now);
    const entries = entriesByCompetition.get(row.id) ?? [];
    const entry = entries.find((item) => item.userId === input.userId);
    const role = viewerRole(row, membership, input.userId);
    const viewer = viewerAbilities({
      row, state, role, userId: input.userId, entry, now,
    });
    if (
      asApproval(row.approvalStatus) === "approved"
      && viewer.joined
      && state !== "scheduled"
      && !isCheckInKind(row)
    ) {
      const ranked = await frozenOrLiveStandings({
        database: getDatabase(),
        row,
        state,
        entries,
        viewerId: input.userId,
        names,
        now,
        includeStandings: true,
        includeRemovedFooter: false,
      });
      if (ranked.viewerRank != null) viewer.rank = ranked.viewerRank;
    }
    const summary = await withCheckInListFields({
      database: getDatabase(),
      now,
      row,
      state,
      entries,
      summary: toSummary({
        row,
        state,
        membersIn: entries.filter(isActiveEntry).length,
        membersTotal,
        viewer,
        createdByDisplayName: row.createdBy ? names.get(row.createdBy) ?? null : null,
        ownerDisplayName,
      }),
      userId: input.userId,
    });
    const approval = asApproval(row.approvalStatus);
    if (approval === "pending" && owner) empty.requests.push(summary);
    if (
      (approval === "pending" || approval === "declined" || approval === "expired")
      && row.createdBy === input.userId
    ) {
      empty.myRequests.push(summary);
    }
    if (approval !== "approved") continue;
    if (state === "scheduled") empty.starting.push(summary);
    else if (state === "active" || state === "settling") empty.live.push(summary);
    else if (state === "ended") empty.ended.push(summary);
    else if (state === "cancelled") empty.cancelled.push(summary);
  }
  if (input.state === "open") {
    empty.ended = [];
    empty.cancelled = [];
  } else if (input.state === "ended") {
    empty.requests = [];
    empty.myRequests = [];
    empty.live = [];
    empty.starting = [];
  }
  return empty;
}

export async function getCompetitionDetailForMember(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership) return null;
    const [locked] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!locked) return null;
    const expired = await expireOneIfNeeded(transaction, locked, now);
    const settled = await settleLockedCompetition(transaction, expired, now);
    const visible = await loadVisibleCompetition(transaction, {
      groupId: input.groupId,
      competitionId: settled.id,
      userId: input.userId,
    });
    if (!visible) return null;
    const owner = isCurrentOwner(membership, input.userId);
    if (!visibleToAppLayer(visible, input.userId, owner, now)) return null;
    return assembleDetail({
      database: transaction,
      row: visible,
      membership,
      userId: input.userId,
      now,
    });
  });
}

export async function updateCompetitionForMember(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  data: CreateCompetitionInput | { title: string };
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row) return null;
    const expired = await expireOneIfNeeded(transaction, row, now);
    const owner = isCurrentOwner(membership, input.userId);
    if (!visibleToAppLayer(expired, input.userId, owner, now)) return null;
    const isCreator = expired.createdBy === input.userId;
    if (expired.approvalStatus === "pending") {
      if (!isCreator) return null;
      if (!("kind" in input.data)) return null;
      if (!isKindEnabledInP1(input.data.kind)) throw conflict("kind_not_enabled");
      assertStartDayAllowed(new Date(input.data.startsAt), now, input.data.timeZone);
      const values = insertValues(input.data, {
        groupId: input.groupId,
        createdBy: input.userId,
        approvalStatus: "pending",
        decidedBy: null,
        decidedAt: null,
        now,
      });
      const [updated] = await transaction
        .update(schema.competitions)
        .set({
          title: values.title,
          kind: values.kind,
          metric: values.metric,
          sportFilter: values.sportFilter,
          minMinutesPerDay: values.minMinutesPerDay,
          targetValue: values.targetValue,
          movementId: values.movementId,
          movementName: values.movementName,
          prKey: values.prKey,
          displayUnit: values.displayUnit,
          goalDays: values.goalDays,
          autoCredit: values.autoCredit,
          allowManual: values.allowManual,
          timeZone: values.timeZone,
          startsAt: values.startsAt,
          endsAt: values.endsAt,
          joinClosesAt: values.joinClosesAt,
          creditClosesAt: values.creditClosesAt,
          updatedAt: now,
        })
        .where(eq(schema.competitions.id, expired.id))
        .returning();
      if (!updated) return null;
      return assembleDetail({
        database: transaction,
        row: updated,
        membership,
        userId: input.userId,
        now,
      });
    }
    if (expired.approvalStatus !== "approved") return null;
    if (!isCreator && !owner) return null;
    if (!("title" in input.data)) return null;
    const [updated] = await transaction
      .update(schema.competitions)
      .set({ title: input.data.title.trim(), updatedAt: now })
      .where(eq(schema.competitions.id, expired.id))
      .returning();
    if (!updated) return null;
    return assembleDetail({
      database: transaction,
      row: updated,
      membership,
      userId: input.userId,
      now,
    });
  });
}

export async function approveCompetitionForOwner(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership || !isCurrentOwner(membership, input.userId)) return null;
    const crew = await lockCrew(transaction, input.groupId);
    if (!crew || crew.closedAt) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row) return null;
    if (row.approvalStatus !== "pending") {
      if (row.approvalStatus === "approved" && row.decidedBy === input.userId) {
        return assembleDetail({
          database: transaction,
          row,
          membership,
          userId: input.userId,
          now,
        });
      }
      return null;
    }
    if (competitionStartDayHasPassed(row.startsAt, now, row.timeZone)) {
      await transaction
        .update(schema.competitions)
        .set({ approvalStatus: "expired", updatedAt: now })
        .where(and(
          eq(schema.competitions.id, row.id),
          eq(schema.competitions.approvalStatus, "pending"),
        ));
      throw conflict("start_in_past");
    }
    const openCount = await countOpenApproved(transaction, input.groupId, now);
    if (openCount >= COMPETITION_OPEN_CAP) throw conflict("competition_cap_reached");
    const nextState = deriveCompetitionState({
      now,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      creditClosesAt: row.creditClosesAt,
      cancelledAt: row.cancelledAt,
      settledAt: row.settledAt,
    });
    const [updated] = await transaction
      .update(schema.competitions)
      .set({
        approvalStatus: "approved",
        decidedAt: now,
        decidedBy: input.userId,
        state: nextState,
        updatedAt: now,
      })
      .where(and(
        eq(schema.competitions.id, row.id),
        eq(schema.competitions.approvalStatus, "pending"),
      ))
      .returning();
    if (!updated) {
      const [again] = await transaction
        .select()
        .from(schema.competitions)
        .where(eq(schema.competitions.id, row.id))
        .limit(1);
      if (again?.approvalStatus === "approved") {
        return assembleDetail({
          database: transaction,
          row: again,
          membership,
          userId: input.userId,
          now,
        });
      }
      return null;
    }
    if (updated.createdBy) {
      const [creator] = await transaction
        .select({ userId: schema.groupMembers.userId })
        .from(schema.groupMembers)
        .where(and(
          eq(schema.groupMembers.groupId, input.groupId),
          eq(schema.groupMembers.userId, updated.createdBy),
          activeMembership,
        ))
        .limit(1);
      if (creator) {
        await transaction
          .insert(schema.competitionEntries)
          .values({
            competitionId: updated.id,
            userId: creator.userId,
            groupId: input.groupId,
            joinedAt: now,
          })
          .onConflictDoNothing({
            target: [
              schema.competitionEntries.competitionId,
              schema.competitionEntries.userId,
            ],
          });
      }
    }
    return assembleDetail({
      database: transaction,
      row: updated,
      membership,
      userId: input.userId,
      now,
    });
  });
}

export async function declineCompetitionForOwner(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership || !isCurrentOwner(membership, input.userId)) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row || row.approvalStatus !== "pending") return null;
    const [updated] = await transaction
      .update(schema.competitions)
      .set({
        approvalStatus: "declined",
        decidedAt: now,
        decidedBy: input.userId,
        updatedAt: now,
      })
      .where(and(
        eq(schema.competitions.id, row.id),
        eq(schema.competitions.approvalStatus, "pending"),
      ))
      .returning();
    if (!updated) return null;
    return assembleDetail({
      database: transaction,
      row: updated,
      membership,
      userId: input.userId,
      now,
    });
  });
}

export async function withdrawCompetitionRequest(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  now?: Date;
}): Promise<{ withdrawn: true } | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row || row.createdBy !== input.userId || row.approvalStatus !== "pending") return null;
    await transaction
      .update(schema.competitions)
      .set({ approvalStatus: "withdrawn", updatedAt: now })
      .where(and(
        eq(schema.competitions.id, row.id),
        eq(schema.competitions.approvalStatus, "pending"),
      ));
    return { withdrawn: true as const };
  });
}

export async function resendCompetitionRequest(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  data: CreateCompetitionInput;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  if (!isKindEnabledInP1(input.data.kind)) throw conflict("kind_not_enabled");
  assertStartDayAllowed(new Date(input.data.startsAt), now, input.data.timeZone);
  try {
    return await getDatabase().transaction(async (transaction) => {
      const membership = await requireOpenCrewMember(transaction, input);
      if (!membership) return null;
      const [row] = await transaction
        .select()
        .from(schema.competitions)
        .where(and(
          eq(schema.competitions.id, input.competitionId),
          eq(schema.competitions.groupId, input.groupId),
        ))
        .limit(1)
        .for("update");
      if (!row || row.createdBy !== input.userId) return null;
      if (row.approvalStatus !== "declined" && row.approvalStatus !== "expired") return null;
      if (!isCreatorRequestStillVisible({
        approvalStatus: row.approvalStatus,
        decidedAt: row.decidedAt,
        startsAt: row.startsAt,
        now,
      })) return null;
      await assertMemberRequestLimits(transaction, {
        groupId: input.groupId,
        userId: input.userId,
        timeZone: input.data.timeZone,
        now,
      });
      const [created] = await transaction
        .insert(schema.competitions)
        .values(insertValues(input.data, {
          groupId: input.groupId,
          createdBy: input.userId,
          approvalStatus: "pending",
          decidedBy: null,
          decidedAt: null,
          now,
        }))
        .returning();
      if (!created) throw new Error("Competition request could not be resent");
      await transaction
        .update(schema.competitions)
        .set({ approvalStatus: "withdrawn", updatedAt: now })
        .where(eq(schema.competitions.id, row.id));
      return assembleDetail({
        database: transaction,
        row: created,
        membership,
        userId: input.userId,
        now,
      });
    });
  } catch (error) {
    if (isPendingUniqueViolation(error)) throw conflict("request_pending_exists");
    throw error;
  }
}

export async function joinCompetitionForMember(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row) return null;
    const owner = isCurrentOwner(membership, input.userId);
    if (!visibleToAppLayer(row, input.userId, owner, now)) return null;
    if (row.approvalStatus !== "approved") return null;
    const state = derivedState(row, now);
    if (state === "cancelled" || state === "ended") throw conflict("already_settled");
    const [entry] = await transaction
      .select()
      .from(schema.competitionEntries)
      .where(and(
        eq(schema.competitionEntries.competitionId, row.id),
        eq(schema.competitionEntries.userId, input.userId),
      ))
      .limit(1)
      .for("update");
    if (entry?.removedAt) throw conflict("already_removed");
    if (!row.joinClosesAt || now.getTime() > row.joinClosesAt.getTime()) {
      throw conflict("join_closed");
    }
    if (entry && isActiveEntry(entry)) {
      return assembleDetail({
        database: transaction, row, membership, userId: input.userId, now,
      });
    }
    if (entry) {
      await transaction
        .update(schema.competitionEntries)
        .set({ joinedAt: now, withdrawnAt: null })
        .where(and(
          eq(schema.competitionEntries.competitionId, row.id),
          eq(schema.competitionEntries.userId, input.userId),
        ));
    } else {
      await transaction.insert(schema.competitionEntries).values({
        competitionId: row.id,
        userId: input.userId,
        groupId: input.groupId,
        joinedAt: now,
      });
    }
    return assembleDetail({
      database: transaction, row, membership, userId: input.userId, now,
    });
  });
}

export async function leaveCompetitionForMember(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row) return null;
    const owner = isCurrentOwner(membership, input.userId);
    if (!visibleToAppLayer(row, input.userId, owner, now)) return null;
    if (row.approvalStatus !== "approved") return null;
    const state = derivedState(row, now);
    if (state === "ended" || state === "cancelled") throw conflict("already_settled");
    const [entry] = await transaction
      .select()
      .from(schema.competitionEntries)
      .where(and(
        eq(schema.competitionEntries.competitionId, row.id),
        eq(schema.competitionEntries.userId, input.userId),
      ))
      .limit(1)
      .for("update");
    if (!entry || entry.removedAt) {
      return assembleDetail({
        database: transaction, row, membership, userId: input.userId, now,
      });
    }
    if (!entry.withdrawnAt) {
      await transaction
        .update(schema.competitionEntries)
        .set({ withdrawnAt: now })
        .where(and(
          eq(schema.competitionEntries.competitionId, row.id),
          eq(schema.competitionEntries.userId, input.userId),
        ));
    }
    return assembleDetail({
      database: transaction, row, membership, userId: input.userId, now,
    });
  });
}

export async function cancelCompetitionForMember(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row) return null;
    const owner = isCurrentOwner(membership, input.userId);
    const isCreator = row.createdBy === input.userId;
    if (!visibleToAppLayer(row, input.userId, owner, now)) return null;
    if (row.approvalStatus !== "approved") return null;
    if (!owner && !isCreator) return null;
    if (row.cancelledAt) throw conflict("already_settled");
    if (row.settledAt) throw conflict("already_settled");
    const state = derivedState(row, now);
    if (state === "ended") throw conflict("already_settled");
    const entries = await loadEntries(transaction, row.id);
    if (isCheckInKind(row)) {
      await snapshotCheckInProgress(transaction, row, entries, now);
    } else {
      const ranked = await computeLiveTotals(transaction, row, entries, now);
      const byUser = new Map(ranked.map((item) => [item.userId, item]));
      for (const entry of entries.filter(isActiveEntry)) {
        const rankedRow = byUser.get(entry.userId);
        await transaction
          .update(schema.competitionEntries)
          .set({
            finalValue: rankedRow?.value ?? 0,
            finalRank: rankedRow?.rank ?? null,
          })
          .where(and(
            eq(schema.competitionEntries.competitionId, row.id),
            eq(schema.competitionEntries.userId, entry.userId),
          ));
      }
    }
    const [updated] = await transaction
      .update(schema.competitions)
      .set({
        state: "cancelled",
        cancelledAt: now,
        updatedAt: now,
      })
      .where(and(
        eq(schema.competitions.id, row.id),
        isNull(schema.competitions.cancelledAt),
        isNull(schema.competitions.settledAt),
      ))
      .returning();
    if (!updated) throw conflict("already_settled");
    return assembleDetail({
      database: transaction,
      row: updated,
      membership,
      userId: input.userId,
      now,
    });
  });
}

export async function removeCompetitionEntryForMember(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  targetUserId: string;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  if (input.userId === input.targetUserId) return null;
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row) return null;
    const owner = isCurrentOwner(membership, input.userId);
    const isCreator = row.createdBy === input.userId;
    if (!visibleToAppLayer(row, input.userId, owner, now)) return null;
    if (row.approvalStatus !== "approved") return null;
    if (!owner && !isCreator) return null;
    const state = derivedState(row, now);
    if (state === "ended" || state === "cancelled") throw conflict("already_settled");
    const [entry] = await transaction
      .select()
      .from(schema.competitionEntries)
      .where(and(
        eq(schema.competitionEntries.competitionId, row.id),
        eq(schema.competitionEntries.userId, input.targetUserId),
      ))
      .limit(1)
      .for("update");
    if (!entry) return null;
    if (!entry.removedAt) {
      await transaction
        .update(schema.competitionEntries)
        .set({
          removedAt: now,
          removedBy: input.userId,
          withdrawnAt: entry.withdrawnAt ?? now,
        })
        .where(and(
          eq(schema.competitionEntries.competitionId, row.id),
          eq(schema.competitionEntries.userId, input.targetUserId),
        ));
    }
    return assembleDetail({
      database: transaction, row, membership, userId: input.userId, now,
    });
  });
}

export async function checkInForMember(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  which: CheckInWhich;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  try {
    return await getDatabase().transaction(async (transaction) => {
      const membership = await requireOpenCrewMember(transaction, input);
      if (!membership) return null;
      const [row] = await transaction
        .select()
        .from(schema.competitions)
        .where(and(
          eq(schema.competitions.id, input.competitionId),
          eq(schema.competitions.groupId, input.groupId),
        ))
        .limit(1)
        .for("update");
      if (!row) return null;
      const owner = isCurrentOwner(membership, input.userId);
      if (!visibleToAppLayer(row, input.userId, owner, now)) return null;
      if (!isCheckInKind(row) || asApproval(row.approvalStatus) !== "approved") {
        throw conflict("checkin_not_allowed");
      }
      const state = derivedState(row, now);
      const entries = await loadEntries(transaction, row.id);
      const entry = entries.find((item) => item.userId === input.userId);
      if (!entry || !isActiveEntry(entry)) throw conflict("checkin_not_joined");
      if (!row.allowManual) throw conflict("checkin_manual_disabled");
      const ymd = resolveManualCheckInDate(row, state, input.which, now);
      const frozen = state === "ended" || state === "cancelled";
      const progress = await computeCheckInProgressByUser(
        transaction, row, entries, now, frozen,
      );
      const member = progress.get(input.userId);
      if (member?.dates.includes(ymd)) throw conflict("checkin_already_done");
      await transaction.insert(schema.competitionCheckins).values({
        competitionId: row.id,
        userId: input.userId,
        groupId: input.groupId,
        localDate: ymd,
        source: "manual",
        workoutId: null,
      });
      return assembleDetail({
        database: transaction, row, membership, userId: input.userId, now,
      });
    });
  } catch (error) {
    if (isCheckInUniqueViolation(error)) throw conflict("checkin_already_done");
    throw error;
  }
}

export async function undoCheckInForMember(input: {
  userId: string;
  groupId: string;
  competitionId: string;
  which: CheckInWhich;
  now?: Date;
}): Promise<CompetitionDetail | null> {
  if (!await competitionsAvailable()) return null;
  const now = input.now ?? new Date();
  return getDatabase().transaction(async (transaction) => {
    const membership = await requireOpenCrewMember(transaction, input);
    if (!membership) return null;
    const [row] = await transaction
      .select()
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.id, input.competitionId),
        eq(schema.competitions.groupId, input.groupId),
      ))
      .limit(1)
      .for("update");
    if (!row) return null;
    const owner = isCurrentOwner(membership, input.userId);
    if (!visibleToAppLayer(row, input.userId, owner, now)) return null;
    if (!isCheckInKind(row) || asApproval(row.approvalStatus) !== "approved") {
      throw conflict("checkin_not_allowed");
    }
    const state = derivedState(row, now);
    const entries = await loadEntries(transaction, row.id);
    const entry = entries.find((item) => item.userId === input.userId);
    if (!entry || !isActiveEntry(entry)) throw conflict("checkin_not_joined");
    const ymd = resolveManualCheckInDate(row, state, input.which, now);
    const [existing] = await transaction
      .select({
        source: schema.competitionCheckins.source,
      })
      .from(schema.competitionCheckins)
      .where(and(
        eq(schema.competitionCheckins.competitionId, row.id),
        eq(schema.competitionCheckins.userId, input.userId),
        eq(schema.competitionCheckins.localDate, ymd),
      ))
      .limit(1)
      .for("update");
    if (!existing || existing.source !== "manual") {
      throw conflict("checkin_not_allowed");
    }
    await transaction
      .delete(schema.competitionCheckins)
      .where(and(
        eq(schema.competitionCheckins.competitionId, row.id),
        eq(schema.competitionCheckins.userId, input.userId),
        eq(schema.competitionCheckins.localDate, ymd),
        eq(schema.competitionCheckins.source, "manual"),
      ));
    return assembleDetail({
      database: transaction, row, membership, userId: input.userId, now,
    });
  });
}

export async function listCheckInCreditsForSessions(input: {
  groupId: string;
  sessionIds: string[];
  now?: Date;
}): Promise<Map<string, { title: string; day: number }>> {
  const credits = new Map<string, { title: string; day: number; startsAt: number; id: string }>();
  if (!input.sessionIds.length) return new Map();
  if (!await competitionsAvailable()) return new Map();
  const now = input.now ?? new Date();
  const database = getDatabase();
  const challenges = await database
    .select()
    .from(schema.competitions)
    .where(and(
      eq(schema.competitions.groupId, input.groupId),
      eq(schema.competitions.kind, "checkin"),
      eq(schema.competitions.approvalStatus, "approved"),
      eq(schema.competitions.autoCredit, true),
      isNull(schema.competitions.cancelledAt),
    ));
  if (!challenges.length) return new Map();

  const entries = await database
    .select()
    .from(schema.competitionEntries)
    .where(inArray(
      schema.competitionEntries.competitionId,
      challenges.map((row) => row.id),
    ));
  const stored = await database
    .select({
      competitionId: schema.competitionCheckins.competitionId,
      userId: schema.competitionCheckins.userId,
      localDate: schema.competitionCheckins.localDate,
      source: schema.competitionCheckins.source,
      workoutId: schema.competitionCheckins.workoutId,
    })
    .from(schema.competitionCheckins)
    .where(inArray(
      schema.competitionCheckins.competitionId,
      challenges.map((row) => row.id),
    ));

  const live = challenges.filter((row) => !row.settledAt);
  const boundingStarts = live.reduce(
    (earliest, row) => (row.startsAt.getTime() < earliest ? row.startsAt.getTime() : earliest),
    Number.POSITIVE_INFINITY,
  );
  const liveUserIds = [...new Set(
    entries
      .filter((entry) => live.some((row) => row.id === entry.competitionId) && isActiveEntry(entry))
      .map((entry) => entry.userId),
  )];
  const sessions = live.length && liveUserIds.length && Number.isFinite(boundingStarts)
    ? await loadCreditSessions(database, {
      groupId: input.groupId,
      userIds: liveUserIds,
      startsAt: new Date(boundingStarts),
      endsAt: null,
      creditClosesAt: null,
    })
    : [];
  const sessionsByUser = new Map<string, CompetitionCreditSession[]>();
  for (const session of sessions) {
    const list = sessionsByUser.get(session.userId) ?? [];
    list.push(session);
    sessionsByUser.set(session.userId, list);
  }
  const sessionIdSet = new Set(input.sessionIds);

  function consider(sessionId: string, title: string, day: number, startsAt: Date, id: string) {
    if (!sessionIdSet.has(sessionId)) return;
    const existing = credits.get(sessionId);
    if (
      existing
      && (existing.startsAt < startsAt.getTime()
        || (existing.startsAt === startsAt.getTime() && existing.id < id))
    ) {
      return;
    }
    credits.set(sessionId, { title, day, startsAt: startsAt.getTime(), id });
  }

  for (const challenge of challenges) {
    const frozen = Boolean(challenge.settledAt);
    const challengeEntries = entries.filter(
      (entry) => entry.competitionId === challenge.id && isActiveEntry(entry),
    );
    if (frozen) {
      for (const row of stored) {
        if (row.competitionId !== challenge.id || row.source !== "workout" || !row.workoutId) {
          continue;
        }
        const localDate = checkInLocalDate(row.localDate);
        const day = checkInDayNumberForLocalDate(
          localDate,
          challenge.startsAt,
          challenge.endsAt,
          challenge.timeZone,
        );
        consider(row.workoutId, challenge.title, day, challenge.startsAt, challenge.id);
      }
      continue;
    }
    for (const entry of challengeEntries) {
      const autoDays = autoCheckInDaysFromSessions({
        sessions: sessionsByUser.get(entry.userId) ?? [],
        sportFilter: challenge.sportFilter,
        window: {
          startsAt: challenge.startsAt,
          endsAt: challenge.endsAt,
          creditClosesAt: challenge.creditClosesAt,
          joinedAt: entry.joinedAt,
        },
        timeZone: challenge.timeZone,
        now,
      });
      for (const day of autoDays) {
        const dayNumber = checkInDayNumber(
          day.session.occurredAt,
          challenge.startsAt,
          challenge.endsAt,
          challenge.timeZone,
        );
        consider(day.session.id, challenge.title, dayNumber, challenge.startsAt, challenge.id);
      }
    }
  }

  return new Map(
    [...credits.entries()].map(([sessionId, credit]) => [
      sessionId,
      { title: credit.title, day: credit.day },
    ]),
  );
}

export async function getHomeCompetitionFields(input: {
  groupId: string;
  viewerUserId: string;
  isOwner: boolean;
  now?: Date;
}): Promise<{ competitions?: HomeCompetitionRow[]; competitionRequestCount?: number }> {
  if (!await competitionsAvailable()) return {};
  const now = input.now ?? new Date();
  const membership = await requireOpenCrewMember(getDatabase(), {
    groupId: input.groupId,
    userId: input.viewerUserId,
  });
  if (!membership) return {};
  await touchCrewCompetitions(input.groupId, now);
  const fields: { competitions?: HomeCompetitionRow[]; competitionRequestCount?: number } = {};
  if (input.isOwner || isCurrentOwner(membership, input.viewerUserId)) {
    const [pending] = await getDatabase()
      .select({ value: count() })
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.groupId, input.groupId),
        eq(schema.competitions.approvalStatus, "pending"),
      ));
    const pendingCount = pending?.value ?? 0;
    if (pendingCount >= 1) fields.competitionRequestCount = pendingCount;
  }
  const joined = await getDatabase()
    .select({
      competition: schema.competitions,
      entry: schema.competitionEntries,
    })
    .from(schema.competitionEntries)
    .innerJoin(
      schema.competitions,
      eq(schema.competitionEntries.competitionId, schema.competitions.id),
    )
    .where(and(
      eq(schema.competitions.groupId, input.groupId),
      eq(schema.competitionEntries.userId, input.viewerUserId),
      eq(schema.competitions.approvalStatus, "approved"),
      isNull(schema.competitionEntries.withdrawnAt),
      isNull(schema.competitionEntries.removedAt),
    ))
    .orderBy(asc(schema.competitions.endsAt), asc(schema.competitions.startsAt));
  const open = joined
    .filter((row) => isOpenCompetitionState(derivedState(row.competition, now)))
    .slice(0, 2);
  if (!open.length) return fields;
  const rows: HomeCompetitionRow[] = [];
  for (const item of open) {
    const state = derivedState(item.competition, now);
    let rank: number | null = null;
    let progress: HomeCompetitionCheckInProgress | undefined;
    if (isCheckInKind(item.competition)) {
      const entries = await loadEntries(getDatabase(), item.competition.id);
      const frozen = state === "ended" || state === "cancelled";
      const byUser = await computeCheckInProgressByUser(
        getDatabase(),
        item.competition,
        entries,
        now,
        frozen,
      );
      const member = byUser.get(input.viewerUserId);
      progress = {
        done: member?.done ?? 0,
        goal: item.competition.goalDays ?? 0,
        dayNumber: checkInDayNumber(
          now,
          item.competition.startsAt,
          item.competition.endsAt,
          item.competition.timeZone,
        ),
        length: checkInWindowLength(
          item.competition.startsAt,
          item.competition.endsAt,
          item.competition.timeZone,
        ),
        checkedInToday: Boolean(member?.checkedInToday),
      };
    } else if (state !== "scheduled") {
      const entries = await loadEntries(getDatabase(), item.competition.id);
      const ranked = await computeLiveTotals(getDatabase(), item.competition, entries, now);
      rank = ranked.find((row) => row.userId === input.viewerUserId)?.rank ?? null;
    }
    rows.push({
      title: item.competition.title,
      id: item.competition.id,
      rank,
      endsAt: item.competition.endsAt?.toISOString() ?? null,
      startsAt: item.competition.startsAt.toISOString(),
      state,
      kind: item.competition.kind as CompetitionKind,
      ...(progress ? { progress } : {}),
    });
  }
  fields.competitions = rows;
  return fields;
}

export async function getBoardCompetitionFields(input: {
  groupId: string;
  viewerUserId: string;
  now?: Date;
}): Promise<{ competitionCount?: number; competitionRequestCount?: number }> {
  if (!await competitionsAvailable()) return {};
  const now = input.now ?? new Date();
  const membership = await requireOpenCrewMember(getDatabase(), {
    groupId: input.groupId,
    userId: input.viewerUserId,
  });
  if (!membership) return {};
  await touchCrewCompetitions(input.groupId, now);
  const competitionCount = await countOpenApproved(getDatabase(), input.groupId, now);
  const fields: { competitionCount?: number; competitionRequestCount?: number } = {
    competitionCount,
  };
  if (isCurrentOwner(membership, input.viewerUserId)) {
    const [pending] = await getDatabase()
      .select({ value: count() })
      .from(schema.competitions)
      .where(and(
        eq(schema.competitions.groupId, input.groupId),
        eq(schema.competitions.approvalStatus, "pending"),
      ));
    const pendingCount = pending?.value ?? 0;
    if (pendingCount >= 1) fields.competitionRequestCount = pendingCount;
  }
  return fields;
}

export async function withdrawMemberCompetitionState(
  transaction: DatabaseTransaction,
  input: { groupId: string; userId: string; now?: Date },
) {
  if (!await competitionsTablesPresent(transaction)) return;
  const now = input.now ?? new Date();
  await transaction
    .update(schema.competitionEntries)
    .set({ withdrawnAt: now })
    .where(and(
      eq(schema.competitionEntries.groupId, input.groupId),
      eq(schema.competitionEntries.userId, input.userId),
      isNull(schema.competitionEntries.withdrawnAt),
      isNull(schema.competitionEntries.removedAt),
    ));
  await transaction
    .update(schema.competitions)
    .set({ approvalStatus: "withdrawn", updatedAt: now })
    .where(and(
      eq(schema.competitions.groupId, input.groupId),
      eq(schema.competitions.createdBy, input.userId),
      eq(schema.competitions.approvalStatus, "pending"),
    ));
}

export async function withdrawCrewPendingCompetitions(
  transaction: DatabaseTransaction,
  groupId: string,
  now = new Date(),
) {
  if (!await competitionsTablesPresent(transaction)) return;
  await transaction
    .update(schema.competitions)
    .set({ approvalStatus: "withdrawn", updatedAt: now })
    .where(and(
      eq(schema.competitions.groupId, groupId),
      eq(schema.competitions.approvalStatus, "pending"),
    ));
}

export async function deleteUnapprovedCompetitionsForUser(
  transaction: DatabaseTransaction,
  userId: string,
) {
  if (!await competitionsTablesPresent(transaction)) return;
  await transaction
    .delete(schema.competitions)
    .where(and(
      eq(schema.competitions.createdBy, userId),
      inArray(schema.competitions.approvalStatus, ["pending", "declined", "expired", "withdrawn"]),
    ));
}

export async function explainCompetitionStandingsPlan(input: {
  groupId: string;
  userIds: string[];
  startsAt: Date;
  endsAt: Date;
}) {
  const result = await getDatabase().execute(sql`
    explain
    select community_posts.id
    from community_posts
    inner join workout_sessions
      on community_posts.workout_session_id = workout_sessions.id
    where community_posts.group_id = ${input.groupId}::uuid
      and community_posts.kind = 'workout'
      and community_posts.workout_session_id is not null
      and community_posts.removed_at is null
      and community_posts.user_id = any(${sql.raw(`'{${input.userIds.join(",")}}'::uuid[]`)})
      and workout_sessions.occurred_at >= ${input.startsAt}
      and workout_sessions.occurred_at <= ${input.endsAt}
  `);
  const rows = (result as { rows?: Array<Record<string, string>> }).rows ?? [];
  return rows.map((row) => Object.values(row).join(" ")).join("\n");
}
