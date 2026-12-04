import type { CompetitionMetric, CompetitionState } from "@repin/types";
import { formatZonedYmd, startOfZonedDay } from "@repin/validation";

import {
  sessionDistanceMeters,
  sessionMatchesSport,
  sessionRecordedSeconds,
  type GoalSessionSnapshot,
} from "./goal-credit";

export const COMPETITION_BACKDATE_MAX_MS = 72 * 60 * 60 * 1_000;
export const COMPETITION_JOIN_WINDOW_MS = 24 * 60 * 60 * 1_000;
export const COMPETITION_CREDIT_GRACE_MS = 24 * 60 * 60 * 1_000;
export const COMPETITION_REQUEST_VISIBLE_MS = 7 * 24 * 60 * 60 * 1_000;

export type CompetitionCreditSession = GoalSessionSnapshot;

export type CompetitionAdmissionWindow = {
  startsAt: Date;
  endsAt: Date | null;
  creditClosesAt: Date | null;
  joinedAt: Date;
};

export type RankedTotal = {
  userId: string;
  value: number;
  rank: number | null;
  tied: boolean;
};

export function competitionJoinClosesAt(startsAt: Date) {
  return new Date(startsAt.getTime() + COMPETITION_JOIN_WINDOW_MS);
}

export function competitionCreditClosesAt(endsAt: Date | null) {
  if (!endsAt) return null;
  return new Date(endsAt.getTime() + COMPETITION_CREDIT_GRACE_MS);
}

export function deriveCompetitionState(input: {
  now: Date;
  startsAt: Date;
  endsAt: Date | null;
  creditClosesAt: Date | null;
  cancelledAt: Date | null;
  settledAt: Date | null;
}): CompetitionState {
  if (input.cancelledAt) return "cancelled";
  if (input.settledAt) return "ended";
  if (input.creditClosesAt && input.now.getTime() >= input.creditClosesAt.getTime()) {
    return "ended";
  }
  if (input.now.getTime() < input.startsAt.getTime()) return "scheduled";
  if (input.endsAt && input.now.getTime() > input.endsAt.getTime()) return "settling";
  return "active";
}

export function isOpenCompetitionState(state: CompetitionState) {
  return state === "scheduled" || state === "active" || state === "settling";
}

export function sessionMatchesCompetitionSport(
  session: { workoutType: string },
  sportFilter: string | null | undefined,
) {
  if (!sportFilter) return true;
  if (sportFilter === "run_walk") {
    return session.workoutType === "run" || session.workoutType === "walk";
  }
  return sessionMatchesSport(session, sportFilter);
}

export function isCompetitionSessionAdmitted(
  session: { createdAt: Date; occurredAt: Date },
  window: CompetitionAdmissionWindow,
  now: Date,
) {
  const creditStart = Math.max(window.startsAt.getTime(), window.joinedAt.getTime());
  if (session.occurredAt.getTime() < creditStart) return false;
  if (session.createdAt.getTime() < window.joinedAt.getTime()) return false;
  if (session.occurredAt.getTime() > now.getTime()) return false;
  if (session.occurredAt.getTime() < session.createdAt.getTime() - COMPETITION_BACKDATE_MAX_MS) {
    return false;
  }
  if (window.endsAt && session.occurredAt.getTime() > window.endsAt.getTime()) return false;
  if (window.creditClosesAt && session.createdAt.getTime() > window.creditClosesAt.getTime()) {
    return false;
  }
  return true;
}

export function competitionSessionMetricValue(
  session: CompetitionCreditSession,
  metric: CompetitionMetric,
) {
  if (metric === "workout_count") return 1;
  if (metric === "distance") return sessionDistanceMeters(session);
  if (metric === "minutes") return sessionRecordedSeconds(session);
  if (metric === "active_days") return sessionRecordedSeconds(session);
  return null;
}

export function competitionLocalDayKey(date: Date, timeZone: string) {
  return formatZonedYmd(startOfZonedDay(date, timeZone), timeZone);
}

export function qualifyingCompetitionSessions(input: {
  sessions: CompetitionCreditSession[];
  metric: CompetitionMetric;
  sportFilter?: string | null;
  window: CompetitionAdmissionWindow;
  now: Date;
}) {
  const seen = new Set<string>();
  const admitted: CompetitionCreditSession[] = [];
  for (const session of input.sessions) {
    if (seen.has(session.id)) continue;
    if (!sessionMatchesCompetitionSport(session, input.sportFilter)) continue;
    if (!isCompetitionSessionAdmitted(session, input.window, input.now)) continue;
    if (input.metric === "distance" && sessionDistanceMeters(session) == null) continue;
    if (input.metric === "minutes" && sessionRecordedSeconds(session) == null) continue;
    seen.add(session.id);
    admitted.push(session);
  }
  return admitted;
}

