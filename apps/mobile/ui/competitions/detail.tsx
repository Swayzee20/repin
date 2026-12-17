import type { CheckInWhich, CompetitionDetail, CompetitionStandingRow } from "@repin/types";
import {
  challengesCopy,
  competitionsCopy,
  competitionsDetailCopy,
  interpolateCompetitionCopy,
  joinHelperCopy,
} from "@repin/validation";
import { StyleSheet, Text, View } from "react-native";

import {
  checkInJoinHelperFor,
  isCheckInChallenge,
  showCheckInCrewProgress,
  showCheckInTodayCard,
} from "../../lib/checkin-state";
import {
  competitionDetailKind,
  competitionRuleText,
  formatZoneMidnightHelper,
  headerStatusLine,
  showAllZeroNotice,
  showCompetitionStandings,
  showWinnerCard,
  standingValueLabel,
  viewerTimeZoneDiffers,
} from "../../lib/competitions-detail-state";
import { Button, Card, StateCard } from "../components";
import { StaleBanner } from "../home";
import { checkInType, colors, fonts, spacing, type } from "../theme";
import { CheckInCrewProgress } from "./checkin-crew-progress";
import { CheckInSummaryCard } from "./checkin-summary";
import { CheckInTodayCard } from "./checkin-today-card";
import { CheckInYourDays } from "./checkin-your-days";
import { CompetitionsConfirm, type CompetitionsConfirmState } from "./confirms";
import { CompetitionsHelper, CompetitionsNotice } from "./notice";
import { ReviewCard } from "./review";
import { StandingsCard } from "./standings";
import { WinnerCard } from "./winner-card";

