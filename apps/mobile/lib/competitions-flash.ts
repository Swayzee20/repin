import type { CompetitionSummary } from "@repin/types";

import { markWorkoutDataStale } from "./data-freshness";

let flash: string | null = null;
let pendingCancel: { groupId: string; row: CompetitionSummary } | null = null;

export function setCompetitionsFlash(message: string) {
  flash = message;
}

export function consumeCompetitionsFlash() {
  const message = flash;
  flash = null;
  return message;
}

export function rememberCancelledCompetition(groupId: string, row: CompetitionSummary) {
  pendingCancel = { groupId, row: { ...row, state: "cancelled" } };
  markWorkoutDataStale();
}

export function peekCancelledCompetition(groupId: string | null) {
  if (!groupId || pendingCancel?.groupId !== groupId) return null;
  return pendingCancel.row;
}

export function clearCancelledCompetition(groupId?: string) {
  if (!groupId || pendingCancel?.groupId === groupId) pendingCancel = null;
}
