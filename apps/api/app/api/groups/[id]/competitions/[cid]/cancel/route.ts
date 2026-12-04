import { cancelCompetitionForMember } from "@repin/db";
import { groupIdSchema } from "@repin/validation";

import {
  competitionNotFound,
  handleCompetitionRouteError,
} from "../../../../../../../lib/competitions-route";
import { requireApplicationUser } from "../../../../../../../lib/supabase-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; cid: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireApplicationUser(request);
    const { id, cid } = await context.params;
    const groupId = groupIdSchema.safeParse(id);
    const competitionId = groupIdSchema.safeParse(cid);
    if (!groupId.success || !competitionId.success) return competitionNotFound();
    const cancelled = await cancelCompetitionForMember({
      userId: user.id,
      groupId: groupId.data,
      competitionId: competitionId.data,
    });
    if (!cancelled) return competitionNotFound();
    return Response.json(cancelled, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Competition could not be cancelled");
  }
}