export function totalForQualifyingSessions(input: {
  sessions: CompetitionCreditSession[];
  metric: CompetitionMetric;
  minMinutesPerDay?: number | null;
  timeZone: string;
}) {
  if (input.metric === "active_days") {
    const minSeconds = (input.minMinutesPerDay ?? 0) * 60;
    const byDay = new Map<string, number>();
    for (const session of input.sessions) {
      const day = competitionLocalDayKey(session.occurredAt, input.timeZone);
      const seconds = sessionRecordedSeconds(session) ?? 0;
      byDay.set(day, (byDay.get(day) ?? 0) + seconds);
    }
    let days = 0;
    for (const seconds of byDay.values()) {
      if (minSeconds > 0 && seconds < minSeconds) continue;
      days += 1;
    }
    return days;
  }
  let total = 0;
  for (const session of input.sessions) {
    const value = competitionSessionMetricValue(session, input.metric);
    if (value == null) continue;
    total += value;
  }
  return total;
}

export function aggregateCompetitionTotals(input: {
  entries: Array<{ userId: string; joinedAt: Date }>;
  sessions: CompetitionCreditSession[];
  metric: CompetitionMetric;
  sportFilter?: string | null;
  minMinutesPerDay?: number | null;
  timeZone: string;
  startsAt: Date;
  endsAt: Date | null;
  creditClosesAt: Date | null;
  now: Date;
}) {
  const sessionsByUser = new Map<string, CompetitionCreditSession[]>();
  for (const session of input.sessions) {
    const list = sessionsByUser.get(session.userId) ?? [];
    list.push(session);
    sessionsByUser.set(session.userId, list);
  }
  return input.entries.map((entry) => {
    const admitted = qualifyingCompetitionSessions({
      sessions: sessionsByUser.get(entry.userId) ?? [],
      metric: input.metric,
      sportFilter: input.sportFilter,
      window: {
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        creditClosesAt: input.creditClosesAt,
        joinedAt: entry.joinedAt,
      },
      now: input.now,
    });
    return {
      userId: entry.userId,
      value: totalForQualifyingSessions({
        sessions: admitted,
        metric: input.metric,
        minMinutesPerDay: input.minMinutesPerDay,
        timeZone: input.timeZone,
      }),
    };
  });
}

export function rankCompetitionTotals(
  totals: Array<{ userId: string; value: number }>,
): RankedTotal[] {
  const sorted = [...totals].sort((left, right) => {
    if (right.value !== left.value) return right.value - left.value;
    return left.userId.localeCompare(right.userId);
  });
  const allZero = sorted.every((row) => row.value === 0);
  if (allZero) {
    return sorted.map((row) => ({
      userId: row.userId,
      value: row.value,
      rank: null,
      tied: false,
    }));
  }
  const valueCounts = new Map<number, number>();
  for (const row of sorted) {
    valueCounts.set(row.value, (valueCounts.get(row.value) ?? 0) + 1);
  }
  const ranked: RankedTotal[] = [];
  let lastValue: number | null = null;
  let lastRank = 0;
  for (const [index, row] of sorted.entries()) {
    const rank = lastValue === row.value ? lastRank : index + 1;
    lastValue = row.value;
    lastRank = rank;
    ranked.push({
      userId: row.userId,
      value: row.value,
      rank,
      tied: (valueCounts.get(row.value) ?? 0) > 1,
    });
  }
  return ranked;
}

export function competitionWinners(rows: RankedTotal[]) {
  return rows.filter((row) => row.rank === 1 && row.value > 0);
}

export function declinedRequestVisibleUntil(decidedAt: Date) {
  return new Date(decidedAt.getTime() + COMPETITION_REQUEST_VISIBLE_MS);
}

export function expiredRequestVisibleUntil(startsAt: Date) {
  return new Date(startsAt.getTime() + COMPETITION_REQUEST_VISIBLE_MS);
}

export function isCreatorRequestStillVisible(input: {
  approvalStatus: string;
  decidedAt: Date | null;
  startsAt: Date;
  now: Date;
}) {
  if (input.approvalStatus === "declined") {
    if (!input.decidedAt) return false;
    return input.now.getTime() < declinedRequestVisibleUntil(input.decidedAt).getTime();
  }
  if (input.approvalStatus === "expired") {
    return input.now.getTime() < expiredRequestVisibleUntil(input.startsAt).getTime();
  }
  return true;
}
