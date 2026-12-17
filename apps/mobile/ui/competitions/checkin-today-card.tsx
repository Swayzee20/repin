import type { CompetitionDetail } from "@repin/types";
import {
  challengesCopy,
  checkInWording,
  interpolateCompetitionCopy,
} from "@repin/validation";
import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  autoDoneAccessibility,
  autoDoneSubtitle,
  backfillAccessibility,
  backfillLabel,
  checkInActivity,
  checkInDayNumber,
  tapDoneSubtitle,
  todayCardEyebrow,
  todayOpenBody,
  viewerStanding,
  yesterdayDate,
} from "../../lib/checkin-state";
import { Button, Card } from "../components";
import { pressableFocused, webFocusRing } from "../focus-ring";
import { Chevron, Icon } from "../icons";
import { checkInGrid, checkInType, colors, fonts, radii, size, spacing, type } from "../theme";

export function CheckInTodayCard({
  detail,
  grace,
  now,
  onCheckIn,
  onLog,
  onUndo,
  onViewWorkout,
  pending = false,
}: {
  detail: CompetitionDetail;
  grace: boolean;
  now: Date;
  onCheckIn: (which: "today" | "yesterday") => void;
  onLog: () => void;
  onUndo: (which: "today" | "yesterday") => void;
  onViewWorkout?: (workoutId: string) => void;
  pending?: boolean;
}) {
  const activity = checkInActivity(detail);
  const wording = checkInWording(activity);
  const eyebrow = todayCardEyebrow(now, detail.timeZone);
  const allowManual = detail.allowManual !== false;
  const todayState = detail.todayState;
  const standing = viewerStanding(detail);
  const streak = standing?.streak ?? 0;
  const yesterday = yesterdayDate(now, detail.timeZone);
  const yesterdayOpen = Boolean(detail.yesterdayOpen) && allowManual;
  const canUndoToday = Boolean(detail.viewer.canUndoCheckIn && todayState?.source === "manual");
  const canUndoYesterday = Boolean(detail.viewer.canUndoCheckIn && !canUndoToday);

  if (grace && !todayState?.done) {
    if (yesterdayOpen) {
      return (
        <Card style={styles.card}>
          <BackfillRow
            grace
            onPress={() => onCheckIn("yesterday")}
            pending={pending}
            timeZone={detail.timeZone}
            yesterday={yesterday}
          />
        </Card>
      );
    }
    if (canUndoYesterday) {
      return (
        <Card style={styles.card}>
          <UndoYesterdayRow onPress={() => onUndo("yesterday")} pending={pending} />
        </Card>
      );
    }
    return null;
  }

  if (todayState?.done && todayState.source === "workout") {
    const workout = todayState.workout;
    return (
      <Card
        accessibilityLabel={workout
          ? autoDoneAccessibility({
            activity,
            distanceMeters: workout.distance,
            startedAt: workout.startedAt,
            timeZone: detail.timeZone,
          })
          : challengesCopy["CI-29"]}
        accessibilityRole="summary"
        style={styles.card}
      >
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <View style={styles.doneRow}>
          <View style={styles.doneCheck}>
            <Icon color={colors.success} name="checkmark" size={size.icon.sm} />
          </View>
          <View style={styles.doneCopy}>
            <Text accessibilityRole="header" style={styles.title}>{challengesCopy["CI-29"]}</Text>
            {workout ? (
              <Text style={styles.body}>
                {autoDoneSubtitle({
                  activity,
                  distanceMeters: workout.distance,
                  startedAt: workout.startedAt,
                  timeZone: detail.timeZone,
                })}
              </Text>
            ) : null}
          </View>
          {workout ? (
            <Pressable
              accessibilityLabel={interpolateCompetitionCopy(challengesCopy["VO-VIEW"], { noun: wording.noun })}
              accessibilityRole="button"
              hitSlop={spacing.sm}
              onPress={() => onViewWorkout?.(workout.id)}
              style={(state) => [styles.linkHit, webFocusRing(pressableFocused(state))]}
            >
              <Text style={styles.link}>{wording.view}</Text>
              <Chevron color={colors.brandPressed} direction="right" />
            </Pressable>
          ) : null}
        </View>
        {yesterdayOpen ? (
          <BackfillRow
            grace={false}
            onPress={() => onCheckIn("yesterday")}
            pending={pending}
            timeZone={detail.timeZone}
            yesterday={yesterday}
          />
        ) : canUndoYesterday ? (
          <UndoYesterdayRow onPress={() => onUndo("yesterday")} pending={pending} />
        ) : null}
      </Card>
    );
  }

  if (todayState?.done && todayState.source === "manual") {
    return (
      <Card
        accessibilityLabel={challengesCopy["VO-C9"]}
        accessibilityRole="summary"
        style={styles.card}
      >
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <View style={styles.doneRow}>
          <View style={styles.doneCheck}>
            <Icon color={colors.success} name="checkmark" size={size.icon.sm} />
          </View>
          <View style={styles.doneCopy}>
            <Text accessibilityRole="header" style={styles.title}>{challengesCopy["CI-29"]}</Text>
            <Text style={styles.body}>{tapDoneSubtitle(streak)}</Text>
          </View>
          {canUndoToday ? (
            <UndoLink onPress={() => onUndo("today")} pending={pending} />
          ) : null}
        </View>
        {yesterdayOpen ? (
          <BackfillRow
            grace={false}
            onPress={() => onCheckIn("yesterday")}
            pending={pending}
            timeZone={detail.timeZone}
            yesterday={yesterday}
          />
        ) : canUndoYesterday ? (
          <UndoYesterdayRow onPress={() => onUndo("yesterday")} pending={pending} />
        ) : null}
      </Card>
    );
  }

  if (!allowManual) {
    return (
      <Card accessibilityRole="summary" style={styles.card}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <Text accessibilityRole="header" style={styles.title}>{wording.question}</Text>
        <Text style={styles.body}>
          {interpolateCompetitionCopy(challengesCopy["CI-28"], { nouns: wording.loggedNoun })}
        </Text>
        <Button
          accessibilityLabel={interpolateCompetitionCopy(challengesCopy["VO-C1"], { log: wording.log })}
          disabled={pending}
          onPress={onLog}
          variant="compact-primary"
        >
          {wording.log}
        </Button>
      </Card>
    );
  }

  return (
    <Card
      accessibilityLabel={`${wording.question} Today until midnight. Check in streak, ${streak} days.`}
      accessibilityRole="summary"
      style={styles.card}
    >
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text accessibilityRole="header" style={styles.title}>{wording.question}</Text>
      <Text style={styles.body}>{todayOpenBody(streak, checkInDayNumber(detail, now))}</Text>
      <View style={styles.actions}>
        <View style={styles.half}>
          <Button
            accessibilityLabel={interpolateCompetitionCopy(challengesCopy["VO-C1"], { log: wording.log })}
            disabled={pending}
            onPress={onLog}
            variant="compact-primary"
          >
            {wording.log}
          </Button>
        </View>
        <View style={styles.half}>
          <Button
            accessibilityLabel={interpolateCompetitionCopy(challengesCopy["VO-C2"], { tonal: wording.tonal })}
            disabled={pending || !detail.viewer.canCheckIn}
            onPress={() => onCheckIn("today")}
            variant="tonal"
          >
            {wording.tonal}
          </Button>
        </View>
      </View>
      <Text style={styles.helper}>
        {interpolateCompetitionCopy(challengesCopy["CI-27"], { noun: wording.noun })}
      </Text>
      {yesterdayOpen ? (
        <BackfillRow
          grace={false}
          onPress={() => onCheckIn("yesterday")}
          pending={pending}
          timeZone={detail.timeZone}
          yesterday={yesterday}
        />
      ) : canUndoYesterday ? (
        <UndoYesterdayRow onPress={() => onUndo("yesterday")} pending={pending} />
      ) : null}
    </Card>
  );
}

