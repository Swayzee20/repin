import type {
  CompetitionDetail,
  CompetitionListResponse,
  CompetitionStandingRow,
  CompetitionSummary,
  CompetitionViewerStatus,
} from "@repin/types";

const chicago = "America/Chicago";

export const competitionsFixtureNow = new Date("2026-11-22T15:41:00.000Z");

function viewer(overrides: Partial<CompetitionViewerStatus> = {}): CompetitionViewerStatus {
  return {
    role: "member",
    joined: true,
    removed: false,
    canJoin: false,
    canLeave: true,
    canCancel: false,
    canRemove: false,
    canApprove: false,
    canDecline: false,
    canWithdraw: false,
    canEdit: false,
    ...overrides,
  };
}

export function competitionSummaryFixture(
  overrides: Partial<CompetitionSummary> = {},
): CompetitionSummary {
  return {
    id: "comp-miles-nov",
    title: "Most miles · Nov",
    kind: "timed",
    metric: "distance",
    sportFilter: "run",
    displayUnit: "mi",
    minMinutesPerDay: null,
    startsAt: "2026-11-01T05:00:00.000Z",
    endsAt: "2026-11-30T05:59:59.000Z",
    timeZone: chicago,
    state: "active",
    approvalStatus: "approved",
    membersIn: 5,
    membersTotal: 6,
    viewer: viewer({ rank: 3 }),
    createdByDisplayName: "Josue Flores",
    ownerDisplayName: "Josue Flores",
    ...overrides,
  };
}

export function competitionStandingFixture(
  overrides: Partial<CompetitionStandingRow> = {},
): CompetitionStandingRow {
  return {
    userId: "user-maya",
    displayName: "Maya L.",
    avatar: null,
    rank: 1,
    tied: false,
    value: 77_600,
    isViewer: false,
    ...overrides,
  };
}

export function checkInDetailFixture(
  overrides: Partial<CompetitionDetail> = {},
): CompetitionDetail {
  return competitionDetailFixture({
    id: "comp-checkin-nov",
    title: "30-day run",
    kind: "checkin",
    metric: "checkin_days",
    sportFilter: "run",
    displayUnit: null,
    goalDays: 20,
    autoCredit: true,
    allowManual: true,
    startsAt: "2026-11-16T06:00:00.000Z",
    endsAt: "2026-12-16T05:59:59.000Z",
    headerStatus: "Day 7 of 30 · 5 of 6 members in",
    todayState: { done: false, source: null, workout: null },
    yesterdayOpen: true,
    goalHit: false,
    standings: [
      competitionStandingFixture({
        userId: "user-josue",
        displayName: "Josue",
        rank: null,
        value: 6,
        isViewer: true,
        goalDays: 20,
        streak: 3,
        days: ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21"],
        checkedInToday: false,
      }),
      competitionStandingFixture({
        userId: "user-alex",
        displayName: "Alex P.",
        rank: null,
        value: 4,
        isViewer: false,
        goalDays: 20,
        streak: 0,
        days: ["2026-11-16", "2026-11-18", "2026-11-19", "2026-11-20"],
        checkedInToday: false,
      }),
      competitionStandingFixture({
        userId: "user-maya",
        displayName: "Maya L.",
        rank: null,
        value: 20,
        isViewer: false,
        goalDays: 20,
        streak: 5,
        days: ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21"],
        checkedInToday: true,
      }),
    ],
    viewer: viewer({
      role: "member",
      joined: true,
      canLeave: true,
      canCheckIn: true,
      canCheckInYesterday: true,
      canUndoCheckIn: false,
    }),
    ...overrides,
  });
}

export function competitionDetailFixture(
  overrides: Partial<CompetitionDetail> = {},
): CompetitionDetail {
  const summary = competitionSummaryFixture(overrides);
  return {
    ...summary,
    headerStatus: "Ends in 8 days · 5 of 6 members in",
    standings: [
      competitionStandingFixture({ userId: "user-maya", displayName: "Maya L.", rank: 1, value: 77_600 }),
      competitionStandingFixture({ userId: "user-sam", displayName: "Sam R.", rank: 2, value: 64_400 }),
      competitionStandingFixture({
        userId: "user-josue",
        displayName: "Josue",
        rank: 3,
        value: 58_100,
        isViewer: true,
      }),
      competitionStandingFixture({ userId: "user-alex", displayName: "Alex P.", rank: 4, value: 41_800 }),
      competitionStandingFixture({ userId: "user-riley", displayName: "Riley K.", rank: 5, value: 20_900 }),
    ],
    winners: [],
    removedFooter: null,
    limits: {
      nextRequestAllowedDay: null,
      openCount: 2,
      cap: 3,
    },
    ...overrides,
  };
}

