import { StyleSheet, Text, View } from "react-native";

import { challengesCopy, interpolateCompetitionCopy } from "@repin/validation";

import { Icon } from "../icons";
import { checkInGrid, colors, fonts, type } from "../theme";

export function GoalHitChip({ days }: { days?: number }) {
  const label = days == null
    ? challengesCopy["CI-50"].chip
    : interpolateCompetitionCopy(challengesCopy["CI-50"].days, { n: days });
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.row}>
      <View style={styles.circle}>
        <Icon color={colors.surface} name="checkmark" size={checkInGrid.chipGlyph} />
      </View>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
  },
  circle: {
    alignItems: "center",
    backgroundColor: colors.success,
    borderRadius: checkInGrid.chipSize,
    height: checkInGrid.chipSize,
    justifyContent: "center",
    width: checkInGrid.chipSize,
  },
  label: {
    color: colors.success,
    fontFamily: fonts.bold,
    fontSize: type.calendarWeekday.fontSize,
    lineHeight: type.label.lineHeight,
  },
});
