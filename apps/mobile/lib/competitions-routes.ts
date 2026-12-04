export const competitionsListPath = "/community/competitions";
export const competitionsNewPath = "/competitions/new";

export type CompetitionsListSection = "requests";

export function competitionsDetailPath(competitionId: string) {
  return `${competitionsListPath}/${competitionId}`;
}

export function competitionsListHref(input: {
  groupId: string;
  section?: string | null;
}) {
  return {
    pathname: competitionsListPath,
    params: {
      groupId: input.groupId,
      ...(input.section === "requests" ? { section: "requests" } : {}),
    },
  } as const;
}

export function competitionsDetailHref(input: {
  competitionId: string;
  groupId: string;
}) {
  return {
    pathname: competitionsDetailPath(input.competitionId),
    params: { groupId: input.groupId },
  } as const;
}

export function competitionsNewHref(input: {
  editId?: string | null;
  groupId: string;
  ownerName?: string | null;
  role?: "owner" | "member" | null;
}) {
  return {
    pathname: competitionsNewPath,
    params: {
      groupId: input.groupId,
      ...(input.editId ? { editId: input.editId } : {}),
      ...(input.ownerName ? { ownerName: input.ownerName } : {}),
      ...(input.role ? { role: input.role } : {}),
    },
  } as const;
}

export function competitionsCommunityParams(input: {
  competitionId?: string | null;
  groupId: string;
  section?: string | null;
}) {
  return {
    competitionId: input.competitionId ?? "",
    groupId: input.groupId,
    pane: "competitions" as const,
    post: "",
    section: input.section === "requests" ? "requests" : "",
  };
}
