import type { CompetitionKind, CompetitionSportFilter } from "@repin/types";

import { interpolateCompetitionCopy } from "./competitions-copy";

/** Activity for Check-in create/detail copy. Null sport filter is Any workout. */
export type CheckInActivity = "run" | "walk" | "cycling" | "any";

export function checkInActivityFromSport(
  sportFilter: CompetitionSportFilter | null | undefined,
): CheckInActivity {
  if (sportFilter === "walk") return "walk";
  if (sportFilter === "cycling") return "cycling";
  if (sportFilter === "run") return "run";
  return "any";
}

/**
 * Activity wording table (FINAL copy). C2: Any workout uses Move / I moved.
 * CI-01a–d, CI-06/07, CI-09, CI-10, CI-23, CI-25, CI-26, CI-30 view link.
 */
export const checkInActivityWording = {
  run: {
    tile: "Run",
    verb: "Run",
    noun: "run",
    nouns: "runs",
    titleNoun: "run",
    question: "Did you run today?",
    tonal: "I ran, check in",
    log: "Log your run",
    view: "View run",
    summaryVerb: "ran",
    loggedOrTap: "Logged run or a tap",
    loggedOnly: "Logged run only",
    loggedNoun: "runs",
  },
  walk: {
    tile: "Walk",
    verb: "Walk",
    noun: "walk",
    nouns: "walks",
    titleNoun: "walk",
    question: "Did you walk today?",
    tonal: "I walked, check in",
    log: "Log your walk",
    view: "View walk",
    summaryVerb: "walked",
    loggedOrTap: "Logged walk or a tap",
    loggedOnly: "Logged walk only",
    loggedNoun: "walks",
  },
  cycling: {
    tile: "Cycling",
    verb: "Ride",
    noun: "ride",
    nouns: "rides",
    titleNoun: "ride",
    question: "Did you ride today?",
    tonal: "I rode, check in",
    log: "Log your ride",
    view: "View ride",
    summaryVerb: "rode",
    loggedOrTap: "Logged ride or a tap",
    loggedOnly: "Logged ride only",
    loggedNoun: "rides",
  },
  any: {
    tile: "Any workout",
    verb: "Move",
    noun: "workout",
    nouns: "workouts",
    titleNoun: "workout",
    question: "Did you work out today?",
    tonal: "I moved, check in",
    log: "Log your workout",
    view: "View workout",
    summaryVerb: "worked out",
    loggedOrTap: "Logged workout or a tap",
    loggedOnly: "Logged workout only",
    loggedNoun: "workouts",
  },
} as const;

export type CheckInActivityWording = (typeof checkInActivityWording)[CheckInActivity];

export function checkInWording(activity: CheckInActivity): CheckInActivityWording {
  return checkInActivityWording[activity];
}

export function kindPhrase(kind: CompetitionKind | "checkin" | "timed"): string {
  return kind === "checkin" ? challengesCopy["KND-03"] : challengesCopy["KND-02"];
}