export function competitionsListFixture(): CompetitionListResponse {
  const owner = viewer({ role: "owner", joined: true, rank: 3, canCancel: true, canRemove: true });
  const member = viewer({ role: "member", joined: false, canJoin: true, canLeave: false });
  return {
    ownerDisplayName: "Josue Flores",
    viewerRole: "owner",
    requests: [
      competitionSummaryFixture({
        id: "comp-request-dec",
        title: "Most miles · Dec 1–14",
        startsAt: "2026-12-01T06:00:00.000Z",
        endsAt: "2026-12-15T05:59:59.000Z",
        state: "scheduled",
        approvalStatus: "pending",
        membersIn: 0,
        membersTotal: 6,
        viewer: viewer({
          role: "owner",
          joined: false,
          canApprove: true,
          canDecline: true,
          canJoin: false,
          canLeave: false,
        }),
        createdByDisplayName: "Maya L.",
      }),
    ],
    myRequests: [],
    live: [
      competitionSummaryFixture({ viewer: owner }),
      competitionSummaryFixture({
        id: "comp-workouts-week",
        title: "Most workouts · this week",
        metric: "workout_count",
        sportFilter: null,
        displayUnit: null,
        startsAt: "2026-11-22T06:00:00.000Z",
        endsAt: "2026-11-29T05:59:59.000Z",
        membersIn: 3,
        viewer: member,
      }),
    ],
    starting: [
      competitionSummaryFixture({
        id: "comp-days-dec",
        title: "Most active days · Dec",
        metric: "active_days",
        sportFilter: null,
        displayUnit: null,
        startsAt: "2026-12-01T06:00:00.000Z",
        endsAt: "2026-12-31T05:59:59.000Z",
        state: "scheduled",
        membersIn: 4,
        viewer: viewer({ role: "owner", joined: true, canLeave: true, canCancel: true, canJoin: false }),
      }),
    ],
    ended: [
      competitionSummaryFixture({
        id: "comp-minutes-ended",
        title: "Most minutes · Nov 20–30",
        metric: "minutes",
        sportFilter: null,
        displayUnit: null,
        startsAt: "2026-11-01T05:00:00.000Z",
        endsAt: "2026-11-20T05:59:59.000Z",
        state: "ended",
        membersIn: 4,
        viewer: viewer({ role: "owner", joined: true, canLeave: false, canJoin: false, canCancel: false }),
      }),
    ],
    cancelled: [],
  };
}

export function competitionsMemberListFixture(): CompetitionListResponse {
  return {
    viewerRole: "member",
    requests: [],
    myRequests: [
      competitionSummaryFixture({
        id: "comp-mine-waiting",
        title: "Most miles · Dec 1–14",
        startsAt: "2026-12-01T06:00:00.000Z",
        endsAt: "2026-12-15T05:59:59.000Z",
        state: "scheduled",
        approvalStatus: "pending",
        membersIn: 0,
        viewer: viewer({
          role: "creator",
          joined: false,
          canEdit: true,
          canWithdraw: true,
          canJoin: false,
          canLeave: false,
        }),
      }),
    ],
    live: [
      competitionSummaryFixture({
        viewer: viewer({ role: "member", joined: false, canJoin: false, canLeave: false, removed: true }),
      }),
    ],
    starting: [],
    ended: [],
    cancelled: [
      competitionSummaryFixture({
        id: "comp-cancelled",
        title: "Most workouts · Nov",
        state: "cancelled",
        approvalStatus: "approved",
        cancelledAt: "2026-11-22T23:18:00.000Z",
        viewer: viewer({ role: "member", joined: true, canLeave: false, canJoin: false }),
      }),
    ],
  };
}

export function competitionsEmptyListFixture(): CompetitionListResponse {
  return {
    requests: [],
    myRequests: [],
    live: [],
    starting: [],
    ended: [],
    cancelled: [],
  };
}

export function pendingOwnerDetailFixture(): CompetitionDetail {
  return competitionDetailFixture({
    id: "comp-request-dec",
    title: "Most miles · Dec 1–14",
    startsAt: "2026-12-01T06:00:00.000Z",
    endsAt: "2026-12-15T05:59:59.000Z",
    state: "scheduled",
    approvalStatus: "pending",
    membersIn: 0,
    standings: [],
    createdByDisplayName: "Maya L.",
    viewer: viewer({
      role: "owner",
      joined: false,
      canApprove: true,
      canDecline: true,
      canJoin: false,
      canLeave: false,
    }),
  });
}

export function coWinnerDetailFixture(): CompetitionDetail {
  return competitionDetailFixture({
    id: "comp-co-winners",
    state: "ended",
    viewer: viewer({ joined: true, canLeave: false, canJoin: false, rank: 4 }),
    standings: [
      competitionStandingFixture({ userId: "user-maya", displayName: "Maya L.", rank: 1, tied: true, value: 77_600 }),
      competitionStandingFixture({ userId: "user-sam", displayName: "Sam R.", rank: 1, tied: true, value: 77_600 }),
      competitionStandingFixture({ userId: "user-alex", displayName: "Alex P.", rank: 1, tied: true, value: 77_600 }),
      competitionStandingFixture({
        userId: "user-josue",
        displayName: "Josue",
        rank: 4,
        tied: false,
        value: 41_800,
        isViewer: true,
      }),
    ],
    winners: [
      { userId: "user-maya", displayName: "Maya L.", value: 77_600 },
      { userId: "user-sam", displayName: "Sam R.", value: 77_600 },
      { userId: "user-alex", displayName: "Alex P.", value: 77_600 },
    ],
  });
}

export function allZeroDetailFixture(): CompetitionDetail {
  return competitionDetailFixture({
    id: "comp-all-zero",
    state: "ended",
    viewer: viewer({ joined: true, canLeave: false, canJoin: false }),
    standings: [
      competitionStandingFixture({ rank: null, value: 0, isViewer: true, displayName: "Josue", userId: "user-josue" }),
      competitionStandingFixture({ rank: null, value: 0, displayName: "Maya L." }),
    ],
    winners: [],
  });
}
