import type { CompetitionDetail } from "@repin/types";
import { StyleSheet, Text } from "react-native";

import {
  checkInActivity,
  checkInFinishedCounts,
  checkInSummaryAccessibility,
  checkInSummaryBody,
  checkInSummaryTitle,
} from "../../lib/checkin-state";
import { Card } from "../components";
import { checkInType, colors, fonts, spacing, type } from "../theme";

export function CheckInSummaryCard({ detail }: { detail: CompetitionDetail }) {
  const counts = checkInFinishedCounts(detail);
  const activity = checkInActivity(detail);
  const body = checkInSummaryBody({
    activity,
    goal: counts.goal,
    hitNames: counts.hitNames,
    k: counts.k,
    m: counts.m,
    total: counts.total,
  });
  return (
    <Card
      accessibilityLabel={checkInSummaryAccessibility({
        activity,
        goal: counts.goal,
        hitNames: counts.hitNames,
        k: counts.k,
        m: counts.m,
      })}
      accessibilityRole="summary"
      style={styles.card}
    >
      <Text accessibilityRole="header" style={styles.title}>
        {checkInSummaryTitle(counts.k, counts.m)}
      </Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs },
  title: { color: colors.ink, ...checkInType.cardTitle },
  body: {
    color: colors.inkSoft,
    fontFamily: fonts.medium,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
});
