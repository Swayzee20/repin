import type { CompetitionDetail } from "@repin/types";
import {
  competitionCreatorFirstName,
  competitionsDetailCopy,
  interpolateCompetitionCopy,
} from "@repin/validation";
import { StyleSheet, Text, View } from "react-native";

import { competitionRuleText } from "../../lib/competitions-detail-state";
import { formatCompetitionDay } from "../../lib/competitions-form-state";
import { Button, Card } from "../components";
import { colors, fonts, size, spacing, type } from "../theme";
import { CompetitionsHelper, CompetitionsNotice } from "./notice";

export function ReviewCard({
  detail,
  onApprove,
  onDecline,
  onEdit,
  onWithdraw,
  ownerFirstName,
  pending = false,
}: {
  detail: CompetitionDetail;
  onApprove?: () => void;
  onDecline?: () => void;
  onEdit?: () => void;
  onWithdraw?: () => void;
  ownerFirstName: string;
  pending?: boolean;
}) {
  const kind = detail.approvalStatus;
  const ownerReview = detail.viewer.canApprove || detail.viewer.canDecline;
  const cap = detail.limits.openCount >= detail.limits.cap;
  const startPassed = kind === "expired";
  const notice = kind === "declined"
    ? competitionsDetailCopy["REV-07"]
    : kind === "expired"
      ? competitionsDetailCopy["REV-10"]
      : ownerReview
        ? competitionsDetailCopy["REV-03b"]
        : interpolateCompetitionCopy(competitionsDetailCopy["REV-03"], { owner: ownerFirstName });
  const helper = kind === "declined"
    ? competitionsDetailCopy["REV-08"]
    : kind === "expired"
      ? competitionsDetailCopy["REV-11"]
      : ownerReview
        ? competitionsDetailCopy["REV-13"]
        : competitionsDetailCopy["REV-04"];
  const meta = ownerReview
    ? interpolateCompetitionCopy(
      startPassed ? competitionsDetailCopy["REV-15"].expired : competitionsDetailCopy["REV-15"].upcoming,
      {
        name: competitionCreatorFirstName(detail.createdByDisplayName),
        date: formatCompetitionDay(new Date(detail.startsAt), detail.timeZone),
      },
    )
    : interpolateCompetitionCopy(
      startPassed || kind === "declined"
        ? competitionsDetailCopy["REV-15b"].expired
        : competitionsDetailCopy["REV-15b"].upcoming,
      { date: formatCompetitionDay(new Date(detail.startsAt), detail.timeZone) },
    );

  return (
    <View style={styles.stack}>
      {ownerReview && cap && kind === "pending" ? (
        <CompetitionsNotice body={competitionsDetailCopy["REV-24"]} />
      ) : (
        <CompetitionsNotice body={notice} />
      )}
      <Card style={styles.card}>
        <Text style={styles.title}>{detail.title}</Text>
        <Text style={styles.rule}>{competitionRuleText(detail)}</Text>
        <Text style={styles.meta}>{meta}</Text>
      </Card>
      <CompetitionsHelper>{helper}</CompetitionsHelper>
      {kind === "pending" && ownerReview ? (
        <View style={styles.footer}>
          {detail.viewer.canDecline ? (
            <View style={styles.half}>
              <Button
                accessibilityLabel={competitionsDetailCopy["VO-07"]}
                disabled={pending}
                onPress={() => onDecline?.()}
                variant="secondary"
              >
                {competitionsDetailCopy["REV-16"]}
              </Button>
            </View>
          ) : null}
          {startPassed ? (
            <Text style={styles.passed}>{competitionsDetailCopy["REV-14"]}</Text>
          ) : detail.viewer.canApprove ? (
            <View style={styles.half}>
              <Button
                accessibilityLabel={cap ? competitionsDetailCopy["VO-25"] : competitionsDetailCopy["VO-06"]}
                disabled={pending || cap}
                onPress={() => onApprove?.()}
                variant="compact-primary"
              >
                {competitionsDetailCopy["REV-17"]}
              </Button>
            </View>
          ) : null}
        </View>
      ) : null}
      {kind === "pending" && detail.viewer.canEdit ? (
        <View style={styles.stack}>
          <Button disabled={pending} onPress={() => onEdit?.()} variant="secondary">
            {competitionsDetailCopy["REV-05"]}
          </Button>
          {detail.viewer.canWithdraw ? (
            <Button
              accessibilityLabel={competitionsDetailCopy["VO-11"]}
              disabled={pending}
              onPress={() => onWithdraw?.()}
              variant="secondary"
            >
              {competitionsDetailCopy["REV-06"]}
            </Button>
          ) : null}
        </View>
      ) : null}
      {kind === "declined" && detail.viewer.canEdit ? (
        <Button onPress={() => onEdit?.()} variant="compact-primary">
          {competitionsDetailCopy["REV-09"]}
        </Button>
      ) : null}
      {kind === "expired" && detail.viewer.canEdit ? (
        <Button onPress={() => onEdit?.()} variant="compact-primary">
          {competitionsDetailCopy["REV-12"]}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  card: { gap: spacing.xs },
  title: {
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: type.body.fontSize,
    lineHeight: type.body.lineHeight,
  },
  rule: { color: colors.muted, ...type.micro },
  meta: { color: colors.muted, ...type.bodySmall },
  footer: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" },
  half: { flex: 1, minWidth: size.hit },
  passed: { color: colors.muted, flex: 1, ...type.bodySmall },
});
