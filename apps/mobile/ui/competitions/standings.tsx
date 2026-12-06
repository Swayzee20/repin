import { getUserInitials, type CompetitionDetail, type CompetitionStandingRow } from "@repin/types";
import { competitionsDetailCopy, firstNameForToast, standingAccessibility } from "@repin/validation";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import {
  showStandingsRanks,
  standingRankLabel,
  standingValueLabel,
  type CompetitionDetailKind,
} from "../../lib/competitions-detail-state";
import { Card } from "../components";
import { pressableFocused, webFocusRing } from "../focus-ring";
import { Icon } from "../icons";
import { OwnPostYouTag } from "../own-post-you-tag";
import { androidFixedText, colors, fonts, radii, size, spacing, tabularNums, type } from "../theme";

export function StandingsCard({
  detail,
  kind,
  onCountedWorkouts,
  onRemove,
}: {
  detail: CompetitionDetail;
  kind: CompetitionDetailKind;
  onCountedWorkouts?: () => void;
  onRemove?: (row: CompetitionStandingRow) => void;
}) {
  const rows = detail.standings ?? [];
  const showRanks = showStandingsRanks(kind, rows);
  const canRemove = detail.viewer.canRemove;
  return (
    <Card style={styles.card}>
      {rows.map((row, index) => (
        <StandingRow
          canRemove={canRemove && !row.isViewer}
          divider={index > 0}
          key={row.userId}
          onRemove={onRemove}
          rankLabel={standingRankLabel(row, showRanks)}
          row={row}
          valueLabel={standingValueLabel(row, detail)}
        />
      ))}
      {detail.viewer.joined && !detail.viewer.removed && onCountedWorkouts ? (
        <Pressable
          accessibilityLabel={competitionsDetailCopy["VO-N09"]}
          accessibilityRole="button"
          onPress={onCountedWorkouts}
          style={(state) => [styles.counted, webFocusRing(pressableFocused(state))]}
        >
          <Text style={styles.countedLabel}>{competitionsDetailCopy["DET-09"].replace(" ›", "")}</Text>
        </Pressable>
      ) : null}
      {detail.removedFooter?.length ? (
        <View style={styles.removedBlock}>
          <Text accessibilityRole="header" style={styles.removedEyebrow}>
            {competitionsDetailCopy["ADD-16"]}
          </Text>
          {detail.removedFooter.map((row) => (
            <View
              accessibilityLabel={`${firstNameForToast(row.displayName)}, removed, no score shown`}
              key={row.userId}
              style={styles.removedRow}
            >
              <Text numberOfLines={1} style={styles.removedName}>{row.displayName}</Text>
              <Text style={styles.removedValue}>{competitionsDetailCopy["ADD-17"]}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function StandingRow({
  canRemove,
  divider,
  onRemove,
  rankLabel,
  row,
  valueLabel,
}: {
  canRemove: boolean;
  divider: boolean;
  onRemove?: (row: CompetitionStandingRow) => void;
  rankLabel: string;
  row: CompetitionStandingRow;
  valueLabel: string;
}) {
  const spokenRank = rankLabel.replace("=", "");
  return (
    <View
      accessibilityLabel={standingAccessibility({
        isViewer: row.isViewer,
        name: row.displayName,
        rank: spokenRank || "none",
        tied: row.tied,
        value: valueLabel,
      })}
      style={[styles.row, divider && styles.divider]}
    >
      <Text style={styles.rank}>{rankLabel}</Text>
      <StandingAvatar displayName={row.displayName} photoUrl={row.avatar} />
      <Text numberOfLines={1} style={styles.name}>{row.displayName}</Text>
      {row.isViewer ? <OwnPostYouTag /> : null}
      <Text style={styles.value}>{valueLabel}</Text>
      {canRemove ? (
        <Pressable
          accessibilityLabel={`More actions, ${firstNameForToast(row.displayName)}`}
          accessibilityRole="button"
          hitSlop={spacing.sm}
          onPress={() => onRemove?.(row)}
          style={(state) => [styles.more, webFocusRing(pressableFocused(state))]}
        >
          <Icon color={colors.ink} name="ellipsis" size={size.icon.md} />
        </Pressable>
      ) : null}
    </View>
  );
}

function StandingAvatar({ displayName, photoUrl }: { displayName: string; photoUrl?: string | null }) {
  const diameter = spacing.xxxl;
  return (
    <View style={[styles.avatar, { height: diameter, width: diameter }]}>
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={{ height: diameter, width: diameter, borderRadius: radii.pill }} />
      ) : (
        <Text style={styles.avatarText}>{getUserInitials({ displayName })}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden", padding: 0 },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    height: size.primary,
    paddingHorizontal: spacing.md,
  },
  divider: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rank: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
    minWidth: spacing.xxl,
    ...androidFixedText,
    ...tabularNums,
  },
  avatar: {
    alignItems: "center",
    backgroundColor: colors.brandTint,
    borderRadius: radii.pill,
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarText: {
    color: colors.brand,
    fontFamily: fonts.bold,
    fontSize: type.micro.fontSize,
  },
  name: {
    color: colors.ink,
    flex: 1,
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
    minWidth: 0,
    ...androidFixedText,
  },
  value: {
    color: colors.ink,
    fontFamily: fonts.medium,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
    ...androidFixedText,
    ...tabularNums,
  },
  more: {
    alignItems: "center",
    height: size.hit,
    justifyContent: "center",
    width: size.hit,
  },
  counted: {
    alignItems: "center",
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: size.hit,
    paddingHorizontal: spacing.md,
  },
  countedLabel: {
    color: colors.brandPressed,
    fontFamily: fonts.bold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
  removedBlock: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing.sm,
    paddingTop: spacing.md,
  },
  removedEyebrow: {
    color: colors.brandPressed,
    fontFamily: fonts.bold,
    fontSize: type.calendarWeekday.fontSize,
    lineHeight: type.calendarWeekday.lineHeight,
    paddingHorizontal: spacing.md,
  },
  removedRow: {
    alignItems: "center",
    flexDirection: "row",
    height: size.primary,
    paddingHorizontal: spacing.md,
  },
  removedName: {
    color: colors.muted,
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
  removedValue: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: type.micro.fontSize,
    lineHeight: type.micro.lineHeight,
    ...tabularNums,
  },
});
