import { checkInForMember, undoCheckInForMember } from "@repin/db";
import { checkInRequestSchema, groupIdSchema } from "@repin/validation";
import { NextResponse } from "next/server";

import {
  competitionNotFound,
  handleCompetitionRouteError,
} from "../../../../../../../lib/competitions-route";
import { requireApplicationUser } from "../../../../../../../lib/supabase-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; cid: string }> };

async function ids(context: RouteContext) {
  const { id, cid } = await context.params;
  const groupId = groupIdSchema.safeParse(id);
  const competitionId = groupIdSchema.safeParse(cid);
  if (!groupId.success || !competitionId.success) return null;
  return { groupId: groupId.data, competitionId: competitionId.data };
}

async function parseWhich(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  return checkInRequestSchema.safeParse(body);
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireApplicationUser(request);
    const parsedIds = await ids(context);
    if (!parsedIds) return competitionNotFound();
    const parsed = await parseWhich(request);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_request", message: "Check in for today or yesterday" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    const checkedIn = await checkInForMember({
      userId: user.id,
      groupId: parsedIds.groupId,
      competitionId: parsedIds.competitionId,
      which: parsed.data.which,
    });
    if (!checkedIn) return competitionNotFound();
    return NextResponse.json(checkedIn, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Couldn't check in. Try again.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const user = await requireApplicationUser(request);
    const parsedIds = await ids(context);
    if (!parsedIds) return competitionNotFound();
    const parsed = await parseWhich(request);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_request", message: "Check in for today or yesterday" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    const undone = await undoCheckInForMember({
      userId: user.id,
      groupId: parsedIds.groupId,
      competitionId: parsedIds.competitionId,
      which: parsed.data.which,
    });
    if (!undone) return competitionNotFound();
    return NextResponse.json(undone, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Couldn't undo this check-in");
  }
}