function UndoLink({ onPress, pending }: { onPress: () => void; pending: boolean }) {
  return (
    <Pressable
      accessibilityLabel={challengesCopy["VO-UNDO"]}
      accessibilityRole="button"
      disabled={pending}
      hitSlop={spacing.sm}
      onPress={onPress}
      style={(state) => [styles.linkHit, webFocusRing(pressableFocused(state))]}
    >
      <Text style={styles.link}>Undo</Text>
    </Pressable>
  );
}

function UndoYesterdayRow({ onPress, pending }: { onPress: () => void; pending: boolean }) {
  return (
    <Pressable
      accessibilityLabel={challengesCopy["VO-UNDO"]}
      accessibilityRole="button"
      disabled={pending}
      onPress={onPress}
      style={(state) => [styles.backfill, webFocusRing(pressableFocused(state))]}
    >
      <Text numberOfLines={1} style={styles.backfillLabel}>{challengesCopy["VO-UNDO"]}</Text>
    </Pressable>
  );
}

function BackfillRow({
  grace,
  onPress,
  pending,
  timeZone,
  yesterday,
}: {
  grace: boolean;
  onPress: () => void;
  pending: boolean;
  timeZone: string;
  yesterday: Date;
}) {
  return (
    <Pressable
      accessibilityLabel={backfillAccessibility({ grace, timeZone, yesterday })}
      accessibilityRole="button"
      disabled={pending}
      onPress={onPress}
      style={(state) => [
        styles.backfill,
        webFocusRing(pressableFocused(state)),
      ]}
    >
      <Text numberOfLines={1} style={styles.backfillLabel}>
        {backfillLabel({ grace, timeZone, yesterday })}
      </Text>
      <Chevron color={colors.brandPressed} direction="right" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.md + 2 },
  eyebrow: {
    color: colors.brandPressed,
    ...type.eyebrow,
    textTransform: "uppercase",
  },
  title: {
    color: colors.ink,
    ...checkInType.cardTitle,
  },
  body: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: type.label.fontSize,
    lineHeight: type.label.lineHeight + 2,
  },
  helper: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: type.micro.fontSize,
    lineHeight: type.micro.lineHeight + 2,
  },
  actions: { flexDirection: "row", gap: spacing.sm },
  half: { flex: 1 },
  doneRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  doneCheck: {
    alignItems: "center",
    backgroundColor: colors.successSoft,
    borderRadius: radii.pill,
    height: checkInGrid.doneCheck,
    justifyContent: "center",
    width: checkInGrid.doneCheck,
  },
  doneCopy: { flex: 1, minWidth: 0 },
  linkHit: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: size.hit,
  },
  link: {
    color: colors.brandPressed,
    fontFamily: fonts.bold,
    fontSize: type.label.fontSize,
    lineHeight: type.label.lineHeight,
  },
  backfill: {
    alignItems: "center",
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: size.hit,
    paddingTop: spacing.sm,
  },
  backfillLabel: {
    color: colors.brandPressed,
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
});