/** FINAL copy for Check-in screens. Each key is a Studio id. */
export const challengesCopy = {
  "KND-01": "Kind",
  "KND-02": "Leaderboard challenge",
  "KND-03": "Check-in challenge",
  "KND-04": "Top total wins. Ties share a place.",
  "KND-05": "Everyone can hit the goal. No ranking.",
  "CI-01": "Activity",
  "CI-01a": "Run",
  "CI-01b": "Walk",
  "CI-01c": "Cycling",
  "CI-01d": "Any workout",
  "CI-02": "Length",
  "CI-02a": "7 days",
  "CI-02b": "14 days",
  "CI-02c": "30 days",
  "CI-03": "Goal",
  "CI-03a": "Every day",
  "CI-03b": "Some days",
  "CI-04": "{N} of {L} days",
  "CI-05": "Counts as a check-in",
  "CI-06": "Logged run or a tap",
  "CI-07": "Logged run only",
  "CI-09": "{L}-day {activity}",
  "CI-10": {
    some: "Check-in challenge · {verb} {N} of {L} days · {dates}",
    every: "Check-in challenge · {verb} every day · {dates}",
  },
  "CI-11": {
    owner: "logged {nouns} or a tap · you join automatically",
    ownerLoggedOnly: "logged {nouns} only · you join automatically",
    member: "logged {nouns} or a tap · you join on approval",
    memberLoggedOnly: "logged {nouns} only · you join on approval",
  },
  "CI-12": "Only {nouns} you post to this crew check you in.",
  "LB-10": "Leaderboard challenge · {rule} · {dates}",
  "LB-11": {
    owner: "you join automatically",
    member: "you join if {owner} approves",
    memberShort: "you join on approval",
  },
  "DET-13-CI": "Once you join, {nouns} you post to this crew check you in.",
  "CI-20": {
    some: "Check-in challenge · {verb} {N} of {L} days · {dates}",
    every: "Check-in challenge · {verb} every day · {dates}",
  },
  "CI-21": {
    live: "Day {d} of {L} · {k} of {m} members in",
    last: "Day {L} of {L} · last day · {k} of {m} members in",
    starting: "Starts {date} · {k} of {m} members in",
  },
  "CI-22": "Today · {DayMonD} · until midnight {zone}",
  "CI-23": "Did you run today?",
  "CI-24": "You’re on a {s}-day streak. Check in to keep it going.",
  "CI-25": "Log your run",
  "CI-26": "I ran, check in",
  "CI-27": "A logged {noun} checks you in and posts to your crew.",
  "CI-28": "This one counts logged {nouns} only.",
  "CI-29": "You’re checked in",
  "CI-30": "Your {distance} {activity} · {time}",
  "CI-30-noDistance": "Your {activity} · {time}",
  "CI-31": {
    streak: "Checked in with a tap · {s}-day streak",
    tap: "Checked in with a tap",
  },
  "CI-32": "Checked in. Log it to share with your crew.",
  "CI-33": "Missed yesterday? Check in for {DayMonD}",
  "CI-40": "Crew progress",
  "CI-41": "You first, then A–Z",
  "CI-42": {
    streak: "{n} of {N} days · {s}-day streak",
    days: "{n} of {N} days",
  },
  "CI-43": {
    live: "Checked in · Missed · Today · To come",
    finished: "Checked in · Missed",
  },
  "CI-44": "Your days",
  "CI-45": {
    inProgress: "{n} of {N} days · {remaining} to go · {s}-day streak",
    inProgressNoStreak: "{n} of {N} days · {remaining} to go",
    goalHit: "Goal hit · {n} days",
    finishedHit: "{n} of {N} days · goal hit",
    finished: "{n} of {N} days",
  },
  "CI-46": "Your {nouns} that counted",
  "CI-50": {
    chip: "Goal hit",
    days: "Goal hit · {n} days",
  },
  "CI-51": "{k} of {m} hit the goal",
  "CI-52": {
    some: "{names} {verb} {N}+ days · {total} {noun} days as a crew",
    everyone: "Everyone {verb} {N}+ days · {total} {noun} days as a crew",
    nobody: "{total} {noun} days as a crew",
  },
  "CI-53": "Results are frozen",
  "CI-60": "Check-in challenge · day {d} of {L} · you: {n} of {N} days",
  "CI-61": "Check-in challenge · starts {date} · {k} of {m} in",
  "CI-62": {
    live: "Leaderboard challenge · ends in {N} days · you’re {rank}",
    liveOne: "Leaderboard challenge · ends in 1 day · you’re {rank}",
    liveToday: "Leaderboard challenge · ends today · you’re {rank}",
    liveTied: "Leaderboard challenge · ends in {N} days · tied {rank}",
    liveTiedOne: "Leaderboard challenge · ends in 1 day · tied {rank}",
    liveTiedToday: "Leaderboard challenge · ends today · tied {rank}",
    liveNotJoined: "Leaderboard challenge · ends in {N} days · {n} of {m} in",
    liveNotJoinedOne: "Leaderboard challenge · ends in 1 day · {n} of {m} in",
    liveNotJoinedToday: "Leaderboard challenge · ends today · {n} of {m} in",
    starting: "Leaderboard challenge · starts {date} · {n} of {m} in",
    endedOne: "Leaderboard challenge · {name} won · {value}",
    endedTwo: "Leaderboard challenge · {name} and {name2} won",
    endedMany: "Leaderboard challenge · {n} co-winners · {value} each",
    endedZero: "Leaderboard challenge · no workouts counted",
  },
  "CI-63": {
    full: "{kind} · from {name} · starts {date}",
    short: "{kind} · from {name} · {date}",
  },
  "CI-64": "Checked in to {title} · day {d}",
  "CI-70": "Check-in removed",
  "CI-71": "Checked in for {DayMonD}. Log it to share.",
  "CI-72": "Couldn’t check in. Try again.",
  "CI-73": "Check in for day {d}.",
  "CI-74": "{n} of {L} days",
  "CI-75": "Nobody hit the goal this time.",
  "CI-76": "Check-in challenge · {k} of {m} hit the goal",
  "CI-77": "Once you join, {nouns} you post to this crew check you in.",
  "CI-78": {
    open: "Day {d} of {L} · check in today",
    done: "Day {d} of {L} · checked in",
  },
  "CI-79": "Missed the last day? Check in for {MonD}",
  "CI-80": "This challenge was cancelled.",
  "CI-81": "{name} will be taken out of {title}. They’ll see it when they open Challenges. No reason is shared.",
  "ADD-04-CI": "{title} ends for the whole crew. This can’t be undone.",
  "LB-20": "Leaderboard challenge · {rule} · {dates}",
  "LST-CH-09": "{kind} · Waiting for approval · starts {date}",
  "LST-CH-10": "{kind} · Not approved · edit and send again",
  "LST-CH-11": "{kind} · Expired · edit dates to resend",
  "LST-CH-20": "{kind} · Your entry was removed",
  "VO-18-CI": "Cancel this challenge? {title} ends for the whole crew, this can’t be undone",
  "VO-21-CI": "{title}, cancelled, progress as it was when it was cancelled",
  "VO-C1": "{log}, checks you in for today",
  "VO-C2": "{tonal} for today without logging",
  "VO-C3": {
    done: "{name}, {n} of {N} days, {streakPart}checked in today",
    open: "{name}, {n} of {N} days, {streakPart}not checked in yet",
  },
  "VO-C4": {
    done: "{date}, checked in",
    missed: "{date}, missed",
    today: "{date}, today, not checked in yet",
    upcoming: "{date}, to come",
  },
  "VO-C5": "{name}, goal hit, {n} days",
  "VO-C6": {
    some: "{k} of {m} hit the goal. {names} {verb} {N} or more days.",
    everyone: "{k} of {m} hit the goal. Everyone {verb} {N} or more days.",
  },
  "VO-C7": {
    yesterday: "Missed yesterday? Check in for {spoken}",
    last: "Missed the last day? Check in for {spoken}",
  },
  "VO-C8": "You’re checked in today, from your {distance} {noun} at {time}",
  "VO-C8-noDistance": "You’re checked in today, from your {noun} at {time}",
  "VO-C9": "You’re checked in today with a tap",
  "VO-C10": "Goal, {N} of {L} days",
  "VO-C11": {
    leaderboard: "Leaderboard challenge, selected",
    checkin: "Check-in challenge, selected",
  },
  "VO-UNDO": "Undo check-in",
  "VO-VIEW": "View {noun}",
} as const;

