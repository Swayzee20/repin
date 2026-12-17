import type {
  CompetitionDetail,
  CompetitionListResponse,
  CompetitionStandingRow,
  CompetitionSummary,
  CompetitionViewerStatus,
  CompetitionWinner,
} from "@repin/types";
import type { CompetitionCountdown } from "@repin/validation";
import {
  challengesCopy,
  competitionCountdown,
  competitionCreatorFirstName,
  competitionOwnerFirstName,
  competitionRuleLine,
  competitionsCopy,
  competitionsDetailCopy,
  firstNameForToast,
  formatCompetitionDateRange,
  formatWinnerNames,
  interpolateCompetitionCopy,
  kindPhrase,
  membersInCopy,
  zonedParts,
} from "@repin/validation";

import { checkInHeaderStatus, checkInListSubtitle, checkInRuleLine, isCheckInChallenge } from "./checkin-state";
import { formatCompetitionDay } from "./competitions-form-state";

export type CompetitionListSectionKey =
  | "requests"
  | "myRequests"
  | "live"
  | "starting"
  | "ended"
  | "cancelled";

export type CompetitionConfirmKind =
  | "leave"
  | "decline"
  | "withdraw"
  | "cancel"
  | "remove";

export function formatOrdinal(rank: number) {
  const abs = Math.abs(Math.trunc(rank));
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${abs}th`;
  const last = abs % 10;
  if (last === 1) return `${abs}st`;
  if (last === 2) return `${abs}nd`;
  if (last === 3) return `${abs}rd`;
  return `${abs}th`;
}

export function rankPhrase(rank: number | null | undefined, tied = false) {
  if (rank == null) return "";
  const ordinal = formatOrdinal(rank);
  return tied ? `tied ${ordinal}` : ordinal;
}

export function countdownLabel(countdown: CompetitionCountdown) {
  if (countdown.kind === "days") {
    return interpolateCompetitionCopy(competitionsDetailCopy["DET-04"].days, { N: countdown.n });
  }
  if (countdown.kind === "one_day") return competitionsDetailCopy["DET-04"].oneDay;
  if (countdown.kind === "today") return competitionsDetailCopy["DET-04"].today;
  return interpolateCompetitionCopy(competitionsDetailCopy["DET-07"], {
    time: formatGraceTime(countdown.msLeft),
  });
}

export function formatGraceTime(msLeft: number) {
  const totalMinutes = Math.max(0, Math.round(msLeft / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours >= 1) return `${hours}h`;
  return `${Math.max(1, minutes)}m`;
}

export function membersLine(row: Pick<CompetitionSummary, "membersIn" | "membersTotal">) {
  return membersInCopy(row.membersIn, row.membersTotal);
}

function liveCountdown(
  row: CompetitionSummary,
  now: Date,
): CompetitionCountdown {
  const endsAt = row.endsAt ? new Date(row.endsAt) : new Date(row.startsAt);
  return competitionCountdown({ endsAt, now, timeZone: row.timeZone });
}

export function listRowSubtitle(
  row: CompetitionSummary,
  now: Date,
  section: CompetitionListSectionKey,
) {
  if (section === "cancelled" || row.state === "cancelled") {
    const cancelledAt = row.cancelledAt ? new Date(row.cancelledAt) : now;
    return interpolateCompetitionCopy(competitionsDetailCopy["ADD-12"], {
      date: formatCompetitionDay(cancelledAt, row.timeZone),
    });
  }
  if (isCheckInChallenge(row)) return checkInListSubtitle(row, now, section);
  const kind = kindPhrase("timed");
  if (row.viewer.removed) {
    return interpolateCompetitionCopy(challengesCopy["LST-CH-20"], { kind });
  }
  if (section === "requests") {
    const name = competitionCreatorFirstName(row.createdByDisplayName);
    return requestKindSubtitle(kind, name, formatCompetitionDay(new Date(row.startsAt), row.timeZone));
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
    return interpolateCompetitionCopy(challengesCopy["CI-62"].starting, {
      date: formatCompetitionDay(new Date(row.startsAt), row.timeZone),
      n: row.membersIn,
      m: row.membersTotal,
    });
  }
  if (section === "ended" || row.state === "ended") {
    return challengesCopy["CI-62"].endedZero;
  }
  const countdown = liveCountdown(row, now);
  const joined = row.viewer.joined && !row.viewer.removed;
  const n = countdown.kind === "days" ? countdown.n : 2;
  if (joined && row.viewer.rank != null) {
    const rank = formatOrdinal(row.viewer.rank);
    if (countdown.kind === "one_day") return interpolateCompetitionCopy(challengesCopy["CI-62"].liveOne, { rank });
    if (countdown.kind === "today" || countdown.kind === "grace") {
      return interpolateCompetitionCopy(challengesCopy["CI-62"].liveToday, { rank });
    }
    return interpolateCompetitionCopy(challengesCopy["CI-62"].live, { N: n, rank });
  }
  if (countdown.kind === "one_day") {
    return interpolateCompetitionCopy(challengesCopy["CI-62"].liveNotJoinedOne, {
      n: row.membersIn,
      m: row.membersTotal,
    });
  }
  if (countdown.kind === "today" || countdown.kind === "grace") {
    return interpolateCompetitionCopy(challengesCopy["CI-62"].liveNotJoinedToday, {
      n: row.membersIn,
      m: row.membersTotal,
    });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-62"].liveNotJoined, {
    N: n,
    n: row.membersIn,
    m: row.membersTotal,
  });
}

function requestKindSubtitle(kind: string, name: string, date: string) {
  if (name.length > 16) {
    return interpolateCompetitionCopy(challengesCopy["CI-63"].short, { kind, name, date });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-63"].full, { kind, name, date });
}

export function listSectionEyebrow(key: CompetitionListSectionKey, role: CompetitionViewerStatus["role"]) {
  if (key === "requests") return competitionsCopy["LST-03"];
  if (key === "myRequests") return competitionsCopy["LST-04"];
  if (key === "live") return competitionsCopy["LST-05"];
  if (key === "starting") return competitionsCopy["LST-06"];
  if (key === "ended") return competitionsCopy["LST-07"];
  if (key === "cancelled") return competitionsDetailCopy["ADD-11"];
  return role;
}

export function uniqueCompetitionSummaries(rows: readonly CompetitionSummary[]) {
  const seen = new Set<string>();
  const unique: CompetitionSummary[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    unique.push(row);
  }
  return unique;
}

export function applyCancelledCompetitionToList(
  list: CompetitionListResponse,
  cancelled: CompetitionSummary,
): CompetitionListResponse {
  const without = (rows: CompetitionSummary[]) => rows.filter((row) => row.id !== cancelled.id);
  return {
    ...list,
    cancelled: uniqueCompetitionSummaries([{ ...cancelled, state: "cancelled" }, ...list.cancelled]),
    ended: without(list.ended),
    live: without(list.live),
    starting: without(list.starting),
  };
}

export function visibleListSections(
  list: CompetitionListResponse,
  role: CompetitionViewerStatus["role"],
): Array<{ key: CompetitionListSectionKey; rows: CompetitionSummary[] }> {
  const sections: Array<{ key: CompetitionListSectionKey; rows: CompetitionSummary[] }> = [];
  const seen = new Set<string>();
  const take = (key: CompetitionListSectionKey, rows: CompetitionSummary[]) => {
    const unique: CompetitionSummary[] = [];
    for (const row of rows) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      unique.push(row);
    }
    if (unique.length) sections.push({ key, rows: unique });
  };
  if (role === "owner") take("requests", list.requests);
  if (role !== "owner") take("myRequests", list.myRequests);
  take("live", list.live);
  take("starting", list.starting);
  take("ended", list.ended);
  take("cancelled", list.cancelled);
  return sections;
}

export function listIsEmpty(list: CompetitionListResponse) {
  return visibleListSections(list, "member").length === 0
    && list.requests.length === 0
    && list.myRequests.length === 0;
}

export function listViewerRole(list: CompetitionListResponse): CompetitionViewerStatus["role"] {
  if (list.viewerRole === "owner" || list.viewerRole === "member") return list.viewerRole;
  const sample = list.requests[0]
    ?? list.myRequests[0]
    ?? list.live[0]
    ?? list.starting[0]
    ?? list.ended[0]
    ?? list.cancelled[0];
  return sample?.viewer.role === "owner" ? "owner" : "member";
}

export type CompetitionDetailKind =
  | "pending_owner"
  | "pending_creator"
  | "declined"
  | "expired"
  | "cancelled"
  | "removed"
  | "joining_closed"
  | "not_joined"
  | "starting_joined"
  | "starting_not_joined"
  | "live_joined"
  | "grace"
  | "frozen";

export function competitionDetailKind(detail: CompetitionDetail, now: Date): CompetitionDetailKind {
  if (detail.approvalStatus === "pending") {
    return detail.viewer.canApprove || detail.viewer.canDecline ? "pending_owner" : "pending_creator";
  }
  if (detail.approvalStatus === "declined") return "declined";
  if (detail.approvalStatus === "expired") return "expired";
  if (detail.state === "cancelled") return "cancelled";
  if (detail.viewer.removed) return "removed";
  if (detail.state === "ended") return "frozen";
  if (detail.state === "settling") return "grace";
  if (detail.state === "scheduled") {
    return detail.viewer.joined ? "starting_joined" : "starting_not_joined";
  }
  if (!detail.viewer.joined && !detail.viewer.canJoin) return "joining_closed";
  if (!detail.viewer.joined) return "not_joined";
  const endsAt = detail.endsAt ? new Date(detail.endsAt) : null;
  if (endsAt && now.getTime() >= endsAt.getTime()) return "grace";
  return "live_joined";
}

export function showCompetitionStandings(kind: CompetitionDetailKind) {
  return kind === "live_joined"
    || kind === "starting_joined"
    || kind === "grace"
    || kind === "frozen"
    || kind === "cancelled"
    || kind === "removed";
}

export function showStandingsRanks(
  kind: CompetitionDetailKind,
  rows: CompetitionStandingRow[] | null,
) {
  const standings = rows ?? [];
  if (kind === "starting_joined") return false;
  if (kind === "frozen" && standings.every((row) => !row.value)) return false;
  return true;
}

export function showWinnerCard(kind: CompetitionDetailKind, winners: CompetitionWinner[]) {
  return kind === "frozen" && winners.length > 0;
}

export function showAllZeroNotice(
  kind: CompetitionDetailKind,
  winners: CompetitionWinner[],
  rows: CompetitionStandingRow[] | null,
) {
  return kind === "frozen" && winners.length === 0 && (rows ?? []).length > 0;
}

export function headerStatusLine(detail: CompetitionDetail, now: Date) {
  if (isCheckInChallenge(detail)) return checkInHeaderStatus(detail, now);
  const kind = competitionDetailKind(detail, now);
  if (kind === "cancelled") return competitionsDetailCopy["ADD-14"];
  if (kind === "frozen") return competitionsDetailCopy["DET-08"];
  if (kind === "grace") {
    const endsAt = detail.endsAt ? new Date(detail.endsAt) : new Date(detail.startsAt);
    return countdownLabel(competitionCountdown({
      endsAt,
      now,
      timeZone: detail.timeZone,
    }));
  }
  if (kind === "starting_joined" || kind === "starting_not_joined") {
    return interpolateCompetitionCopy(competitionsDetailCopy["DET-20"], {
      date: formatCompetitionDay(new Date(detail.startsAt), detail.timeZone),
      n: detail.membersIn,
      m: detail.membersTotal,
    });
  }
  const endsAt = detail.endsAt ? new Date(detail.endsAt) : new Date(detail.startsAt);
  const countdown = competitionCountdown({ endsAt, now, timeZone: detail.timeZone });
  const live = countdown.kind === "days"
    ? interpolateCompetitionCopy(competitionsDetailCopy["DET-06"].days, {
      N: countdown.n,
      n: detail.membersIn,
      m: detail.membersTotal,
    })
    : countdown.kind === "one_day"
      ? interpolateCompetitionCopy(competitionsDetailCopy["DET-06"].oneDay, {
        n: detail.membersIn,
        m: detail.membersTotal,
      })
      : interpolateCompetitionCopy(competitionsDetailCopy["DET-06"].today, {
        n: detail.membersIn,
        m: detail.membersTotal,
      });
  return live;
}

export function competitionRuleText(detail: CompetitionSummary) {
  if (isCheckInChallenge(detail)) return checkInRuleLine(detail);
  if (!detail.endsAt) return detail.title;
  const endsAt = new Date(detail.endsAt);
  const dates = formatCompetitionDateRange(new Date(detail.startsAt), endsAt, detail.timeZone);
  const full = competitionRuleLine({
    displayUnit: detail.displayUnit,
    endsAt,
    metric: detail.metric,
    minMinutesPerDay: detail.minMinutesPerDay,
    sportFilter: detail.sportFilter,
    startsAt: new Date(detail.startsAt),
    timeZone: detail.timeZone,
  });
  const core = full.endsWith(` · ${dates}`) ? full.slice(0, -(dates.length + 3)) : full;
  return interpolateCompetitionCopy(challengesCopy["LB-20"], { rule: core, dates });
}

export function standingRankLabel(row: CompetitionStandingRow, showRanks: boolean) {
  if (!showRanks || row.rank == null) return "";
  return row.tied ? `${row.rank}=` : String(row.rank);
}

export function standingValueLabel(row: CompetitionStandingRow, detail: CompetitionSummary) {
  if (row.value == null) return "0";
  if (detail.metric === "distance") {
    const unit = detail.displayUnit === "km" || detail.displayUnit === "m" ? detail.displayUnit : "mi";
    const converted = unit === "km"
      ? row.value / 1_000
      : unit === "m"
        ? row.value
        : row.value / 1_609.344;
    const rounded = Number(converted.toFixed(2));
    const shown = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
    const unitWord = unit === "mi" ? "miles" : unit === "km" ? "km" : "meters";
    return `${shown} ${unitWord}`;
  }
  if (detail.metric === "minutes") {
    const minutes = Math.round(row.value);
    return `${minutes} min`;
  }
  if (detail.metric === "active_days") {
    const days = Math.round(row.value);
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  const count = Math.round(row.value);
  return `${count} ${count === 1 ? "workout" : "workouts"}`;
}

export function winnerNames(winners: CompetitionWinner[]) {
  return winners.map((winner) => firstNameForToast(winner.displayName));
}

export function winnerTitle(winners: CompetitionWinner[]) {
  return formatWinnerNames(winnerNames(winners));
}

export function viewerTimeZoneDiffers(competitionZone: string, viewerZone: string) {
  return competitionZone !== viewerZone;
}

export function formatZoneMidnightHelper(timeZone: string, at = new Date()) {
  const parts = zonedParts(at, timeZone);
  void parts;
  try {
    const abbrev = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value;
    return abbrev ?? timeZone;
  } catch {
    return timeZone;
  }
}

export function canShowCancel(viewer: CompetitionViewerStatus) {
  return viewer.canCancel;
}

export function canShowRemove(viewer: CompetitionViewerStatus) {
  return viewer.canRemove;
}

export function canShowApprove(viewer: CompetitionViewerStatus) {
  return viewer.canApprove;
}

export function canShowDecline(viewer: CompetitionViewerStatus) {
  return viewer.canDecline;
}

export function canShowJoin(viewer: CompetitionViewerStatus) {
  return viewer.canJoin;
}

export function canShowLeave(viewer: CompetitionViewerStatus) {
  return viewer.canLeave;
}

export function canShowWithdraw(viewer: CompetitionViewerStatus) {
  return viewer.canWithdraw;
}

export function canShowEdit(viewer: CompetitionViewerStatus) {
  return viewer.canEdit;
}

export function approveDisabledAtCap(detail: CompetitionDetail) {
  return detail.viewer.canApprove && detail.limits.openCount >= detail.limits.cap;
}

export function ownerDisplayNameFromList(list: CompetitionListResponse | null | undefined) {
  if (!list) return null;
  const rows = [
    ...list.live,
    ...list.starting,
    ...list.requests,
    ...list.myRequests,
    ...list.ended,
    ...list.cancelled,
  ];
  const fromRow = rows.find((row) => row.ownerDisplayName?.trim())?.ownerDisplayName;
  const raw = list.ownerDisplayName?.trim() || fromRow?.trim();
  return raw || null;
}

export function ownerFirstNameFromList(list: CompetitionListResponse | null | undefined) {
  return competitionOwnerFirstName(ownerDisplayNameFromList(list));
}

export function mergeListResponses(
  open: CompetitionListResponse,
  ended: CompetitionListResponse,
): CompetitionListResponse {
  return {
    cancelled: uniqueCompetitionSummaries([...open.cancelled, ...ended.cancelled]),
    ended: uniqueCompetitionSummaries(ended.ended),
    live: uniqueCompetitionSummaries(open.live),
    myRequests: uniqueCompetitionSummaries(open.myRequests),
    ownerDisplayName: open.ownerDisplayName ?? ended.ownerDisplayName ?? null,
    requests: uniqueCompetitionSummaries(open.requests),
    starting: uniqueCompetitionSummaries(open.starting),
    viewerRole: open.viewerRole ?? ended.viewerRole,
  };
}

export function listRowAccessibility(title: string, subtitle: string) {
  return interpolateCompetitionCopy(competitionsCopy["VO-N03"], {
    title,
    subtitle: subtitle.replaceAll(" · ", ", ").replaceAll("–", " to "),
  });
}
