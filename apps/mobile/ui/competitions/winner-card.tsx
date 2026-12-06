import type { CompetitionWinner } from "@repin/types";
import { winnerCardAccessibility, winnerValueLine } from "@repin/validation";
import { StyleSheet, Text } from "react-native";

import { winnerTitle } from "../../lib/competitions-detail-state";
import { Card } from "../components";
import { colors, fonts, tabularNums, type } from "../theme";

export function WinnerCard({
  valueLabel,
  winners,
}: {
  valueLabel: string;
  winners: CompetitionWinner[];
}) {
  if (winners.length === 0) return null;
  const title = winnerTitle(winners);
  const tied = winners.length > 1;
  return (
    <Card
      accessibilityLabel={winnerCardAccessibility(winners.map((winner) => winner.displayName.split(" ")[0] ?? winner.displayName), valueLabel)}
      accessibilityRole="summary"
      style={styles.card}
    >
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.value}>{winnerValueLine(valueLabel, tied)}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 0 },
  title: {
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: type.body.fontSize,
    lineHeight: type.body.lineHeight,
  },
  value: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
    ...tabularNums,
  },
});
