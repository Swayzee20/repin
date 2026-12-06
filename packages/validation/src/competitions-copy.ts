import { firstNameForToast } from "./crew";

/** Generic {owner} fill when the API has not sent a display name. */
export const COMPETITION_OWNER_FALLBACK = "the owner";

export function interpolateCompetitionCopy(
  template: string,
  vars: Record<string, string | number | null | undefined> = {},
) {
  return template.replace(/\{([A-Za-z0-9]+)\}/g, (match, key: string) => {
    const value = vars[key];
    return value == null ? match : String(value);
  });
}

/** COM, LST, FRM, ST, TST-06, TST-07, and VoiceOver for those screens. */
export const competitionsCopy = {
  "COM-01": "Competitions · {N}",
  "COM-02": { one: "1 request", many: "{N} requests" },
  "LST-01": "Competitions",
  "LST-02": "New competition",
  "LST-03": "Requests",
  "LST-04": "Your requests",
  "LST-05": "Live",
  "LST-06": "Starting soon",
  "LST-07": "Ended",
  "LST-08": "From {name} · starts {date}",
  "LST-09": "Waiting for approval · starts {date}",
  "LST-09-short": "Waiting · starts {date}",
  "LST-10": "Not approved · you can edit and send again",
  "LST-11": "Expired at its start · edit dates to resend",
  "LST-12": "Most miles · Nov",
  "LST-N01": {
    days: "Ends in {N} days · you’re {rank}",
    oneDay: "Ends in 1 day · you’re {rank}",
    today: "Ends today · you’re {rank}",
    daysTied: "Ends in {N} days · you’re tied {rank}",
    oneDayTied: "Ends in 1 day · you’re tied {rank}",
    todayTied: "Ends today · you’re tied {rank}",
  },
  "LST-13": "Starts {date} · {n} of {m} members in",
  "LST-14": {
    days: "Ends in {N} days · {n} of {m} members in",
    oneDay: "Ends in 1 day · {n} of {m} members in",
    today: "Ends today · {n} of {m} members in",
  },
  "LST-N02": {
    one: "{name} won · {value}",
    two: "{name} and {name2} won · {value} each",
    many: "{n} co-winners · {value} each",
    zero: "No workouts counted",
  },
  "FRM-01": "New competition",
  "FRM-02": "Type",
  "FRM-03": { workouts: "Workouts", distance: "Distance", minutes: "Minutes", days: "Days" },
  "FRM-04": "Sport",
  "FRM-05": "Sport · optional",
  "FRM-06": { run: "Run", walk: "Walk", cycling: "Cycling", runWalk: "Run+Walk" },
  "FRM-07": { any: "Any", run: "Run", walk: "Walk", cycling: "Cycling", runWalk: "Run+Walk" },
  "FRM-08": "Unit",
  "FRM-09": { mi: "mi", km: "km", m: "m" },
  "FRM-10": "Window",
  "FRM-11": { thisWeek: "This week", thisMonth: "This month", custom: "Custom" },
  "FRM-12": "Starts",
  "FRM-13": "Tomorrow, 12:00 AM {zone}",
  "FRM-13-today": "Today, 12:00 AM {zone}",
  "FRM-14": "Ends",
  "FRM-15": "Up to 31 days from the start",
  "FRM-16": "Title",
  "FRM-17": "Daily minimum · optional",
  "FRM-18": "None",
  "FRM-18b": { one: "At least 1 minute a day", many: "At least {minutes} minutes a day" },
  "FRM-19": "Preview",
  "FRM-20": "Most miles · {month}",
  "FRM-21": "Most miles run · {range} · {joinHelper}",
  "FRM-21b": "Most miles walked · {range}",
  "FRM-21c": "Most workouts · {range}",
  "FRM-22": "you join automatically",
  "FRM-22-short": "you’re in",
  "FRM-23": "you join if {owner} approves",
  "FRM-23-short": "you join on approval",
  "FRM-24": "Only workouts you post to this crew count.",
  "FRM-25": "Your crew sees it once {owner} approves.",
  "FRM-26": "You already have a request waiting. You can send another once it’s decided or withdrawn.",
  "FRM-27": "You’ve sent 3 requests in the last 7 days. You can send another on {day}.",
  "FRM-28": "Start competition",
  "FRM-29": "Send to {owner} for approval",
  "FRM-29-fallback": "Send to {owner}",
  "FRM-29-last": "Send request",
  "FRM-30": "Most workouts · {period}",
  "FRM-31": "Most {sport} workouts · {period}",
  "FRM-32": "Most minutes · {period}",
  "FRM-33": "Most active days · {period}",
  "FRM-34": "Most active days · 30+ min · {range}",
  "FRM-35": "Your crew has 3 competitions open. You can start another once one ends or is cancelled.",
  "ST-01": "No competitions yet. Start the first one for your crew.",
  "ST-02": "Start competition",
  "ST-03": "No competitions yet. Got an idea? Send it to {owner} to approve.",
  "ST-04": "New competition",
  "ST-05": "Couldn’t load competitions",
  "ST-06": "Check your connection and try again.",
  "ST-07": "Try again",
  "ST-08": "Couldn’t refresh. Last updated {time}.",
  "ST-09": "",
  "ST-10": "Pick a competition to see it here.",
  "ST-11": "",
  "TST-06": "Competition created",
  "TST-07": "Request sent to {owner}",
  "VO-01": "Competitions, {N} live",
  "VO-02": { one: "Competitions, {N} live, 1 request", many: "Competitions, {N} live, {R} requests" },
  "VO-10": "Same as the visible button (FRM-28 / FRM-29 / LST-02)",
  "VO-14": "",
  "VO-24": "Start competition, dimmed, Your crew has 3 competitions open, you can start another once one ends or is cancelled",
  "VO-N01": "Close",
  "VO-N02": "Back",
  "VO-N03": "{title}, {subtitle}",
  "VO-N04": "(visible text, header trait)",
  "VO-N05": "{label}, {n} of {m}",
  "VO-N06": { starts: "Starts, {date}", ends: "Ends, {date}" },
  "VO-N10": "Couldn’t refresh. Last updated {time}. Try again, button",
} as const;

