import { joinCompetitionForMember } from "@repin/db";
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
    const joined = await joinCompetitionForMember({
      userId: user.id,
      groupId: groupId.data,
      competitionId: competitionId.data,
    });
    if (!joined) return competitionNotFound();
    return Response.json(joined, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Could not join this competition");
  }
}