export function CompetitionDetailView({
  confirm,
  crewName,
  detail,
  error,
  notFound,
  now,
  onApprove,
  onCancelCompetition,
  onConfirm,
  onDecline,
  onDismissConfirm,
  onEdit,
  onJoin,
  onLeave,
  onLogCheckIn,
  onManualCheckIn,
  onRemove,
  onRetry,
  onUndoCheckIn,
  onViewCheckInWorkout,
  onWithdraw,
  ownerFirstName,
  pending = false,
  staleAt,
  viewerTimeZone,
}: {
  confirm: CompetitionsConfirmState;
  crewName: string;
  detail: CompetitionDetail | null;
  error: string | null;
  notFound: boolean;
  now: Date;
  onApprove: () => void;
  onCancelCompetition: () => void;
  onConfirm: () => void;
  onDecline: () => void;
  onDismissConfirm: () => void;
  onEdit: () => void;
  onJoin: () => void;
  onLeave: () => void;
  onLogCheckIn?: () => void;
  onManualCheckIn?: (which: CheckInWhich) => void;
  onRemove: (row: CompetitionStandingRow) => void;
  onRetry: () => void;
  onUndoCheckIn?: (which: CheckInWhich) => void;
  onViewCheckInWorkout?: (workoutId: string) => void;
  onWithdraw: () => void;
  ownerFirstName: string;
  pending?: boolean;
  staleAt: string | null;
  viewerTimeZone: string;
}) {
  if (notFound) {
    return (
      <StateCard
        actionLabel={competitionsCopy["ST-07"]}
        message={competitionsCopy["ST-06"]}
        onAction={onRetry}
        title={competitionsCopy["ST-05"]}
      />
    );
  }
  if (error && !detail) {
    return (
      <StateCard
        actionLabel={competitionsCopy["ST-07"]}
        message={error}
        onAction={onRetry}
        title={competitionsCopy["ST-05"]}
      />
    );
  }
  if (!detail) {
    return <View style={styles.skel} />;
  }

  const kind = competitionDetailKind(detail, now);
  const pendingReview = kind === "pending_owner"
    || kind === "pending_creator"
    || kind === "declined"
    || kind === "expired";
  const rule = competitionRuleText(detail);
  const zone = formatZoneMidnightHelper(detail.timeZone, now);
  const showZone = viewerTimeZoneDiffers(detail.timeZone, viewerTimeZone);
  const winnerValue = detail.winners[0]
    ? standingValueLabel({
      userId: detail.winners[0].userId,
      displayName: detail.winners[0].displayName,
      rank: 1,
      tied: detail.winners.length > 1,
      value: detail.winners[0].value,
      isViewer: false,
    }, detail)
    : "";

  return (
    <View style={styles.stack}>
      {staleAt ? <StaleBanner onRetry={onRetry} time={staleAt} /> : null}
      {pendingReview ? (
        <ReviewCard
          detail={detail}
          onApprove={onApprove}
          onDecline={onDecline}
          onEdit={onEdit}
          onWithdraw={onWithdraw}
          ownerFirstName={ownerFirstName}
          pending={pending}
        />
      ) : (
        <>
          {kind === "cancelled" ? (
            <CompetitionsNotice
              body={isCheckInChallenge(detail) ? challengesCopy["CI-80"] : competitionsDetailCopy["ADD-13"]}
            />
          ) : null}
          {kind === "removed" ? <CompetitionsNotice body={competitionsDetailCopy["ADD-18"]} /> : null}
          {kind === "joining_closed" ? <CompetitionsNotice body={competitionsDetailCopy["DET-18"]} /> : null}
          {isCheckInChallenge(detail) && kind === "frozen" ? <CheckInSummaryCard detail={detail} /> : null}
          {showWinnerCard(kind, detail.winners) && !isCheckInChallenge(detail) ? (
            <WinnerCard valueLabel={winnerValue} winners={detail.winners} />
          ) : null}
          {showAllZeroNotice(kind, detail.winners, detail.standings) && !isCheckInChallenge(detail) ? (
            <CompetitionsNotice body={competitionsDetailCopy["WIN-04"]} />
          ) : null}
          <Card
            accessibilityLabel={
              kind === "cancelled" && isCheckInChallenge(detail)
                ? interpolateCompetitionCopy(challengesCopy["VO-21-CI"], { title: detail.title })
                : `${detail.title}, ${rule}, ${headerStatusLine(detail, now)}`
            }
            accessibilityRole="summary"
            style={styles.header}
          >
            <Text numberOfLines={1} style={styles.title}>{detail.title}</Text>
            <Text style={[styles.rule, isCheckInChallenge(detail) ? styles.checkInRule : styles.leaderboardRule]}>
              {showZone
                ? interpolateCompetitionCopy(competitionsDetailCopy["DET-03"], { rule, zone })
                : rule}
            </Text>
            <Text style={styles.status}>{headerStatusLine(detail, now)}</Text>
          </Card>
          {kind === "cancelled" && !isCheckInChallenge(detail) ? (
            <CompetitionsHelper>{competitionsDetailCopy["ADD-15"]}</CompetitionsHelper>
          ) : null}
          {kind === "removed" ? <CompetitionsHelper>{competitionsDetailCopy["ADD-19"]}</CompetitionsHelper> : null}
          {kind === "joining_closed" && !isCheckInChallenge(detail) ? (
            <CompetitionsHelper>{competitionsDetailCopy["DET-19"]}</CompetitionsHelper>
          ) : null}
          {kind === "starting_joined" && !isCheckInChallenge(detail) ? (
            <CompetitionsHelper>{competitionsDetailCopy["DET-21"]}</CompetitionsHelper>
          ) : null}
          {kind === "grace" && !isCheckInChallenge(detail) ? (
            <CompetitionsHelper>{competitionsDetailCopy["DET-07b"]}</CompetitionsHelper>
          ) : null}
          {isCheckInChallenge(detail) && showCheckInTodayCard(kind) ? (
            <CheckInTodayCard
              detail={detail}
              grace={kind === "grace"}
              now={now}
              onCheckIn={(which) => onManualCheckIn?.(which)}
              onLog={() => onLogCheckIn?.()}
              onUndo={(which) => onUndoCheckIn?.(which)}
              onViewWorkout={onViewCheckInWorkout}
              pending={pending}
            />
          ) : null}
          {kind === "not_joined" || kind === "starting_not_joined" ? (
            <>
              <Button
                accessibilityLabel={competitionsDetailCopy["VO-08"]}
                disabled={pending}
                onPress={onJoin}
                variant="compact-primary"
              >
                {competitionsDetailCopy["DET-12"]}
              </Button>
              <CompetitionsHelper>
                {isCheckInChallenge(detail) ? checkInJoinHelperFor(detail) : joinHelperCopy(crewName)}
              </CompetitionsHelper>
            </>
          ) : null}
          {isCheckInChallenge(detail) && showCheckInCrewProgress(kind) ? (
            <CheckInCrewProgress detail={detail} finished={kind === "frozen"} now={now} />
          ) : null}
          {isCheckInChallenge(detail) && detail.viewer.joined && !detail.viewer.removed ? (
            <CheckInYourDays detail={detail} finished={kind === "frozen"} now={now} />
          ) : null}
          {showCompetitionStandings(kind) && !isCheckInChallenge(detail) ? (
            <StandingsCard
              detail={detail}
              kind={kind}
              onRemove={detail.viewer.canRemove ? onRemove : undefined}
            />
          ) : null}
          {detail.viewer.canLeave && kind !== "frozen" ? (
            <Button
              accessibilityLabel={competitionsDetailCopy["VO-09"]}
              disabled={pending}
              labelColor={colors.brandPressed}
              onPress={onLeave}
              variant="secondary"
            >
              {competitionsDetailCopy["DET-14"]}
            </Button>
          ) : null}
          {detail.viewer.canCancel ? (
            <Button
              accessibilityLabel={
                isCheckInChallenge(detail)
                  ? interpolateCompetitionCopy(challengesCopy["VO-18-CI"], { title: detail.title })
                  : competitionsDetailCopy["VO-15"]
              }
              disabled={pending}
              labelColor={colors.brandPressed}
              onPress={onCancelCompetition}
              variant="secondary"
            >
              {competitionsDetailCopy["ADD-01"]}
            </Button>
          ) : null}
        </>
      )}
      <CompetitionsConfirm
        onConfirm={onConfirm}
        onDismiss={onDismissConfirm}
        pending={pending}
        state={confirm}
      />
    </View>
  );
}

export function CompetitionDetailPlaceholder() {
  return (
    <View style={styles.placeholder}>
      <Text style={styles.placeholderText}>{competitionsCopy["ST-10"]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md, paddingBottom: spacing.xxl },
  header: { gap: spacing.xs },
  title: {
    color: colors.ink,
    ...checkInType.cardTitle,
  },
  rule: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: type.micro.fontSize,
    lineHeight: type.micro.lineHeight,
  },
  checkInRule: { ...checkInType.headerRule, color: colors.muted },
  leaderboardRule: { ...checkInType.leaderboardRule, color: colors.muted },
  status: { color: colors.ink, ...type.bodySmall, fontFamily: fonts.semibold },
  skel: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: spacing.md,
    height: spacing.huge * 3,
  },
  placeholder: { padding: spacing.xl },
  placeholderText: { color: colors.muted, ...type.bodySmall },
});
