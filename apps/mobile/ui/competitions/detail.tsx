import type { CompetitionDetail, CompetitionStandingRow } from "@repin/types";
import {
  competitionsCopy,
  competitionsDetailCopy,
  interpolateCompetitionCopy,
  joinHelperCopy,
} from "@repin/validation";
import { StyleSheet, Text, View } from "react-native";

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
import { colors, fonts, spacing, type } from "../theme";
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
  onRemove,
  onRetry,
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
  onRemove: (row: CompetitionStandingRow) => void;
  onRetry: () => void;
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
          {kind === "cancelled" ? <CompetitionsNotice body={competitionsDetailCopy["ADD-13"]} /> : null}
          {kind === "removed" ? <CompetitionsNotice body={competitionsDetailCopy["ADD-18"]} /> : null}
          {kind === "joining_closed" ? <CompetitionsNotice body={competitionsDetailCopy["DET-18"]} /> : null}
          {showWinnerCard(kind, detail.winners) ? (
            <WinnerCard valueLabel={winnerValue} winners={detail.winners} />
          ) : null}
          {showAllZeroNotice(kind, detail.winners, detail.standings) ? (
            <CompetitionsNotice body={competitionsDetailCopy["WIN-04"]} />
          ) : null}
          <Card
            accessibilityLabel={`${detail.title}, ${rule}, ${headerStatusLine(detail, now)}`}
            accessibilityRole="summary"
            style={styles.header}
          >
            <Text numberOfLines={1} style={styles.title}>{detail.title}</Text>
            <Text style={styles.rule}>
              {showZone
                ? interpolateCompetitionCopy(competitionsDetailCopy["DET-03"], { rule, zone })
                : rule}
            </Text>
            <Text style={styles.status}>{headerStatusLine(detail, now)}</Text>
          </Card>
          {kind === "cancelled" ? <CompetitionsHelper>{competitionsDetailCopy["ADD-15"]}</CompetitionsHelper> : null}
          {kind === "removed" ? <CompetitionsHelper>{competitionsDetailCopy["ADD-19"]}</CompetitionsHelper> : null}
          {kind === "joining_closed" ? <CompetitionsHelper>{competitionsDetailCopy["DET-19"]}</CompetitionsHelper> : null}
          {kind === "starting_joined" ? <CompetitionsHelper>{competitionsDetailCopy["DET-21"]}</CompetitionsHelper> : null}
          {kind === "grace" ? <CompetitionsHelper>{competitionsDetailCopy["DET-07b"]}</CompetitionsHelper> : null}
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
              <CompetitionsHelper>{joinHelperCopy(crewName)}</CompetitionsHelper>
            </>
          ) : null}
          {showCompetitionStandings(kind) ? (
            <StandingsCard
              detail={detail}
              kind={kind}
              onRemove={detail.viewer.canRemove ? onRemove : undefined}
            />
          ) : null}
          {detail.viewer.canLeave ? (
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
              accessibilityLabel={competitionsDetailCopy["VO-15"]}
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
    fontFamily: fonts.display,
    fontSize: type.body.fontSize,
    lineHeight: type.body.lineHeight,
  },
  rule: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: type.micro.fontSize,
    lineHeight: type.micro.lineHeight,
  },
  status: { color: colors.ink, ...type.bodySmall, fontFamily: fonts.semibold },
  skel: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: spacing.md,
    height: spacing.huge * 3,
  },
  placeholder: { padding: spacing.xl },
  placeholderText: { color: colors.muted, ...type.bodySmall },
});
