import { StyleSheet, Text } from "react-native";

import { Card } from "../components";
import { colors, fonts, type } from "../theme";

export function CompetitionsNotice({
  accessibilityLabel,
  body,
}: {
  accessibilityLabel?: string;
  body: string;
}) {
  return (
    <Card accessibilityLabel={accessibilityLabel ?? body} accessibilityRole="summary" style={styles.card}>
      <Text style={styles.body}>{body}</Text>
    </Card>
  );
}

export function CompetitionsHelper({ children }: { children: string }) {
  return <Text style={styles.helper}>{children}</Text>;
}

const noticeLineHeight = Math.round(type.bodySmall.fontSize * 1.35);

const styles = StyleSheet.create({
  card: { gap: 0 },
  body: {
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: noticeLineHeight,
  },
  helper: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
});
