import { interpolateCompetitionCopy } from "./competitions-copy";

/** REV, DET, WIN, ADD, TST-01–05/08/09, and VoiceOver for those screens. */
export const competitionsDetailCopy = {
  "REV-01": "Your request",
  "REV-02": "Competition request",
  "REV-03": "Waiting for {owner} to approve.",
  "REV-03b": "Waiting for your approval.",
  "REV-04": "You can edit or withdraw it while it waits. If it isn’t approved by the start time, it expires.",
  "REV-05": "Edit request",
  "REV-06": "Withdraw request",
  "REV-07": "Not approved.",
  "REV-08": "No reason was given. You can change the rules and send it again as a new request.",
  "REV-09": "Edit and send again",
  "REV-10": "Expired. It wasn’t approved before its start date.",
  "REV-11": "Pick new dates and send it again. It goes in as a new request.",
  "REV-12": "Edit dates and send again",
  "REV-13": "Your crew sees this only after you approve. Nobody can join until then.",
  "REV-14": "Start date has passed, so it can’t be approved.",
  "REV-15": {
    upcoming: "From {name} · starts {date}",
    expired: "From {name} · was set to start {date}",
  },
  "REV-15b": {
    upcoming: "Starts {date}",
    expired: "Was set to start {date}",
    today: "Was set to start today",
  },
  "REV-16": "Decline",
  "REV-17": "Approve",
  "REV-18": "Decline this request?",
  "REV-19": "{name} will see “Not approved.” No reason is shared, and they can send it again.",
  "REV-20": { cancel: "Cancel", decline: "Decline" },
  "REV-21": "Withdraw this request?",
  "REV-22": "You can send it again later. That counts as a new request toward your limit.",
  "REV-23": { cancel: "Cancel", withdraw: "Withdraw" },
  "REV-24": "Your crew has 3 competitions open. You can approve this once one ends or is cancelled.",
  "DET-01": "Competition",
  "DET-02": "{title}",
  "DET-03": "{rule} · days end at midnight {zone}",
  "DET-04": { days: "Ends in {N} days", oneDay: "Ends in 1 day", today: "Ends today" },
  "DET-05": "{n} of {m} members in",
  "DET-06": {
    days: "Ends in {N} days · {n} of {m} members in",
    oneDay: "Ends in 1 day · {n} of {m} members in",
    today: "Ends today · {n} of {m} members in",
  },
  "DET-07": "Ended · final results in {time}",
  "DET-07b": "Workouts logged in time can still count until then.",
  "DET-08": "Results are frozen",
  "DET-09": "Your workouts that counted ›",
  "DET-10": "You",
  "DET-11": "1=",
  "DET-12": "Join competition",
  "DET-13": "Once you join, workouts you post to {crew} count.",
  "DET-14": "Leave competition",
  "DET-15": "Leave this competition?",
  "DET-16": "Your entry in {title} will be withdrawn from the standings.",
  "DET-16-short": "Your entry in {title} will be withdrawn.",
  "DET-17": { cancel: "Cancel", leave: "Leave" },
  "DET-18": "Joining closed 24 hours after it started.",
  "DET-19": "Standings are only shown to members who joined. You can still cheer your crew on.",
  "DET-20": "Starts {date} · {n} of {m} members in",
  "DET-21": "Ranks appear once it starts.",
  "WIN-01": { one: "{name} won", two: "{name} and {name2} won" },
  "WIN-02": { one: "{value}", tied: "{value} each · co-winners" },
  "WIN-03": "",
  "WIN-04": "No workouts counted this time.",
  "WIN-05": "{name}, {name2}, and {name3} won",
  "TST-01": "Competition approved",
  "TST-02": "Request declined",
  "TST-03": "Request withdrawn",
  "TST-04": "You’re in",
  "TST-05": "You left {title}",
  "TST-05-long": "You left the competition",
  "TST-08": "Competition cancelled",
  "TST-09": "Entry removed",
  "ADD-01": "Cancel competition",
  "ADD-02": "Remove entry",
  "ADD-03": "Cancel this competition?",
  "ADD-04": "{title} ends for the whole crew, with no winner. This can’t be undone.",
  "ADD-05": "Keep it",
  "ADD-06": "Cancel it",
  "ADD-07": "Remove this entry?",
  "ADD-08": "{name} will be taken out of {title}. They’ll see it when they open Competitions. No reason is shared.",
  "ADD-09": "Cancel",
  "ADD-10": "Remove",
  "ADD-11": "Cancelled",
  "ADD-12": "Cancelled · {date}",
  "ADD-13": "This competition was cancelled.",
  "ADD-14": "No winner was named",
  "ADD-15": "Standings as they were when it was cancelled.",
  "ADD-16": "Removed entries",
  "ADD-17": "No score shown",
  "ADD-18": "Your entry was removed from this competition.",
  "ADD-19": "Your posts aren’t affected. You can follow along, but you can’t rejoin this one.",
  "ADD-20": "Your entry was removed",
  "ADD-21": "",
  "ADD-22": "",
  "VO-06": "Approve request",
  "VO-07": "Decline request",
  "VO-08": "Join competition",
  "VO-09": "Leave competition",
  "VO-11": "Withdraw request",
  "VO-12": "Rank {rank}, {name}, {value}, you",
  "VO-13": "Tied for rank {rank}, {name}, {value}",
  "VO-15": "Cancel competition",
  "VO-16": "More actions, {name}",
  "VO-17": "Remove entry",
  "VO-18": "Cancel this competition? {title} ends for the whole crew, with no winner, this can’t be undone",
  "VO-19": "Remove this entry? {name} will be taken out of {title}, they’ll see that their entry was removed, no reason is shared",
  "VO-20": "{title}, cancelled, {date}",
  "VO-21": "{title}, cancelled, no winner was named, standings as they were when it was cancelled",
  "VO-22": "{name}, removed, no score shown",
  "VO-23": "Your entry was removed from this competition, you can still follow along but can’t rejoin",
  "VO-25": "Approve request, dimmed, Your crew has 3 competitions open, you can approve this once one ends or is cancelled",
  "VO-26": "{title}, joining closed 24 hours after it started, standings are only shown to members who joined",
  "VO-27": "Starts {date}, {n} of {m} members in",
  "VO-28": "Withdraw this request? You can send it again later, that counts as a new request toward your limit",
  "VO-29": "{title}, your entry was removed",
  "VO-30": "{title}, no workouts counted this time, results are frozen",
  "VO-N07": {
    one: "{name} won with {value}",
    two: "{name} and {name2} won, tied at {value} each",
    many: "{name}, {name2}, and {name3} won, tied at {value} each",
  },
  "VO-N08": "{title}, {rule}, ends in {N} days, {n} of {m} members in",
  "VO-N09": "Your workouts that counted",
} as const;

