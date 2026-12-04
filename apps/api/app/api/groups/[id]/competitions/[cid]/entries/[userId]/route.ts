import { removeCompetitionEntryForMember } from "@repin/db";
import { groupIdSchema } from "@repin/validation";

import {
  competitionNotFound,
  handleCompetitionRouteError,
} from "../../../../../../../../lib/competitions-route";
import { requireApplicationUser } from "../../../../../../../../lib/supabase-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; cid: string; userId: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const user = await requireApplicationUser(request);
    const { id, cid, userId } = await context.params;
    const groupId = groupIdSchema.safeParse(id);
    const competitionId = groupIdSchema.safeParse(cid);
    const targetUserId = groupIdSchema.safeParse(userId);
    if (!groupId.success || !competitionId.success || !targetUserId.success) {
      return competitionNotFound();
    }
    const removed = await removeCompetitionEntryForMember({
      userId: user.id,
      groupId: groupId.data,
      competitionId: competitionId.data,
      targetUserId: targetUserId.data,
    });
    if (!removed) return competitionNotFound();
    return Response.json(removed, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Entry could not be removed");
  }
}
