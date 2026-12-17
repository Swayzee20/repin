export interface HealthResponse {
  status: "ok";
  timestamp: string;
}

export interface UserDisplayNameInput {
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
  email?: string | null;
}

const namePartPattern = /^[\p{L}\p{M}][\p{L}\p{M}\p{N}'’-]*$/u;

export const PLACEHOLDER_DISPLAY_NAME = "repin member";
export const DELETED_ACCOUNT_LABEL = "Deleted account";
const LEGACY_PLACEHOLDER_DISPLAY_NAMES = ["RepIn member"];

export function isPlaceholderDisplayName(value: string | null | undefined) {
  return value === PLACEHOLDER_DISPLAY_NAME || LEGACY_PLACEHOLDER_DISPLAY_NAMES.includes(value ?? "");
}

export function personFirstName(displayName: string | null | undefined) {
  const cleaned = displayName?.trim().replace(/\s+/g, " ") ?? "";
  return cleaned.split(" ")[0] || "Someone";
}

export function resolveUserDisplayName(input: UserDisplayNameInput) {
  const firstName = cleanNameValue(input.firstName);
  const lastName = cleanNameValue(input.lastName);

  if (firstName) {
    return lastName ? `${firstName} ${firstCharacter(lastName).toLocaleUpperCase()}.` : firstName;
  }

  const displayName = cleanNameValue(input.displayName);
  if (displayName) {
    if (isPlaceholderDisplayName(displayName)) return PLACEHOLDER_DISPLAY_NAME;

    const parts = displayName.split(/\s+/);
    if (parts.length >= 2 && parts.every((part) => namePartPattern.test(part))) {
      return `${parts[0]} ${firstCharacter(parts.at(-1) ?? "").toLocaleUpperCase()}.`;
    }

    return displayName;
  }

  const email = cleanNameValue(input.email);
  const emailPrefix = email?.split("@")[0]?.trim();
  return emailPrefix || PLACEHOLDER_DISPLAY_NAME;
}

export function getUserInitials(input: UserDisplayNameInput) {
  const displayName = resolveUserDisplayName(input);
  const parts = displayName.split(/\s+/).filter(Boolean).slice(0, 2);
  return parts.map((part) => firstCharacter(part).toLocaleUpperCase()).join("") || "R";
}

function cleanNameValue(value: string | null | undefined) {
  const cleaned = value?.trim().replace(/\s+/g, " ");
  return cleaned || undefined;
}

function firstCharacter(value: string) {
  return Array.from(value)[0] ?? "";
}

export type GroupRole = "owner" | "member";

export interface GroupSummary {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  role: GroupRole;
  inviteCode?: string;
  photoPath?: string | null;
  photoUrl?: string | null;
  memberCount?: number;
}

export interface CrewMemberSummary {
  userId: string;
  displayName: string;
  role: GroupRole;
  isYou: boolean;
  workoutsThisWeek: number;
}

export interface CrewNotificationState {
  muteAll: boolean;
  crewWorkout: boolean;
  crewComment: boolean;
  crewReaction: boolean;
  crewPost: boolean;
  summary: string;
}

export interface CrewPage {
  group: GroupSummary & {
    photoPath: string | null;
    photoUrl: string | null;
    memberCount: number;
    ownerNoticeAt: string | null;
  };
  members: CrewMemberSummary[];
  notifications: CrewNotificationState;
}

export interface GroupPreview {
  id: string;
  name: string;
  memberCount: number;
  isMember: boolean;
}

export interface JoinGroupResponse {
  group: GroupPreview;
  membership: { role: GroupRole };
  alreadyMember: boolean;
}

export const workoutTypes = [
  "run",
  "walk",
  "cycling",
  "strength_training",
  "powerlifting",
  "hiit",
  "functional_fitness",
  "other",
] as const;

export type WorkoutType = (typeof workoutTypes)[number];

export const workoutTypeLabels: Record<WorkoutType, string> = {
  run: "Run",
  walk: "Walk",
  cycling: "Cycling",
  strength_training: "Strength Training",
  powerlifting: "Powerlifting",
  hiit: "HIIT",
  functional_fitness: "Functional Fitness",
  other: "Other",
};

export const workoutTypesWithFeedMetrics = [
  "run",
  "walk",
  "cycling",
  "hiit",
  "functional_fitness",
  "other",
] as const;

export const communityReactionTypes = ["fire", "strong", "clap"] as const;

export const contentReportTargetTypes = ["post", "comment"] as const;
export const contentReportReasons = [
  "spam",
  "harassment",
  "hate",
  "sexual",
  "violence_self_harm",
  "false_info",
  "other",
] as const;
export const contentReportReasonLabels: Record<
  (typeof contentReportReasons)[number],
  string
> = {
  spam: "Spam",
  harassment: "Harassment or bullying",
  hate: "Hate",
  sexual: "Nudity or sexual content",
  violence_self_harm: "Violence or self-harm",
  false_info: "False information",
  other: "Something else",
};
export const contentReportReasonDetails: Record<
  (typeof contentReportReasons)[number],
  string
> = {
  spam: "Ads, scams, or the same thing over and over",
  harassment: "Picking on, threatening, or shaming someone",
  hate: "Attacking someone for who they are",
  sexual: "Explicit photos or sexual messages",
  violence_self_harm: "Threats, gore, or someone who might hurt themselves",
  false_info: "Misleading health claims or made-up results",
  other: "Tell us what's going on",
};

export type ContentReportTargetType = (typeof contentReportTargetTypes)[number];
export type ContentReportReason = (typeof contentReportReasons)[number];

export interface ContentReportSummary {
  id: string;
  targetType: ContentReportTargetType;
  targetId: string;
  workoutSessionId: string | null;
  reason: ContentReportReason;
  note: string | null;
  createdAt: string;
  excerpt: string;
  authorDisplayName: string;
  reporterDisplayName: string;
}

export interface BlockedUserSummary {
  userId: string;
  displayName: string;
  blockedAt: string;
}

export const reportConfirmationMessage =
  "Thanks, we got your report. This is hidden for you.";

export type CommunityReactionType = (typeof communityReactionTypes)[number];

export type CommunityReactionCounts = Record<CommunityReactionType, number>;

export interface CommunityReactionSummary {
  counts: CommunityReactionCounts;
  total: number;
  viewerReaction: CommunityReactionType | null;
}

export interface CommunityLatestComment {
  displayName: string;
  text: string;
  createdAt: string;
}

export interface CommunityReactor {
  userId: string;
  displayName: string;
  isYou: boolean;
  createdAt: string;
}

export interface CommunityReactionGroup {
  reactionType: CommunityReactionType;
  reactors: CommunityReactor[];
}

export interface CommunityWhoReacted {
  groups: CommunityReactionGroup[];
}

export interface CommunityCrewWeekPulse {
  activeMembers: number;
  sharedWorkouts: number;
}

export interface CommunityCrewSummary {
  photoUrl: string | null;
  memberCount: number;
  weekPulse: CommunityCrewWeekPulse;
  highlightCount: number;
  activityCount: number;
  /** Approved, live competitions in this crew. Pending requests are excluded. */
  competitionCount?: number;
  /**
   * Pending request count for this crew. Omitted (not 0) when the viewer is
   * not the current owner, or when the queue is empty.
   */
  competitionRequestCount?: number;
}

export interface CommunityProgressDay {
  weekday: string;
  weekdayIndex: number;
  activeMembers: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface CommunityProgressMember {
  userId: string;
  displayName: string;
  role: GroupRole;
  isYou: boolean;
  isOwner: boolean;
  workouts: number;
  days: number;
}

export interface CommunityProgress {
  memberCount: number;
  activeMembers: number;
  sharedWorkouts: number;
  recordedSeconds: number | null;
  recordedMeters: number | null;
  days: CommunityProgressDay[];
  members: CommunityProgressMember[];
}

export interface CommunityHighlightPerson {
  userId: string;
  displayName: string;
}

export interface CommunityHighlightCount extends CommunityHighlightPerson {
  count: number;
}

export interface CommunityHighlightBadge extends CommunityHighlightPerson {
  label: string;
}

export interface CommunityHighlightPost extends CommunityHighlightPerson {
  postId: string;
  sessionId: string | null;
  title: string;
  reactionCount: number;
}

export interface CommunityHighlights {
  firstToRepInToday: CommunityHighlightPerson | null;
  weekly: CommunityHighlightCount[];
  consistent: CommunityHighlightCount[];
  sharedPrs: CommunityHighlightBadge[];
  sharedGoals: CommunityHighlightBadge[];
  mostCheered: CommunityHighlightPost | null;
}

export type CommunityActivityKind = "reaction" | "comment";

export interface CommunityActivityItem {
  id: string;
  kind: CommunityActivityKind;
  createdAt: string;
  actorUserId: string;
  actorDisplayName: string;
  reactionType?: CommunityReactionType;
  commentText?: string;
  postId: string;
  sessionId: string | null;
  postTitle: string;
}

export interface CommunityActivity {
  items: CommunityActivityItem[];
}

export interface CommunityPostComment {
  id: string;
  userId: string;
  displayName: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export const workoutMetricTypes = [
  "duration",
  "distance",
  "calories",
  "rounds",
  "score",
  "pace",
  "other",
] as const;

export type WorkoutMetricType = (typeof workoutMetricTypes)[number];

export const runWorkoutSubtypes = ["distance", "tempo", "interval"] as const;
export type RunWorkoutSubtype = (typeof runWorkoutSubtypes)[number];
export type WorkoutSubtype = RunWorkoutSubtype;

export const workoutSessionSegmentTypes = ["work", "recovery"] as const;
export type WorkoutSessionSegmentType = (typeof workoutSessionSegmentTypes)[number];
export const workoutDistanceUnits = ["m", "km", "mi"] as const;
export type WorkoutDistanceUnit = (typeof workoutDistanceUnits)[number];

export const workoutFormats = ["amrap", "for_time", "emom", "rounds"] as const;
export type WorkoutFormat = (typeof workoutFormats)[number];

export interface AmrapScore {
  rounds: number;
  reps: number;
}

export type ForTimeScore =
  | { finished: true; timeSeconds: number }
  | { finished: false; reps: number };

export interface RoundsScore {
  timeSeconds: number;
}

export type WorkoutFormatDetail =
  | { type: "amrap"; durationSeconds: number | null; score: AmrapScore | null }
  | {
      type: "for_time";
      timeCapSeconds: number | null;
      rounds: number | null;
      score: ForTimeScore | null;
    }
  | { type: "emom"; durationSeconds: number | null; intervalSeconds: number | null; score: null }
  | { type: "rounds"; rounds: number; score: RoundsScore | null };

export interface WorkoutFormatColumns {
  workoutFormat: WorkoutFormat | null;
  formatDurationSeconds: number | null;
  formatIntervalSeconds: number | null;
  formatRounds: number | null;
  timeCapSeconds: number | null;
  scoreFinished: boolean | null;
  scoreTimeSeconds: number | null;
  scoreRounds: number | null;
  scoreReps: number | null;
}

export interface WorkoutEditState {
  workoutType: string;
  workoutFormat: WorkoutFormat | null;
  hasMeterDistance: boolean;
}

export interface IntervalPresentationSegment {
  segmentType: WorkoutSessionSegmentType;
  distance: number | null;
  distanceUnit: WorkoutDistanceUnit | null;
  durationSeconds: number | null;
  recoverySeconds: number | null;
}

export interface GroupedIntervalSegment {
  quantity: number;
  segment: IntervalPresentationSegment;
}

export function groupConsecutiveIntervalSegments(segments: IntervalPresentationSegment[]) {
  return segments.reduce<GroupedIntervalSegment[]>((groups, segment) => {
    const previous = groups.at(-1);
    if (previous && intervalSegmentsMatch(previous.segment, segment)) previous.quantity += 1;
    else groups.push({ quantity: 1, segment });
    return groups;
  }, []);
}

export function formatGroupedIntervalSegment(group: GroupedIntervalSegment) {
  const { segment } = group;
  const parts: string[] = [];
  if (segment.distance != null && segment.distanceUnit) {
    parts.push(`${formatIntervalNumber(segment.distance)} ${segment.distanceUnit}`);
  }
  if (segment.durationSeconds != null) {
    const duration = formatIntervalDuration(segment.durationSeconds);
    parts.push(segment.distance == null ? `${duration} ${segment.segmentType}` : duration);
  }
  if (!parts.length) parts.push(segment.segmentType === "recovery" ? "Recovery" : "Work interval");
  const main = `${group.quantity > 1 ? `${group.quantity} × ` : ""}${parts.join(" · ")}`;
  const recovery = segment.recoverySeconds != null ? `${segment.recoverySeconds}s recovery` : null;
  return { main, recovery, summary: [main, recovery].filter(Boolean).join(" · ") };
}

function intervalSegmentsMatch(left: IntervalPresentationSegment, right: IntervalPresentationSegment) {
  return left.segmentType === right.segmentType
    && left.distance === right.distance
    && left.distanceUnit === right.distanceUnit
    && left.durationSeconds === right.durationSeconds
    && left.recoverySeconds === right.recoverySeconds;
}

function formatIntervalDuration(totalSeconds: number) {
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatIntervalNumber(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 3, useGrouping: false }).format(value);
}

export interface QuickLogMetricInput {
  metricType: WorkoutMetricType;
  label?: string | null;
  numericValue?: number | null;
  textValue?: string | null;
  unit?: string | null;
}

export interface QuickLogSetInput {
  reps?: number | null;
  load?: number | null;
  loadUnit?: "lb" | "kg" | null;
  distance?: number | null;
  distanceUnit?: WorkoutDistanceUnit | null;
  calories?: number | null;
  durationSeconds?: number | null;
  count?: number;
}

export interface QuickLogMovementInput {
  movementId?: string | null;
  movementName: string;
  sets: QuickLogSetInput[];
}

export interface WorkoutSessionSegmentInput {
  position: number;
  segmentType: WorkoutSessionSegmentType;
  distance?: number | null;
  distanceUnit?: WorkoutDistanceUnit | null;
  durationSeconds?: number | null;
  recoverySeconds?: number | null;
  notes?: string | null;
  configuration?: Record<string, unknown> | null;
}

export interface MovementSummary {
  id: string;
  name: string;
  category: string | null;
  equipment: string | null;
}

export interface RecentCustomMovement {
  name: string;
}

export interface MovementLastSessionSet {
  reps: number | null;
  load: number | null;
  loadUnit: string | null;
  durationSeconds: number | null;
  distance: number | null;
  distanceUnit: string | null;
  calories: number | null;
}

export interface MovementLastSession {
  occurredAt: string;
  movementId: string | null;
  movementName: string;
  sets: MovementLastSessionSet[];
}

export const personalRecordKinds = [
  "heaviest_single",
  "distance_time",
  "amrap",
  "for_time",
] as const;
export type PersonalRecordKind = (typeof personalRecordKinds)[number];

export const personalRecordSources = ["logged", "backfill"] as const;
export type PersonalRecordSource = (typeof personalRecordSources)[number];

export const distancePrLanes = ["1mi", "5k", "10k", "half", "marathon"] as const;
export type DistancePrLane = (typeof distancePrLanes)[number];

export interface PrBadge {
  id: string;
  kind: PersonalRecordKind;
  key: string;
  label: string;
  value: string;
}

export const goalKinds = ["volume", "time", "lift"] as const;
export type GoalKind = (typeof goalKinds)[number];

export const goalMetrics = [
  "workout_count",
  "distance",
  "minutes",
  "load",
  "time",
] as const;
export type GoalMetric = (typeof goalMetrics)[number];

export const goalSchedules = ["one_time", "weekly", "monthly"] as const;
export type GoalSchedule = (typeof goalSchedules)[number];

export const goalStates = [
  "active",
  "reached",
  "expired",
  "archived",
  "needs_review",
] as const;
export type GoalState = (typeof goalStates)[number];

export const goalPeriodStates = ["pending", "reached", "invalidated"] as const;
export type GoalPeriodState = (typeof goalPeriodStates)[number];

export const goalCompletionMethods = ["auto", "manual"] as const;
export type GoalCompletionMethod = (typeof goalCompletionMethods)[number];

export const goalDistanceUnits = ["mi", "km", "m"] as const;
export type GoalDistanceUnit = (typeof goalDistanceUnits)[number];

export const goalLoadUnits = ["lb", "kg"] as const;
export type GoalLoadUnit = (typeof goalLoadUnits)[number];

export const MAX_ACTIVE_GOALS = 5;

export interface GoalBadge {
  id: string;
  periodId: string;
  label: string;
  value: string;
}

export interface GoalReached {
  goalId: string;
  periodId: string;
  title: string;
  resultLine: string;
  targetLine: string;
  kind: GoalKind;
}

export interface GoalDetectionResult {
  reached: GoalReached[];
  communityPostId: string | null;
  crewName: string | null;
}

export interface GoalProgress {
  current: number;
  target: number;
  ratio: number;
  label: string;
  periodLabel: string | null;
  lastQualifyingLabel: string | null;
}

export interface GoalSummary {
  id: string;
  title: string;
  kind: GoalKind;
  metric: GoalMetric;
  sportFilter: WorkoutType | null;
  schedule: GoalSchedule;
  state: GoalState;
  displayUnit: string | null;
  targetValue: number;
  timeZone: string;
  activationAt: string;
  deadlineAt: string | null;
  activeSlot: number | null;
  createdAt: string;
  progress: GoalProgress;
  completionMethod: GoalCompletionMethod | null;
  shareable: boolean;
  shareCrewName: string | null;
  sourceSessionId: string | null;
  sourceGroupId: string | null;
  currentPeriodId: string | null;
}

export interface GoalDetail extends GoalSummary {
  prKind: PersonalRecordKind | null;
  prKey: string | null;
  movementId: string | null;
  movementName: string | null;
  lane: DistancePrLane | null;
  helper: string;
  canMarkDone: boolean;
  canReopen: boolean;
  reopenBlocked: boolean;
  archivedAt: string | null;
}

export interface GoalsListResponse {
  active: GoalSummary[];
  history: GoalSummary[];
  activeCount: number;
  cap: number;
}

export const durationMinutesError =
  "Enter a whole number from 1 to 1,440, or leave this blank.";

export interface PrPrompt {
  kind: PersonalRecordKind;
  key: string;
  title: string;
  resultLine: string;
  intro: "one_rep" | "for_time";
}

export interface DetectedPr {
  kind: PersonalRecordKind;
  key: string;
  label: string;
  value: string;
  delta: string | null;
  autoDetected: boolean;
}

export interface PrDetectionResult {
  prompts: PrPrompt[];
  detected: DetectedPr[];
  communityPostId: string | null;
  crewName: string | null;
}

export type CommunityFeedKind = "workout" | "general";

export interface GeneralPostPhoto {
  id: string;
  path: string;
  url?: string | null;
  sortOrder: number;
  contentType: string;
}

export interface GeneralPostLink {
  url: string;
  preview?: {
    title?: string | null;
    description?: string | null;
    imageUrl?: string | null;
  } | null;
}

export interface GeneralPostFeedItem {
  kind: "general";
  id: string;
  publicationId: string;
  userId: string;
  groupId: string;
  body: string | null;
  photos: GeneralPostPhoto[];
  links: GeneralPostLink[];
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
  displayName: string;
  reactionCounts?: CommunityReactionCounts;
  viewerReaction?: CommunityReactionType | null;
  commentCount?: number;
  latestComment?: CommunityLatestComment | null;
  destinationCrewNames?: string[];
  revision?: number;
}

export interface WorkoutFeedItem {
  kind?: "workout";
  id: string;
  communityPostId?: string;
  userId: string;
  groupId: string;
  workoutType: string;
  workoutFormat?: WorkoutFormat | null;
  title: string;
  name: string | null;
  durationMinutes: number | null;
  resultSummary?: string | null;
  effort: number | null;
  caption: string | null;
  photoPath: string | null;
  photoUrl?: string | null;
  notes: string | null;
  occurredAt?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;
  updatedAt: string;
  displayName: string;
  reactionCounts?: CommunityReactionCounts;
  viewerReaction?: CommunityReactionType | null;
  commentCount?: number;
  latestComment?: CommunityLatestComment | null;
  prBadges?: PrBadge[];
  goalBadges?: GoalBadge[];
  /**
   * Highlights line for an automatic check-in only. Computed on read from the
   * same union as progress; taps never post and never appear here.
   */
  checkinCredit?: { title: string; day: number };
}

export interface WorkoutDetailMetric {
  id: string;
  position: number;
  metricType: WorkoutMetricType;
  label: string | null;
  numericValue: number | null;
  textValue: string | null;
  unit: string | null;
}

export interface WorkoutDetailSet {
  id: string;
  position: number;
  reps: number | null;
  load: number | null;
  loadUnit: string | null;
  durationSeconds: number | null;
  distance: number | null;
  distanceUnit: string | null;
  calories: number | null;
  completed: boolean;
  notes: string | null;
}

export interface WorkoutDetailMovement {
  id: string;
  movementId: string | null;
  movementName: string;
  position: number;
  notes: string | null;
  sets: WorkoutDetailSet[];
}

export interface WorkoutDetailSegment {
  id: string;
  position: number;
  segmentType: WorkoutSessionSegmentType;
  distance: number | null;
  distanceUnit: WorkoutDistanceUnit | null;
  durationSeconds: number | null;
  recoverySeconds: number | null;
  notes: string | null;
  configuration: Record<string, unknown> | null;
}

export interface CommunityWorkoutDetail extends WorkoutFeedItem {
  communityPostId: string;
  viewerRole?: GroupRole;
  workoutSubtype: WorkoutSubtype | null;
  format?: WorkoutFormatDetail | null;
  logVersion?: 1 | 2;
  metrics: WorkoutDetailMetric[];
  movements: WorkoutDetailMovement[];
  segments: WorkoutDetailSegment[];
  reactions: CommunityReactionSummary;
}

export interface HomeGoalSnapshot {
  id: string;
  title: string;
  kind: GoalKind;
  metric: GoalMetric;
  schedule: GoalSchedule;
  displayUnit: string | null;
  targetValue: number;
  timeZone: string;
  deadlineAt: string | null;
  progress: GoalProgress;
  currentDisplay: number;
  targetDisplay: number;
}

export interface HomeStreak {
  weeks: number;
}

export interface HomeCrewHighlightPerson {
  userId: string;
  displayName: string;
}

export interface HomeCrewHighlightCount extends HomeCrewHighlightPerson {
  count: number;
}

export interface HomeCrewHighlights {
  firstToRepInToday: HomeCrewHighlightPerson | null;
  weekly: HomeCrewHighlightCount[];
}

export const competitionKinds = ["timed", "race", "test", "checkin"] as const;
export type CompetitionKind = (typeof competitionKinds)[number];

export const competitionMetrics = [
  "workout_count",
  "distance",
  "minutes",
  "active_days",
  "max_reps",
  "heaviest_single",
  "fastest_time",
  "checkin_days",
] as const;
export type CompetitionMetric = (typeof competitionMetrics)[number];

export const checkInWhichValues = ["today", "yesterday"] as const;
export type CheckInWhich = (typeof checkInWhichValues)[number];

/** Client check-in / undo body. The server resolves the local date; never send one. */
export interface CheckInRequest {
  which: CheckInWhich;
}

export const competitionStates = [
  "scheduled",
  "active",
  "settling",
  "ended",
  "cancelled",
] as const;
export type CompetitionState = (typeof competitionStates)[number];

export const competitionApprovalStatuses = [
  "pending",
  "approved",
  "declined",
  "expired",
  "withdrawn",
] as const;
export type CompetitionApprovalStatus = (typeof competitionApprovalStatuses)[number];

export const competitionDisplayUnits = ["mi", "km", "m", "lb", "kg"] as const;
export type CompetitionDisplayUnit = (typeof competitionDisplayUnits)[number];

export const competitionListStates = ["open", "ended"] as const;
export type CompetitionListState = (typeof competitionListStates)[number];

export const competitionDistanceSports = [
  "run",
  "walk",
  "cycling",
  "run_walk",
] as const;
export type CompetitionDistanceSport = (typeof competitionDistanceSports)[number];

export const competitionSportFilters = [
  ...competitionDistanceSports,
  "strength_training",
  "powerlifting",
  "hiit",
  "functional_fitness",
  "other",
] as const;
export type CompetitionSportFilter = (typeof competitionSportFilters)[number];

export const competitionWindows = ["this_week", "this_month", "custom"] as const;
export type CompetitionWindow = (typeof competitionWindows)[number];

export type CompetitionViewerRole = "owner" | "creator" | "member";

export interface CompetitionViewerStatus {
  role: CompetitionViewerRole;
  joined: boolean;
  removed: boolean;
  rank?: number;
  canJoin: boolean;
  canLeave: boolean;
  canCancel: boolean;
  canRemove: boolean;
  canApprove: boolean;
  canDecline: boolean;
  canWithdraw: boolean;
  canEdit: boolean;
  canResend?: boolean;
  /** Check-in: joined, live/grace, allow_manual, today still open. */
  canCheckIn?: boolean;
  /** Check-in: yesterday local is in the window and still open. */
  canCheckInYesterday?: boolean;
  /** Check-in: a manual row exists for today or yesterday. */
  canUndoCheckIn?: boolean;
}

export interface CompetitionSummary {
  id: string;
  title: string;
  kind: CompetitionKind;
  metric: CompetitionMetric;
  /** Null means any workout (check-in D3). Required for distance. */
  sportFilter: CompetitionSportFilter | null;
  displayUnit: CompetitionDisplayUnit | null;
  minMinutesPerDay: number | null;
  /** Required for `kind='checkin'`; null otherwise. N of the window (1..31). */
  goalDays?: number | null;
  /** Check-in auto-credit from matching logged workouts. Create flow writes true. */
  autoCredit?: boolean;
  /** Check-in manual tap. False is "logged {activity} only". */
  allowManual?: boolean;
  /** Check-in list/home progress. Omitted on leaderboard rows. */
  progress?: HomeCompetitionCheckInProgress;
  /** Check-in ended list: how many non-removed entries hit the goal. */
  goalHitCount?: number;
  startsAt: string;
  endsAt: string | null;
  /** Present on cancelled rows. ISO timestamptz from `competitions.cancelled_at`. */
  cancelledAt?: string | null;
  timeZone: string;
  state: CompetitionState;
  approvalStatus: CompetitionApprovalStatus;
  membersIn: number;
  membersTotal: number;
  createdByUserId?: string | null;
  createdByDisplayName?: string | null;
  viewer: CompetitionViewerStatus;
  /** Current crew owner's display name. */
  ownerDisplayName?: string | null;
}

export interface CompetitionListResponse {
  requests: CompetitionSummary[];
  myRequests: CompetitionSummary[];
  live: CompetitionSummary[];
  starting: CompetitionSummary[];
  ended: CompetitionSummary[];
  cancelled: CompetitionSummary[];
  /** Current crew owner's display name. */
  ownerDisplayName?: string | null;
  /**
   * Viewer's crew role for this list. Present even when every section is empty
   * so New competition does not have to infer owner vs member from a row.
   */
  viewerRole?: "owner" | "member";
}

export interface CompetitionStandingRow {
  userId: string;
  displayName: string;
  avatar?: string | null;
  rank: number | null;
  tied: boolean;
  value: number | null;
  isViewer: boolean;
  /** Check-in: N of the window. */
  goalDays?: number | null;
  /** Check-in: consecutive done days ending today if done, else yesterday. 0 when < 2 or ended. */
  streak?: number;
  /** Check-in: local dates (YYYY-MM-DD in the challenge time zone) that are done. */
  days?: string[];
  /** Check-in: viewer's today is done on this row. */
  checkedInToday?: boolean;
}

export interface CompetitionCheckInWorkout {
  id: string;
  distance: number | null;
  startedAt: string;
}

export interface CompetitionCheckInTodayState {
  done: boolean;
  source: "workout" | "manual" | null;
  workout: CompetitionCheckInWorkout | null;
}

export interface HomeCompetitionCheckInProgress {
  done: number;
  goal: number;
  dayNumber: number;
  length: number;
  checkedInToday: boolean;
}

export interface CompetitionWinner {
  userId: string;
  displayName: string;
  value: number;
}

export interface CompetitionRemovedFooterRow {
  userId: string;
  displayName: string;
}

export interface CompetitionLimits {
  nextRequestAllowedDay: string | null;
  openCount: number;
  cap: number;
}

export interface CompetitionDetail extends CompetitionSummary {
  headerStatus: string;
  standings: CompetitionStandingRow[] | null;
  winners: CompetitionWinner[];
  removedFooter: CompetitionRemovedFooterRow[] | null;
  limits: CompetitionLimits;
  /** Check-in viewer extras. Omitted on leaderboard kinds. */
  todayState?: CompetitionCheckInTodayState;
  yesterdayOpen?: boolean;
  goalHit?: boolean;
}

export interface HomeCompetitionRow {
  title: string;
  id: string;
  rank: number | null;
  endsAt: string | null;
  startsAt: string;
  state: CompetitionState;
  kind?: CompetitionKind;
  /** Check-in Coming up progress. Omitted on leaderboard rows. */
  progress?: HomeCompetitionCheckInProgress;
}

export interface HomeData {
  user: {
    id: string;
    displayName: string;
    createdAt: string;
  };
  snapshot: {
    hasWorkoutToday: boolean;
    mostRecentWorkoutToday: WorkoutFeedItem | null;
    workoutOccurredAtThisWeek: string[];
    workoutsThisWeek: number;
    message: string;
  };
  groups: GroupSummary[];
  selectedGroupId: string | null;
  communityWorkouts: WorkoutFeedItem[];
  goals?: HomeGoalSnapshot[];
  streak?: HomeStreak;
  crewHighlights?: HomeCrewHighlights;
  /** Viewer's open joined competitions in the selected crew (max 2). */
  competitions?: HomeCompetitionRow[];
  /**
   * Pending request count for the selected crew. Omitted (not 0) when the
   * viewer is not the current owner, or when the queue is empty.
   */
  competitionRequestCount?: number;
}

export type CommunityFeedItem = WorkoutFeedItem | GeneralPostFeedItem;

export interface CommunityData {
  groups: GroupSummary[];
  selectedGroupId: string | null;
  communityWorkouts: WorkoutFeedItem[];
  communityFeed?: CommunityFeedItem[];
  pinnedPost?: GeneralPostFeedItem | null;
  nextCursor?: string | null;
  crew?: CommunityCrewSummary | null;
  stale?: boolean;
  /** Approved competitions in the selected crew. Pending requests are excluded. */
  competitionCount?: number;
  /**
   * Pending request count for the selected crew. Omitted (not 0) when the
   * viewer is not the current owner, or when the queue is empty.
   */
  competitionRequestCount?: number;
}

export interface GeneralPostDetail extends GeneralPostFeedItem {
  viewerRole?: GroupRole;
  reactions: CommunityReactionSummary;
  comments: CommunityPostComment[];
}

export interface ProfileData {
  user: HomeData["user"];
  snapshot: HomeData["snapshot"];
  groups: GroupSummary[];
  selectedGroupId: string | null;
}

export const dashboardDistanceUnits = ["mi", "km"] as const;
export type DashboardDistanceUnit = (typeof dashboardDistanceUnits)[number];

export const personalRecordKindGroupLabels: Record<PersonalRecordKind, string> = {
  heaviest_single: "Heaviest singles",
  distance_time: "Distance times",
  amrap: "AMRAP",
  for_time: "For Time",
};

export interface PersonalWorkoutListItem {
  id: string;
  workoutType: string;
  title: string;
  name: string | null;
  occurredAt: string;
  durationMinutes: number | null;
  effort: number | null;
  resultSummary: string | null;
  hasDetailedResults: boolean;
}

export interface PersonalWorkoutPage {
  workouts: PersonalWorkoutListItem[];
  nextCursor: string | null;
}

export interface PersonalWorkoutDetail {
  id: string;
  workoutType: string;
  workoutSubtype: WorkoutSubtype | null;
  title: string;
  name: string | null;
  occurredAt: string;
  durationMinutes: number | null;
  effort: number | null;
  format: WorkoutFormatDetail | null;
  metrics: WorkoutDetailMetric[];
  movements: WorkoutDetailMovement[];
  segments: WorkoutDetailSegment[];
  resultSummary: string | null;
  hasDetailedResults: boolean;
  recordedSeconds: number | null;
  prBadges: PrBadge[];
  goalBadges: GoalBadge[];
  currentBestSetIds: string[];
  startingBestSetIds: string[];
  baselineOnly: boolean;
}

export interface WorkoutPeriodStats {
  period: "week" | "month";
  start: string;
  end: string;
  rangeLabel: string;
  workoutCount: number;
  recordedSeconds: number | null;
  recordedMeters: number | null;
  missingDurationCount: number;
  distanceWorkoutCount: number;
  distanceWithValueCount: number;
  loggedDistanceUnits: string[];
}

export interface WorkoutStatsResponse {
  timeZone: string;
  timeZoneLabel: string;
  week: WorkoutPeriodStats;
  month: WorkoutPeriodStats;
}

export interface CurrentBest {
  id: string;
  kind: PersonalRecordKind;
  key: string;
  label: string;
  value: string;
  baselineOnly: boolean;
  celebrated: boolean;
  sourceSessionId: string | null;
  sourceSetId: string | null;
  sourceOccurredAt: string | null;
  sourceAvailable: boolean;
}

export interface CurrentBestsResponse {
  bests: CurrentBest[];
}