export const competitionsDetailCopyFamilyIds = [
  "REV-01", "REV-02", "REV-03", "REV-03b", "REV-04", "REV-05", "REV-06", "REV-07",
  "REV-08", "REV-09", "REV-10", "REV-11", "REV-12", "REV-13", "REV-14", "REV-15",
  "REV-15b", "REV-16", "REV-17", "REV-18", "REV-19", "REV-20", "REV-21", "REV-22",
  "REV-23", "REV-24",
  "DET-01", "DET-02", "DET-03", "DET-04", "DET-05", "DET-06", "DET-07", "DET-07b",
  "DET-08", "DET-09", "DET-10", "DET-11", "DET-12", "DET-13", "DET-14", "DET-15",
  "DET-16", "DET-17", "DET-18", "DET-19", "DET-20", "DET-21",
  "WIN-01", "WIN-02", "WIN-03", "WIN-04", "WIN-05",
  "TST-01", "TST-02", "TST-03", "TST-04", "TST-05", "TST-08", "TST-09",
  "ADD-01", "ADD-02", "ADD-03", "ADD-04", "ADD-05", "ADD-06", "ADD-07", "ADD-08",
  "ADD-09", "ADD-10", "ADD-11", "ADD-12", "ADD-13", "ADD-14", "ADD-15", "ADD-16",
  "ADD-17", "ADD-18", "ADD-19", "ADD-20", "ADD-21", "ADD-22",
  "VO-06", "VO-07", "VO-08", "VO-09", "VO-11", "VO-12", "VO-13",
  "VO-15", "VO-16", "VO-17", "VO-18", "VO-19", "VO-20", "VO-21", "VO-22", "VO-23",
  "VO-25", "VO-26", "VO-27", "VO-28", "VO-29", "VO-30",
  "VO-N07", "VO-N08", "VO-N09",
] as const;

