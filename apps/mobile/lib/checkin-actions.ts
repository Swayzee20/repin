import type { CheckInWhich, CompetitionDetail } from "@repin/types";
import { challengesCopy } from "@repin/validation";

import { backfillToast, yesterdayDate } from "./checkin-state";
import { postCompetitionCheckIn, undoCompetitionCheckIn } from "./competitions-detail-api";

export async function runCompetitionCheckIn(input: {
  competitionId: string;
  groupId: string;
  now: Date;
  timeZone: string;
  which: CheckInWhich;
}): Promise<{ detail: CompetitionDetail; toast: string }> {
  const detail = await postCompetitionCheckIn({
    competitionId: input.competitionId,
    groupId: input.groupId,
    which: input.which,
  });
  return {
    detail,
    toast: input.which === "yesterday"
      ? backfillToast(yesterdayDate(input.now, input.timeZone), input.timeZone)
      : challengesCopy["CI-32"],
  };
}

export async function runCompetitionUndoCheckIn(input: {
  competitionId: string;
  groupId: string;
  which: CheckInWhich;
}): Promise<{ detail: CompetitionDetail; toast: string }> {
  const detail = await undoCompetitionCheckIn({
    competitionId: input.competitionId,
    groupId: input.groupId,
    which: input.which,
  });
  return { detail, toast: challengesCopy["CI-70"] };
}

export function checkInActionErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) return error.message;
  return challengesCopy["CI-72"];
}