export const competitionsCopyFamilyIds = [
  "COM-01", "COM-02",
  "LST-01", "LST-02", "LST-03", "LST-04", "LST-05", "LST-06", "LST-07",
  "LST-08", "LST-09", "LST-10", "LST-11", "LST-12", "LST-N01", "LST-13", "LST-14", "LST-N02",
  "FRM-01", "FRM-02", "FRM-03", "FRM-04", "FRM-05", "FRM-06", "FRM-07", "FRM-08", "FRM-09",
  "FRM-10", "FRM-11", "FRM-12", "FRM-13", "FRM-13-today", "FRM-14", "FRM-15", "FRM-16", "FRM-17", "FRM-18",
  "FRM-18b", "FRM-19", "FRM-20", "FRM-21", "FRM-21b", "FRM-21c", "FRM-22", "FRM-23",
  "FRM-24", "FRM-25", "FRM-26", "FRM-27", "FRM-28", "FRM-29",
  "FRM-30", "FRM-31", "FRM-32", "FRM-33", "FRM-34", "FRM-35",
  "ST-01", "ST-02", "ST-03", "ST-04", "ST-05", "ST-06", "ST-07", "ST-08", "ST-09", "ST-10", "ST-11",
  "TST-06", "TST-07",
  "VO-01", "VO-02", "VO-10", "VO-14", "VO-24",
  "VO-N01", "VO-N02", "VO-N03", "VO-N04", "VO-N05", "VO-N06", "VO-N10",
] as const;

export function competitionsCopyStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === "string") {
    into.push(value);
    return into;
  }
  if (value && typeof value === "object") {
    for (const nested of Object.values(value as Record<string, unknown>)) {
      competitionsCopyStrings(nested, into);
    }
  }
  return into;
}

export function competitionsRowTitle(count: number) {
  return interpolateCompetitionCopy(competitionsCopy["COM-01"], { N: count });
}

export function competitionsRequestChipLabel(count: number) {
  if (count === 1) return competitionsCopy["COM-02"].one;
  return interpolateCompetitionCopy(competitionsCopy["COM-02"].many, { N: count });
}

export function competitionsRowAccessibility(count: number, requestCount?: number) {
  if (requestCount && requestCount >= 1) {
    const template = requestCount === 1 ? competitionsCopy["VO-02"].one : competitionsCopy["VO-02"].many;
    return interpolateCompetitionCopy(template, { N: count, R: requestCount });
  }
  return interpolateCompetitionCopy(competitionsCopy["VO-01"], { N: count });
}

export function competitionOwnerFirstName(ownerDisplayName?: string | null) {
  const raw = ownerDisplayName?.trim();
  return raw ? firstNameForToast(raw) : COMPETITION_OWNER_FALLBACK;
}

export function competitionCreatorFirstName(creatorDisplayName?: string | null) {
  const raw = creatorDisplayName?.trim();
  return raw ? firstNameForToast(raw) : "Member";
}

export function memberSubmitLabel(ownerFirstName: string) {
  const filled = interpolateCompetitionCopy(competitionsCopy["FRM-29"], { owner: ownerFirstName });
  if (filled.length <= 37) return filled;
  const fallback = interpolateCompetitionCopy(competitionsCopy["FRM-29-fallback"], { owner: ownerFirstName });
  if (fallback.length <= 37) return fallback;
  return competitionsCopy["FRM-29-last"];
}

export function dailyMinimumLabel(minutes: number | null | undefined) {
  if (minutes == null) return competitionsCopy["FRM-18"];
  if (minutes === 1) return competitionsCopy["FRM-18b"].one;
  return interpolateCompetitionCopy(competitionsCopy["FRM-18b"].many, { minutes });
}

export function emptyCompetitionsBody(role: "owner" | "member", ownerFirstName: string) {
  if (role === "owner") return competitionsCopy["ST-01"];
  return interpolateCompetitionCopy(competitionsCopy["ST-03"], { owner: ownerFirstName });
}

export function emptyCompetitionsAction(role: "owner" | "member") {
  return role === "owner" ? competitionsCopy["ST-02"] : competitionsCopy["ST-04"];
}

export function staleCompetitionsCopy(time: string) {
  return interpolateCompetitionCopy(competitionsCopy["ST-08"], { time });
}

export function requestSentToast(ownerFirstName: string) {
  return interpolateCompetitionCopy(competitionsCopy["TST-07"], { owner: ownerFirstName });
}

export function pendingLimitNotice() {
  return competitionsCopy["FRM-26"];
}

export function weekLimitNotice(day: string) {
  return interpolateCompetitionCopy(competitionsCopy["FRM-27"], { day });
}
