import { resendCompetitionRequest } from "@repin/db";
import { groupIdSchema, parseCreateCompetition } from "@repin/validation";
import { NextResponse } from "next/server";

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
    const body: unknown = await request.json().catch(() => null);
    const parsed = parseCreateCompetition(body, new Date());
    if (!parsed.success) {
      const startIssue = parsed.error.issues.find((issue) => issue.path[0] === "startsAt");
      if (startIssue?.message) {
        return NextResponse.json(
          { error: "start_in_past", message: startIssue.message },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
      return NextResponse.json(
        { error: "invalid_request", message: parsed.error.issues[0]?.message ?? "Check the competition details" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    const resent = await resendCompetitionRequest({
      userId: user.id,
      groupId: groupId.data,
      competitionId: competitionId.data,
      data: parsed.data,
    });
    if (!resent) return competitionNotFound();
    return NextResponse.json(resent, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Request could not be resent");
  }
}
