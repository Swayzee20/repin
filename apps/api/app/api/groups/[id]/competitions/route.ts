import {
  createCompetitionForMember,
  listCompetitionsForMember,
} from "@repin/db";
import {
  groupIdSchema,
  listCompetitionsQuerySchema,
  parseCreateCompetition,
} from "@repin/validation";
import { NextResponse } from "next/server";

import {
  competitionNotFound,
  handleCompetitionRouteError,
} from "../../../../../lib/competitions-route";
import { requireApplicationUser } from "../../../../../lib/supabase-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await requireApplicationUser(request);
    const { id } = await context.params;
    const groupId = groupIdSchema.safeParse(id);
    if (!groupId.success) return competitionNotFound();

    const url = new URL(request.url);
    const query = listCompetitionsQuerySchema.safeParse({
      state: url.searchParams.get("state") ?? undefined,
      timeZone: url.searchParams.get("timeZone") ?? undefined,
    });
    if (!query.success) {
      return NextResponse.json(
        { error: "invalid_request", message: "Choose open or ended and a valid time zone" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const list = await listCompetitionsForMember({
      userId: user.id,
      groupId: groupId.data,
      state: query.data.state,
    });
    if (!list) return competitionNotFound();
    return NextResponse.json(list, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleCompetitionRouteError(error, "Competitions could not be loaded");
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireApplicationUser(request);
    const { id } = await context.params;
    const groupId = groupIdSchema.safeParse(id);
    if (!groupId.success) return competitionNotFound();

    const body: unknown = await request.json().catch(() => null);
    const parsed = parseCreateCompetition(body, new Date());
    if (!parsed.success) {
      const startIssue = parsed.error.issues.find((issue) => issue.path[0] === "startsAt");
      if (startIssue?.message) {
        return NextResponse.json(
          { error: startIssue.message, code: "start_in_past", message: startIssue.message },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
      const invalid = parsed.error.issues[0]?.message ?? "Check the competition details";
      return NextResponse.json(
        { error: invalid, code: "invalid_request", message: invalid },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const created = await createCompetitionForMember({
      userId: user.id,
      groupId: groupId.data,
      data: parsed.data,
    });
    if (!created) return competitionNotFound();
    return NextResponse.json(created, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleCompetitionRouteError(error, "Competition could not be created");
  }
}