export const challengesCopyFamilyIds = Object.keys(challengesCopy) as Array<keyof typeof challengesCopy>;

export const CHECKIN_LENGTHS = [7, 14, 30] as const;
export type CheckInLength = (typeof CHECKIN_LENGTHS)[number];

export function defaultCheckInGoalDays(length: number) {
  return Math.ceil(length * (2 / 3));
}

export function suggestedCheckInTitle(length: number, activity: CheckInActivity) {
  return interpolateCompetitionCopy(challengesCopy["CI-09"], {
    L: length,
    activity: checkInWording(activity).titleNoun,
  });
}

export function checkInJoinHelper(activity: CheckInActivity) {
  return interpolateCompetitionCopy(challengesCopy["DET-13-CI"], {
    nouns: checkInWording(activity).nouns,
  });
}

export function checkInCreateNotice(activity: CheckInActivity) {
  return interpolateCompetitionCopy(challengesCopy["CI-12"], {
    nouns: checkInWording(activity).nouns,
  });
}

export function checkInPreviewRule(input: {
  activity: CheckInActivity;
  dates: string;
  everyDay: boolean;
  goalDays: number;
  length: number;
}) {
  const verb = checkInWording(input.activity).verb;
  if (input.everyDay) {
    return interpolateCompetitionCopy(challengesCopy["CI-10"].every, {
      verb,
      dates: input.dates,
    });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-10"].some, {
    verb,
    N: input.goalDays,
    L: input.length,
    dates: input.dates,
  });
}