export function membersInCopy(n: number, m: number) {
  return interpolateCompetitionCopy(competitionsDetailCopy["DET-05"], { n, m });
}

export function joinHelperCopy(crewName: string) {
  return interpolateCompetitionCopy(competitionsDetailCopy["DET-13"], { crew: crewName });
}

export function leaveToast(title: string) {
  const filled = interpolateCompetitionCopy(competitionsDetailCopy["TST-05"], { title });
  return filled.length <= 36 ? filled : competitionsDetailCopy["TST-05-long"];
}

export function leaveConfirmBody(title: string) {
  const filled = interpolateCompetitionCopy(competitionsDetailCopy["DET-16"], { title });
  return filled.length <= 90
    ? filled
    : interpolateCompetitionCopy(competitionsDetailCopy["DET-16-short"], { title });
}

export function formatWinnerNames(names: string[]) {
  if (names.length === 0) return "";
  if (names.length === 1) {
    return interpolateCompetitionCopy(competitionsDetailCopy["WIN-01"].one, { name: names[0] });
  }
  if (names.length === 2) {
    return interpolateCompetitionCopy(competitionsDetailCopy["WIN-01"].two, {
      name: names[0],
      name2: names[1],
    });
  }
  const last = names[names.length - 1];
  const head = names.slice(0, -1).join(", ");
  return `${head}, and ${last} won`;
}

export function winnerValueLine(value: string, tied: boolean) {
  return tied
    ? interpolateCompetitionCopy(competitionsDetailCopy["WIN-02"].tied, { value })
    : interpolateCompetitionCopy(competitionsDetailCopy["WIN-02"].one, { value });
}

export function winnerCardAccessibility(names: string[], value: string) {
  if (names.length === 1) {
    return interpolateCompetitionCopy(competitionsDetailCopy["VO-N07"].one, {
      name: names[0],
      value,
    });
  }
  if (names.length === 2) {
    return interpolateCompetitionCopy(competitionsDetailCopy["VO-N07"].two, {
      name: names[0],
      name2: names[1],
      value,
    });
  }
  return interpolateCompetitionCopy(competitionsDetailCopy["VO-N07"].many, {
    name: names[0] ?? "",
    name2: names[1] ?? "",
    name3: names[2] ?? "",
    value,
  });
}

export function standingAccessibility(input: {
  isViewer: boolean;
  name: string;
  rank: string;
  tied: boolean;
  value: string;
}) {
  if (input.tied) {
    return interpolateCompetitionCopy(competitionsDetailCopy["VO-13"], {
      rank: input.rank,
      name: input.name,
      value: input.value,
    });
  }
  if (input.isViewer) {
    return interpolateCompetitionCopy(competitionsDetailCopy["VO-12"], {
      rank: input.rank,
      name: input.name,
      value: input.value,
    });
  }
  return `Rank ${input.rank}, ${input.name}, ${input.value}`;
}

export function cancelConfirmBody(title: string) {
  return interpolateCompetitionCopy(competitionsDetailCopy["ADD-04"], { title });
}

export function removeConfirmBody(name: string, title: string) {
  return interpolateCompetitionCopy(competitionsDetailCopy["ADD-08"], { name, title });
}

export function declineConfirmBody(name: string) {
  return interpolateCompetitionCopy(competitionsDetailCopy["REV-19"], { name });
}

export function waitingNotice(role: "owner" | "creator" | "member", ownerFirstName: string) {
  if (role === "owner") return competitionsDetailCopy["REV-03b"];
  return interpolateCompetitionCopy(competitionsDetailCopy["REV-03"], { owner: ownerFirstName });
}
