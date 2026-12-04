import type {
  CompetitionDetail,
  CompetitionListResponse,
  CompetitionSummary,
} from "@repin/types";
import { type CreateCompetitionInput } from "@repin/validation";

import { apiErrorMessage } from "./api";
import { listViewerRole } from "./competitions-detail-state";
import { markWorkoutDataStale } from "./data-freshness";
import { supabase } from "./supabase";

const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

export type CompetitionApiError = Error & {
  code?: string;
  status: number;
};

async function authHeader() {
  if (!supabase) throw new Error("Sign in to manage competitions.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Sign in to manage competitions.");
  return { Authorization: `Bearer ${data.session.access_token}` };
}

async function readJson<T>(response: Response) {
  const body = (await response.json().catch(() => null)) as T & { code?: string; error?: string };
  if (!response.ok) {
    const error = new Error(apiErrorMessage(response.status, body)) as CompetitionApiError;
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

export function deviceTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export async function listCompetitions(input: {
  groupId: string;
  state: "open" | "ended";
  timeZone: string;
}): Promise<CompetitionListResponse> {
  const headers = await authHeader();
  const search = new URLSearchParams({ state: input.state, timeZone: input.timeZone });
  const response = await fetch(
    `${apiUrl}/api/groups/${encodeURIComponent(input.groupId)}/competitions?${search.toString()}`,
    { headers, signal: AbortSignal.timeout(7_500) },
  );
  return readJson<CompetitionListResponse>(response);
}

export async function getCompetition(input: {
  competitionId: string;
  groupId: string;
}): Promise<CompetitionDetail> {
  const headers = await authHeader();
  const response = await fetch(
    `${apiUrl}/api/groups/${encodeURIComponent(input.groupId)}/competitions/${encodeURIComponent(input.competitionId)}`,
    { headers, signal: AbortSignal.timeout(7_500) },
  );
  const body = await readJson<{ competition?: CompetitionDetail } | CompetitionDetail>(response);
  return unwrapCompetition(body);
}

export async function createCompetition(
  groupId: string,
  payload: CreateCompetitionInput,
): Promise<CompetitionDetail> {
  const headers = await authHeader();
  // One attempt. POSTs are not idempotent; do not retry on 5xx or timeout.
  const response = await fetch(
    `${apiUrl}/api/groups/${encodeURIComponent(groupId)}/competitions`,
    {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    },
  );
  const body = await readJson<{ competition?: CompetitionDetail } | CompetitionDetail>(response);
  markWorkoutDataStale();
  return unwrapCompetition(body);
}

export async function editCompetitionPrefill(input: {
  competitionId: string;
  groupId: string;
}): Promise<CompetitionDetail> {
  return getCompetition(input);
}

export function competitionRequestCount(list: CompetitionListResponse) {
  return list.requests.length;
}

export function competitionPendingMineCount(list: CompetitionListResponse) {
  return list.myRequests.filter((row) => row.approvalStatus === "pending").length;
}

export function competitionOpenCount(list: CompetitionListResponse) {
  return list.live.length + list.starting.length;
}

export async function fetchCompetitionFormContext(input: {
  groupId: string;
  timeZone: string;
}) {
  const list = await listCompetitions({
    groupId: input.groupId,
    state: "open",
    timeZone: input.timeZone,
  });
  const probe = list.myRequests[0] ?? list.requests[0] ?? list.live[0] ?? list.starting[0];
  let nextRequestAllowedDay: string | null = null;
  let openCount = competitionOpenCount(list);
  let cap = 3;
  let ownerDisplayName = list.ownerDisplayName ?? probe?.ownerDisplayName ?? null;
  if (probe) {
    try {
      const detail = await getCompetition({
        competitionId: probe.id,
        groupId: input.groupId,
      });
      nextRequestAllowedDay = detail.limits.nextRequestAllowedDay;
      openCount = detail.limits.openCount;
      cap = detail.limits.cap;
      ownerDisplayName = detail.ownerDisplayName ?? ownerDisplayName;
    } catch {
      // List counts still let the form open; submit will surface server errors.
    }
  }
  return {
    cap,
    list,
    nextRequestAllowedDay,
    openCount,
    ownerDisplayName,
    pendingCount: competitionPendingMineCount(list),
    requestCount: competitionRequestCount(list),
    viewerRole: listViewerRole(list) === "owner" ? "owner" as const : "member" as const,
  };
}

export function firstCompetitionTitle(rows: CompetitionSummary[]) {
  return rows[0]?.title ?? "";
}