export function checkInPreviewHelper(input: {
  activity: CheckInActivity;
  allowManual: boolean;
  role: "owner" | "member";
}) {
  const nouns = checkInWording(input.activity).nouns;
  if (input.role === "owner") {
    return interpolateCompetitionCopy(
      input.allowManual ? challengesCopy["CI-11"].owner : challengesCopy["CI-11"].ownerLoggedOnly,
      { nouns },
    );
  }
  return interpolateCompetitionCopy(
    input.allowManual ? challengesCopy["CI-11"].member : challengesCopy["CI-11"].memberLoggedOnly,
    { nouns },
  );
}

export function leaderboardPreviewHelper(input: {
  ownerFirstName: string;
  role: "owner" | "member";
  short?: boolean;
}) {
  if (input.role === "owner") return challengesCopy["LB-11"].owner;
  if (input.short) return challengesCopy["LB-11"].memberShort;
  const filled = interpolateCompetitionCopy(challengesCopy["LB-11"].member, {
    owner: input.ownerFirstName,
  });
  return filled.length > 58 ? challengesCopy["LB-11"].memberShort : filled;
}

export function checkInHeaderRule(input: {
  activity: CheckInActivity;
  dates: string;
  everyDay: boolean;
  goalDays: number;
  length: number;
}) {
  const verb = checkInWording(input.activity).verb;
  if (input.everyDay) {
    return interpolateCompetitionCopy(challengesCopy["CI-20"].every, {
      verb,
      dates: input.dates,
    });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-20"].some, {
    verb,
    N: input.goalDays,
    L: input.length,
    dates: input.dates,
  });
}

export function checkInHighlightLine(title: string, day: number) {
  const trimmed = String(title ?? "").trim();
  const shown = trimmed.length > 26 ? `${trimmed.slice(0, 25).trimEnd()}…` : trimmed;
  const d = Number.isFinite(day) ? day : 1;
  return interpolateCompetitionCopy(challengesCopy["CI-64"], { title: shown, d });
}

export function serialCommaNames(names: string[]) {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

export function checkInTotalDaysLabel(total: number, noun: string) {
  if (total === 1) return `1 ${noun} day`;
  return `${total} ${noun} days`;
}

/** CI-63: drop "starts" when a name is longer than 16 characters. */
export function requestListSubtitle(kind: string, name: string, date: string) {
  if (name.length > 16) {
    return interpolateCompetitionCopy(challengesCopy["CI-63"].short, { kind, name, date });
  }
  return interpolateCompetitionCopy(challengesCopy["CI-63"].full, { kind, name, date });
}

export function undoCheckInActionLabel() {
  return challengesCopy["VO-UNDO"];
}

export function viewCheckInWorkoutActionLabel(activity: CheckInActivity) {
  return interpolateCompetitionCopy(challengesCopy["VO-VIEW"], {
    noun: checkInWording(activity).noun,
  });
}
