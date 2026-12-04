import {
  getCompetitionDetailForMember,
  updateCompetitionForMember,
} from "@repin/db";
import {
  editApprovedCompetitionSchema,
  groupIdSchema,
  parseCreateCompetition,
} from "@repin/validation";
import { NextResponse } from "next/server";

import {
  competitionNotFound,
  handleCompetitionRouteError,
} from "../../../../../../lib/competitions-route";
import { requireApplicationUser } from "../../../../../../lib/supabase-auth";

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

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireApplicationUser(request);
    const parsedIds = await ids(context);
    if (!parsedIds) return competitionNotFound();
    const detail = await getCompetitionDetailForMember({
      userId: user.id,
      groupId: parsedIds.groupId,
      competitionId: parsedIds.competitionId,
    });
    if (!detail) return competitionNotFound();
    return NextResponse.json(detail, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Competition could not be loaded");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireApplicationUser(request);
    const parsedIds = await ids(context);
    if (!parsedIds) return competitionNotFound();
    const body: unknown = await request.json().catch(() => null);
    const full = parseCreateCompetition(body, new Date());
    const titleOnly = editApprovedCompetitionSchema.safeParse(body);
    if (!full.success && !titleOnly.success) {
      const startIssue = !full.success
        ? full.error.issues.find((issue) => issue.path[0] === "startsAt")
        : undefined;
      if (startIssue?.message) {
        return NextResponse.json(
          { error: "start_in_past", message: startIssue.message },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
      return NextResponse.json(
        { error: "invalid_request", message: "Check the competition details" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    const data = full.success ? full.data : titleOnly.success ? titleOnly.data : null;
    if (!data) {
      return NextResponse.json(
        { error: "invalid_request", message: "Check the competition details" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    const updated = await updateCompetitionForMember({
      userId: user.id,
      groupId: parsedIds.groupId,
      competitionId: parsedIds.competitionId,
      data,
    });
    if (!updated) return competitionNotFound();
    return NextResponse.json(updated, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Competition could not be updated");
  }
}
