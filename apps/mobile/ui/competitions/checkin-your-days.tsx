import type { CompetitionDetail } from "@repin/types";
import { challengesCopy, checkInWording, interpolateCompetitionCopy } from "@repin/validation";
import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  calendarCellAccessibility,
  checkInActivity,
  checkInCellState,
  checkInGoalDays,
  checkInWindowDates,
  localYmd,
  viewerStanding,
  yourDaysStat,
} from "../../lib/checkin-state";
import { WEEKDAY_LABELS } from "../brand-calendar-math";
import { Card } from "../components";
import { pressableFocused, webFocusRing } from "../focus-ring";
import { Chevron } from "../icons";
import {
  calendar,
  checkInGrid,
  checkInType,
  colors,
  fonts,
  radii,
  size,
  spacing,
  tabularNums,
  type,
} from "../theme";

export function CheckInYourDays({
  detail,
  finished,
  now,
  onCounted,
}: {
  detail: CompetitionDetail;
  finished: boolean;
  now: Date;
  onCounted?: () => void;
}) {
  const standing = viewerStanding(detail);
  if (!standing) return null;
  const done = Math.round(standing.value ?? 0);
  const goal = checkInGoalDays(detail);
  const streak = standing.streak ?? 0;
  const dates = checkInWindowDates(detail);
  const today = localYmd(now, detail.timeZone);
  const doneDates = new Set(standing.days ?? []);
  const progress = goal > 0 ? Math.min(1, done / goal) : 0;
  const wording = checkInWording(checkInActivity(detail));
  const weeks = calendarWeeks(dates);

  return (
    <Card style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>{challengesCopy["CI-44"]}</Text>
      <Text style={styles.stat}>{yourDaysStat({ done, finished, goal, streak })}</Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>
      <View style={styles.weekdays}>
        {WEEKDAY_LABELS.map((label) => (
          <Text key={label} style={styles.weekday}>{label}</Text>
        ))}
      </View>
      {weeks.map((week, weekIndex) => (
        <View key={`week-${weekIndex}`} style={styles.week}>
          {week.map((cell) => (
            <View key={cell.key} style={styles.cell}>
              {cell.monthLabel ? <Text style={styles.monthLabel}>{cell.monthLabel}</Text> : null}
              {cell.date ? (
                <View
                  accessibilityLabel={calendarCellAccessibility({
                    date: cell.date,
                    state: checkInCellState({
                      date: cell.ymd,
                      doneDates,
                      finished,
                      today,
                    }),
                    timeZone: detail.timeZone,
                  })}
                  style={[
                    styles.mark,
                    markStyle(checkInCellState({
                      date: cell.ymd,
                      doneDates,
                      finished,
                      today,
                    })),
                  ]}
                >
                  <Text
                    style={[
                      styles.dayNum,
                      dayNumStyle(checkInCellState({
                        date: cell.ymd,
                        doneDates,
                        finished,
                        today,
                      })),
                    ]}
                  >
                    {cell.day}
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ))}
      {onCounted && detail.viewer.joined && !detail.viewer.removed ? (
        <Pressable
          accessibilityLabel={interpolateCompetitionCopy(challengesCopy["CI-46"], { nouns: wording.nouns })}
          accessibilityRole="button"
          onPress={onCounted}
          style={(state) => [styles.counted, webFocusRing(pressableFocused(state))]}
        >
          <Text style={styles.countedLabel}>
            {interpolateCompetitionCopy(challengesCopy["CI-46"], { nouns: wording.nouns })}
          </Text>
          <Chevron color={colors.brandPressed} direction="right" />
        </Pressable>
      ) : null}
    </Card>
  );
}

type CalendarCell = {
  date: Date | null;
  day: number;
  key: string;
  monthLabel: string | null;
  ymd: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function calendarWeeks(dates: readonly string[]): CalendarCell[][] {
  if (!dates.length) return [];
  const first = parseYmd(dates[0]!);
  const leading = first.getDay();
  const cells: CalendarCell[] = [];
  for (let index = 0; index < leading; index += 1) {
    cells.push({ date: null, day: 0, key: `lead-${index}`, monthLabel: null, ymd: "" });
  }
  let lastMonth = -1;
  for (const ymd of dates) {
    const date = parseYmd(ymd);
    const month = date.getMonth();
    cells.push({
      date,
      day: date.getDate(),
      key: ymd,
      monthLabel: month !== lastMonth ? MONTHS[month] ?? null : null,
      ymd,
    });
    lastMonth = month;
  }
  while (cells.length % 7 !== 0) {
    cells.push({ date: null, day: 0, key: `trail-${cells.length}`, monthLabel: null, ymd: "" });
  }
  const weeks: CalendarCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

function parseYmd(ymd: string) {
  const [year, month, day] = ymd.split("-").map(Number);
  return new Date(year!, (month ?? 1) - 1, day ?? 1);
}

function markStyle(state: ReturnType<typeof checkInCellState>) {
  if (state === "done") {
    return { backgroundColor: colors.brand, borderWidth: 0 };
  }
  if (state === "missed") {
    return { backgroundColor: colors.selection, borderWidth: 0 };
  }
  if (state === "today") {
    return {
      backgroundColor: colors.surface,
      borderColor: colors.brand,
      borderWidth: calendar.dayRing,
    };
  }
  return { backgroundColor: "transparent", borderWidth: 0 };
}

function dayNumStyle(state: ReturnType<typeof checkInCellState>) {
  if (state === "done") return { color: colors.surface };
  if (state === "today") return { color: colors.brandPressed };
  return { color: colors.muted };
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  title: { color: colors.ink, ...checkInType.cardTitle },
  stat: {
    color: colors.inkSoft,
    fontFamily: fonts.semibold,
    fontSize: type.label.fontSize,
    lineHeight: type.label.lineHeight + 2,
    ...tabularNums,
  },
  track: {
    backgroundColor: colors.selection,
    borderRadius: checkInGrid.barRadius,
    height: checkInGrid.barHeight,
    overflow: "hidden",
  },
  fill: {
    backgroundColor: colors.brand,
    borderRadius: checkInGrid.barRadius,
    height: checkInGrid.barHeight,
  },
  weekdays: { flexDirection: "row", marginTop: spacing.sm },
  weekday: {
    color: colors.muted,
    flex: 1,
    textAlign: "center",
    ...type.calendarWeekday,
  },
  week: { flexDirection: "row" },
  cell: {
    alignItems: "center",
    flex: 1,
    minHeight: calendar.dayMark,
    paddingTop: spacing.xs,
  },
  monthLabel: {
    color: colors.muted,
    fontFamily: fonts.bold,
    fontSize: type.micro.fontSize,
    lineHeight: type.micro.lineHeight,
    marginBottom: 2,
  },
  mark: {
    alignItems: "center",
    borderRadius: radii.pill,
    height: calendar.dayMark,
    justifyContent: "center",
    width: calendar.dayMark,
  },
  dayNum: {
    fontFamily: fonts.bold,
    fontSize: type.bodySmall.fontSize - 2,
    lineHeight: type.label.lineHeight,
    ...tabularNums,
  },
  counted: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: size.hit,
    paddingTop: spacing.sm,
  },
  countedLabel: {
    color: colors.brandPressed,
    fontFamily: fonts.bold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
});
