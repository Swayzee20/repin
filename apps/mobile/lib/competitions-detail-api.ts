import type { CheckInWhich, CompetitionDetail } from "@repin/types";

import { apiErrorMessage } from "./api";
import { markWorkoutDataStale } from "./data-freshness";
import { supabase } from "./supabase";

const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

export type CompetitionDetailApiError = Error & {
  code?: string;
  status: number;
};

async function authHeader() {
  if (!supabase) throw new Error("Sign in to manage challenges.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Sign in to manage challenges.");
  return { Authorization: `Bearer ${data.session.access_token}` };
}

async function readJson<T>(response: Response) {
  const body = (await response.json().catch(() => null)) as T & { code?: string; error?: string };
  if (!response.ok) {
    const error = new Error(apiErrorMessage(response.status, body)) as CompetitionDetailApiError;
    error.status = response.status;
    error.code = body?.code;
    throw error;
  }
  return body;
}

function unwrapCompetition(body: { competition?: CompetitionDetail } | CompetitionDetail): CompetitionDetail {
  if (body && typeof body === "object" && "competition" in body && body.competition) {
    return body.competition;
  }
  return body as CompetitionDetail;
}

function competitionUrl(groupId: string, competitionId: string, suffix = "") {
  return `${apiUrl}/api/groups/${encodeURIComponent(groupId)}/competitions/${encodeURIComponent(competitionId)}${suffix}`;
}

async function postAction(input: {
  competitionId: string;
  groupId: string;
  stale?: boolean;
  suffix: string;
}): Promise<CompetitionDetail> {
  const headers = await authHeader();
  const response = await fetch(competitionUrl(input.groupId, input.competitionId, input.suffix), {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  const body = await readJson<{ competition?: CompetitionDetail } | CompetitionDetail>(response);
  if (input.stale) markWorkoutDataStale();
  return unwrapCompetition(body);
}

export async function getCompetitionDetail(input: {
  competitionId: string;
  groupId: string;
}): Promise<CompetitionDetail> {
  const headers = await authHeader();
  const response = await fetch(competitionUrl(input.groupId, input.competitionId), {
    headers,
    signal: AbortSignal.timeout(7_500),
  });
  const body = await readJson<{ competition?: CompetitionDetail } | CompetitionDetail>(response);
  return unwrapCompetition(body);
}

export function joinCompetition(input: { competitionId: string; groupId: string }) {
  return postAction({ ...input, stale: true, suffix: "/join" });
}

export function leaveCompetition(input: { competitionId: string; groupId: string }) {
  return postAction({ ...input, stale: true, suffix: "/leave" });
}

export function approveCompetition(input: { competitionId: string; groupId: string }) {
  return postAction({ ...input, suffix: "/approve" });
}

export function declineCompetition(input: { competitionId: string; groupId: string }) {
  return postAction({ ...input, suffix: "/decline" });
}

export function withdrawCompetition(input: { competitionId: string; groupId: string }) {
  return postAction({ ...input, suffix: "/withdraw" });
}

export function resendCompetition(input: { competitionId: string; groupId: string }) {
  return postAction({ ...input, suffix: "/resend" });
}

export function cancelCompetition(input: { competitionId: string; groupId: string }) {
  return postAction({ ...input, stale: true, suffix: "/cancel" });
}

export async function removeCompetitionEntry(input: {
  competitionId: string;
  groupId: string;
  userId: string;
}): Promise<CompetitionDetail> {
  const headers = await authHeader();
  const response = await fetch(
    `${competitionUrl(input.groupId, input.competitionId, "/entries")}/${encodeURIComponent(input.userId)}`,
    {
      method: "DELETE",
      headers,
      signal: AbortSignal.timeout(10_000),
    },
  );
  const body = await readJson<{ competition?: CompetitionDetail } | CompetitionDetail>(response);
  return unwrapCompetition(body);
}

export function isCompetitionNotFound(error: unknown) {
  return Boolean(error && typeof error === "object" && "status" in error && error.status === 404);
}

export async function postCompetitionCheckIn(input: {
  competitionId: string;
  groupId: string;
  which: CheckInWhich;
}): Promise<CompetitionDetail> {
  const headers = await authHeader();
  const response = await fetch(competitionUrl(input.groupId, input.competitionId, "/check-in"), {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ which: input.which }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await readJson<{ competition?: CompetitionDetail } | CompetitionDetail>(response);
  return unwrapCompetition(body);
}

export async function undoCompetitionCheckIn(input: {
  competitionId: string;
  groupId: string;
  which: CheckInWhich;
}): Promise<CompetitionDetail> {
  const headers = await authHeader();
  const response = await fetch(competitionUrl(input.groupId, input.competitionId, "/check-in"), {
    method: "DELETE",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ which: input.which }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await readJson<{ competition?: CompetitionDetail } | CompetitionDetail>(response);
  return unwrapCompetition(body);
}
