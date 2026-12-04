import { CompetitionRequestError } from "@repin/db";
import { NextResponse } from "next/server";

import { reportUnexpectedRouteError } from "./sentry";
import { AuthenticationError } from "./supabase-auth";

export const COMPETITION_NOT_FOUND = { error: "not_found" } as const;

export function competitionNotFound() {
  return NextResponse.json(COMPETITION_NOT_FOUND, {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

export function handleCompetitionRouteError(error: unknown, fallback: string) {
  if (error instanceof AuthenticationError) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (error instanceof CompetitionRequestError) {
    return NextResponse.json(
      { error: error.message, code: error.code, message: error.message },
      { status: error.statusCode, headers: { "Cache-Control": "no-store" } },
    );
  }
  reportUnexpectedRouteError(fallback, error);
  return NextResponse.json(
    { error: fallback },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
