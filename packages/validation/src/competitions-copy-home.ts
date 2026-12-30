import type { HomeCompetitionRow } from "@repin/types";

import { zonedParts } from "./calendar";
import { challengesCopy } from "./challenges-copy";
import { interpolateCompetitionCopy } from "./competitions-copy";
import { competitionCountdown } from "./competitions";

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

/** HOM, VO-03, and VO-N11. Copy file family HOM wins over SPEC wording. */
export const competitionsHomeCopy = {
  "HOM-01": "Coming up",
  "HOM-02": "{title}",
  "HOM-03": {
    days: "Ends in {N} days · you’re {rank}",
    oneDay: "Ends in 1 day · you’re {rank}",
    today: "Ends today · you’re {rank}",
    daysTied: "Ends in {N} days · you’re tied {rank}",
    oneDayTied: "Ends in 1 day · you’re tied {rank}",
    todayTied: "Ends today · you’re tied {rank}",
  },
  "HOM-04": "Challenge requests",
  "HOM-05": "{N}",
  "HOM-06": "Starts {date} · you’re in",
  "VO-03": "Challenge requests, {N}",
  "VO-N11": {
    days: "{title}, ends in {N} days, you’re {rank}",
    oneDay: "{title}, ends in 1 day, you’re {rank}",
    today: "{title}, ends today, you’re {rank}",
    daysTied: "{title}, ends in {N} days, you’re tied {rank}",
    oneDayTied: "{title}, ends in 1 day, you’re tied {rank}",
    todayTied: "{title}, ends today, you’re tied {rank}",
    scheduled: "{title}, starts {date}, you’re in",
  },
} as const;

export const competitionsHomeCopyFamilyIds = [
  "HOM-01", "HOM-02", "HOM-03", "HOM-04", "HOM-05", "HOM-06",
  "VO-03", "VO-N11",
] as const;

export type HomeComingUpCompetitionRow = {
  accessibilityLabel: string;
  emphasis?: boolean;
  id: string;
  subtitle: string;
  title: string;
};

export function homeCompetitionRankOrdinal(rank: number) {
  const abs = Math.abs(Math.trunc(rank));
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${abs}th`;
  const last = abs % 10;
  if (last === 1) return `${abs}st`;
  if (last === 2) return `${abs}nd`;
  if (last === 3) return `${abs}rd`;
  return `${abs}th`;
}

export function formatHomeCompetitionDate(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return `${MONTH_SHORT[parts.month - 1]} ${parts.day}`;
}

export function homeShowsCompetitionRequests(count: number | undefined) {
  return typeof count === "number" && count >= 1;
}

export function homeCompetitionRequestsValue(count: number) {
  return interpolateCompetitionCopy(competitionsHomeCopy["HOM-05"], { N: count });
}

export function homeCompetitionRequestsAccessibility(count: number) {
  return interpolateCompetitionCopy(competitionsHomeCopy["VO-03"], { N: count });
}

export function homeComingUpCompetitionRows(
  competitions: readonly HomeCompetitionRow[] | undefined,
  now: Date,
  timeZone: string,
): HomeComingUpCompetitionRow[] {
  if (!competitions?.length) return [];
  const rows: HomeComingUpCompetitionRow[] = [];
  for (const item of competitions) {
    if (item.state !== "scheduled" && item.state !== "active" && item.state !== "settling") {
      continue;
    }
    const row = comingUpCompetitionRow(item, now, timeZone);
    if (row) rows.push(row);
    if (rows.length >= 2) break;
  }
  return rows;
}

function isUsableCheckInProgress(
  progress: HomeCompetitionRow["progress"],
): progress is NonNullable<HomeCompetitionRow["progress"]> {
  return Boolean(
    progress
    && Number.isFinite(progress.dayNumber)
    && Number.isFinite(progress.length)
  );
}

function comingUpCompetitionRow(
  item: HomeCompetitionRow,
  now: Date,
  timeZone: string,
): HomeComingUpCompetitionRow | null {
  const title = item.title.trim();
  if (!title) return null;
  if (item.kind === "checkin" && isUsableCheckInProgress(item.progress) && (item.state === "active" || item.state === "settling")) {
    const open = !item.progress.checkedInToday;
    const subtitle = interpolateCompetitionCopy(
      open ? challengesCopy["CI-78"].open : challengesCopy["CI-78"].done,
      { d: Math.max(1, item.progress.dayNumber), L: item.progress.length },
    );
    return {
      accessibilityLabel: `${title}, ${subtitle.replaceAll(" · ", ", ")}`,
      emphasis: open,
      id: item.id,
      subtitle,
      title,
    };
  }
  if (item.state === "scheduled") {
    const date = formatHomeCompetitionDate(new Date(item.startsAt), timeZone);
    return {
      accessibilityLabel: interpolateCompetitionCopy(competitionsHomeCopy["VO-N11"].scheduled, {
        title,
        date,
      }),
      id: item.id,
      subtitle: interpolateCompetitionCopy(competitionsHomeCopy["HOM-06"], { date }),
      title,
    };
  }
  if (!item.endsAt) return null;
  const countdown = competitionCountdown({
    endsAt: new Date(item.endsAt),
    now,
    timeZone,
  });
  const rank = item.rank == null ? "" : homeCompetitionRankOrdinal(item.rank);
  const n = countdown.kind === "days" ? countdown.n : 2;
  const liveKind = countdown.kind === "one_day"
    ? "oneDay"
    : countdown.kind === "today" || countdown.kind === "grace"
      ? "today"
      : "days";
  return {
    accessibilityLabel: interpolateCompetitionCopy(competitionsHomeCopy["VO-N11"][liveKind], {
      N: n,
      rank,
      title,
    }),
    id: item.id,
    subtitle: interpolateCompetitionCopy(competitionsHomeCopy["HOM-03"][liveKind], {
      N: n,
      rank,
    }),
    title,
  };
}
