import { getUserInitials, type CompetitionDetail, type CompetitionStandingRow } from "@repin/types";
import { challengesCopy, interpolateCompetitionCopy } from "@repin/validation";
import { Image, StyleSheet, Text, View } from "react-native";
import { useState } from "react";

import {
  checkInWindowDates,
  localYmd,
  orderCheckInStandings,
  personRowAccessibility,
  personRowHitGoal,
} from "../../lib/checkin-state";
import { Card } from "../components";
import { OwnPostYouTag } from "../own-post-you-tag";
import {
  checkInGrid,
  colors,
  fonts,
  radii,
  spacing,
  tabularNums,
  type,
} from "../theme";
import { CheckInGridStrip, CheckInLegendSwatch } from "./checkin-grid";
import { GoalHitChip } from "./goal-hit-chip";

export function CheckInCrewProgress({
  detail,
  finished,
  now,
}: {
  detail: CompetitionDetail;
  finished: boolean;
  now: Date;
}) {
  const rows = orderCheckInStandings(detail.standings ?? []);
  const dates = checkInWindowDates(detail);
  const today = localYmd(now, detail.timeZone);
  return (
    <View>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.eyebrow}>
          {challengesCopy["CI-40"]}
        </Text>
        <Text style={styles.order}>{challengesCopy["CI-41"]}</Text>
      </View>
      <Card style={styles.card}>
        {rows.map((row, index) => (
          <PersonRow
            dates={dates}
            divider={index > 0}
            finished={finished}
            key={row.userId}
            row={row}
            today={today}
          />
        ))}
        <View style={styles.legend}>
          <CheckInLegendSwatch state="done" />
          <CheckInLegendSwatch state="missed" />
          {finished ? null : <CheckInLegendSwatch state="today" />}
          {finished ? null : <CheckInLegendSwatch state="upcoming" />}
          <Text style={styles.legendText}>
            {finished ? challengesCopy["CI-43"].finished : challengesCopy["CI-43"].live}
          </Text>
        </View>
      </Card>
    </View>
  );
}

function PersonRow({
  dates,
  divider,
  finished,
  row,
  today,
}: {
  dates: readonly string[];
  divider: boolean;
  finished: boolean;
  row: CompetitionStandingRow;
  today: string;
}) {
  const [stripWidth, setStripWidth] = useState(0);
  const doneDates = new Set(row.days ?? []);
  const n = Math.round(row.value ?? 0);
  const hit = personRowHitGoal(row);
  return (
    <View
      accessibilityLabel={personRowAccessibility(row)}
      style={[styles.person, divider && styles.personDivider]}
    >
      <View style={styles.personTop}>
        <View style={styles.avatar}>
          {row.avatar ? (
            <Image
              source={{ uri: row.avatar }}
              style={{ borderRadius: radii.pill, height: checkInGrid.avatar, width: checkInGrid.avatar }}
            />
          ) : (
            <Text style={styles.avatarText}>{getUserInitials({ displayName: row.displayName })}</Text>
          )}
        </View>
        <Text numberOfLines={1} style={styles.name}>{row.displayName}</Text>
        {row.isViewer ? <OwnPostYouTag /> : null}
        <View style={styles.stat}>
          {hit ? (
            <GoalHitChip days={n} />
          ) : (
            <Text style={styles.statText}>
              {row.streak && row.streak >= 2
                ? interpolateCompetitionCopy(challengesCopy["CI-42"].streak, {
                  n,
                  N: row.goalDays ?? n,
                  s: row.streak,
                })
                : interpolateCompetitionCopy(challengesCopy["CI-42"].days, {
                  n,
                  N: row.goalDays ?? n,
                })}
            </Text>
          )}
        </View>
      </View>
      <View
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          setStripWidth((current) => (current === next ? current : next));
        }}
        style={styles.stripWrap}
      >
        {stripWidth > 0 ? (
          <CheckInGridStrip
            dates={dates}
            doneDates={doneDates}
            finished={finished}
            today={today}
            width={stripWidth}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "baseline",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  eyebrow: {
    color: colors.brandPressed,
    ...type.eyebrow,
    textTransform: "uppercase",
  },
  order: {
    color: colors.muted,
    fontFamily: fonts.semibold,
    fontSize: type.micro.fontSize,
    lineHeight: type.label.lineHeight,
  },
  card: { overflow: "hidden", paddingBottom: spacing.sm, paddingTop: 0 },
  person: {
    minHeight: checkInGrid.personRow,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  personDivider: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    marginLeft: spacing.md,
  },
  personTop: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  avatar: {
    alignItems: "center",
    backgroundColor: colors.brandTint,
    borderRadius: radii.pill,
    height: checkInGrid.avatar,
    justifyContent: "center",
    width: checkInGrid.avatar,
  },
  avatarText: {
    color: colors.brandPressed,
    fontFamily: fonts.bold,
    fontSize: type.label.fontSize,
  },
  name: {
    color: colors.ink,
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
  stat: { flexGrow: 1, alignItems: "flex-end" },
  statText: {
    color: colors.muted,
    fontFamily: fonts.semibold,
    fontSize: type.bodySmall.fontSize - 2,
    lineHeight: type.label.lineHeight,
    ...tabularNums,
  },
  stripWrap: {
    marginLeft: checkInGrid.avatar + spacing.md,
    marginRight: spacing.sm,
    marginTop: spacing.xs,
    minHeight: checkInGrid.cellHeight,
  },
  legend: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: checkInGrid.legendMinHeight,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  legendText: {
    color: colors.muted,
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: type.micro.fontSize,
    lineHeight: type.label.lineHeight,
  },
});
