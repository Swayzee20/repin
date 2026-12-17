import {
  challengesCopy,
  checkInPreviewHelper,
  checkInPreviewRule,
  checkInWording,
  competitionsCopy,
  dailyMinimumLabel,
  interpolateCompetitionCopy,
  leaderboardPreviewHelper,
  memberSubmitLabel,
  pendingLimitNotice,
  weekLimitNotice,
} from "@repin/validation";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  applyCompetitionFormChange,
  calendarDateForZonedDay,
  checkInActivityTiles,
  checkInLengthTiles,
  competitionDistanceSports,
  competitionFormDates,
  competitionFormNotice,
  competitionFormRuleCore,
  competitionFormSubmitDisabled,
  competitionTypeTiles,
  competitionUnitTiles,
  competitionWindowTiles,
  competitionWorkoutSports,
  endDateFromCalendarValue,
  formatEndsValue,
  formatStartsValue,
  maxCustomEndDate,
  minCompetitionStart,
  showsCustomEnds,
  showsDailyMinimum,
  showsSportField,
  showsUnitField,
  sportFieldOptional,
  startDateFromCalendarValue,
  zoneAbbreviation,
  type CompetitionFormDraft,
  type CompetitionFormLimits,
  type CompetitionFormRole,
} from "../../lib/competitions-form-state";
import { BrandCalendar } from "../brand-calendar";
import { Button, Card } from "../components";
import { pressableFocused, webFocusRing } from "../focus-ring";
import { ChoiceTile, DateRow, FieldLabel, NumberField, TextField } from "../form-fields";
import { keyboardScrollProps } from "../keyboard";
import { TwoPane, useLayoutMode } from "../layout";
import { workoutFormTwoPane } from "../layout-math";
import { RoundIconButton } from "../primitives";
import { checkInType, colors, fonts, radii, size, spacing, type } from "../theme";
import { Dialog } from "../dialog";
import { CompetitionsNotice } from "./notice";

export function CompetitionForm({
  draft,
  error,
  limits,
  now,
  onChange,
  onClose,
  onSubmit,
  ownerFirstName,
  role,
  saving,
  timeZone,
}: {
  draft: CompetitionFormDraft;
  error?: string | null;
  limits: CompetitionFormLimits;
  now: Date;
  onChange: (next: CompetitionFormDraft) => void;
  onClose: () => void;
  onSubmit: () => void;
  ownerFirstName: string;
  role: CompetitionFormRole;
  saving: boolean;
  timeZone: string;
}) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [frameWidth, setFrameWidth] = useState<number | null>(null);
  const { mode } = useLayoutMode();
  const twoPane = workoutFormTwoPane({
    frameWidth,
    mode,
    os: Platform.OS,
    windowWidth,
  });
  const [calendar, setCalendar] = useState<"starts" | "ends" | null>(null);
  const zone = zoneAbbreviation(timeZone, draft.startsAt);
  const set = (patch: Partial<CompetitionFormDraft>) => onChange(applyCompetitionFormChange(draft, patch, timeZone, now));
  const noticeKind = competitionFormNotice({ limits, ownerFirstName, role });
  const submitDisabled = competitionFormSubmitDisabled({ limits, role }) || saving;
  const compactCustom = !twoPane && draft.window === "custom" && draft.kind === "timed";
  const dates = competitionFormDates(draft, timeZone);
  const rule = draft.kind === "checkin"
    ? checkInPreviewRule({
      activity: draft.checkInActivity,
      dates,
      everyDay: draft.checkInEveryDay,
      goalDays: draft.checkInGoalDays,
      length: draft.checkInLength,
    })
    : interpolateCompetitionCopy(challengesCopy["LB-10"], {
      rule: competitionFormRuleCore(draft, timeZone),
      dates,
    });
  const joinHelper = draft.kind === "checkin"
    ? checkInPreviewHelper({
      activity: draft.checkInActivity,
      allowManual: draft.allowManual,
      role,
    })
    : leaderboardPreviewHelper({
      ownerFirstName,
      role,
      short: compactCustom,
    });
  const noticeBody = noticeText(noticeKind, ownerFirstName, draft);
  const submitLabel = role === "owner"
    ? competitionsCopy["FRM-28"]
    : memberSubmitLabel(ownerFirstName);
  const footerBottom = Math.max(insets.bottom, spacing.lg);
  const kindHelper = draft.kind === "checkin" ? challengesCopy["KND-05"] : challengesCopy["KND-04"];
  const wording = checkInWording(draft.checkInActivity);

  const fields = (
    <View style={styles.fields}>
      <View style={styles.kindLabelRow}>
        <FieldLabel label={challengesCopy["KND-01"]} />
        <Text style={styles.kindHelper}>{kindHelper}</Text>
      </View>
      <View style={styles.kindStack}>
        <ChoiceTile
          accessibilityLabel={draft.kind === "timed" ? challengesCopy["VO-C11"].leaderboard : challengesCopy["KND-02"]}
          label={challengesCopy["KND-02"]}
          onPress={() => set({ kind: "timed" })}
          selected={draft.kind === "timed"}
          style={styles.kindTile}
        />
        <ChoiceTile
          accessibilityLabel={draft.kind === "checkin" ? challengesCopy["VO-C11"].checkin : challengesCopy["KND-03"]}
          label={challengesCopy["KND-03"]}
          onPress={() => set({ kind: "checkin" })}
          selected={draft.kind === "checkin"}
          style={styles.kindTile}
        />
      </View>
      {draft.kind === "checkin" ? (
        <>
          <FieldLabel label={challengesCopy["CI-01"]} />
          <View style={styles.tiles}>
            {checkInActivityTiles.map((tile) => (
              <ChoiceTile
                accessibilityLabel={tile.label}
                align="center"
                key={tile.value}
                label={tile.label}
                onPress={() => set({ checkInActivity: tile.value })}
                selected={draft.checkInActivity === tile.value}
                style={styles.tile}
              />
            ))}
          </View>
          <FieldLabel label={challengesCopy["CI-02"]} />
          <View style={styles.tiles}>
            {checkInLengthTiles.map((tile) => (
              <ChoiceTile
                accessibilityLabel={tile.label}
                align="center"
                key={tile.value}
                label={tile.label}
                onPress={() => set({ checkInLength: tile.value })}
                selected={draft.checkInLength === tile.value}
                style={styles.tile}
              />
            ))}
          </View>
          <FieldLabel label={challengesCopy["CI-03"]} />
          <View style={styles.tiles}>
            <ChoiceTile
              accessibilityLabel={challengesCopy["CI-03a"]}
              align="center"
              label={challengesCopy["CI-03a"]}
              onPress={() => set({ checkInEveryDay: true })}
              selected={draft.checkInEveryDay}
              style={styles.unitTile}
            />
            <ChoiceTile
              accessibilityLabel={challengesCopy["CI-03b"]}
              align="center"
              label={challengesCopy["CI-03b"]}
              onPress={() => set({ checkInEveryDay: false })}
              selected={!draft.checkInEveryDay}
              style={styles.unitTile}
            />
          </View>
          {draft.checkInEveryDay ? null : (
            <View
              accessibilityLabel={interpolateCompetitionCopy(challengesCopy["VO-C10"], {
                N: draft.checkInGoalDays,
                L: draft.checkInLength,
              })}
              accessibilityRole="adjustable"
              accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === "increment") {
                  set({ checkInGoalDays: Math.min(draft.checkInLength - 1, draft.checkInGoalDays + 1) });
                }
                if (event.nativeEvent.actionName === "decrement") {
                  set({ checkInGoalDays: Math.max(1, draft.checkInGoalDays - 1) });
                }
              }}
              style={styles.stepper}
            >
              <Text style={styles.stepperLabel}>
                {interpolateCompetitionCopy(challengesCopy["CI-04"], {
                  N: draft.checkInGoalDays,
                  L: draft.checkInLength,
                })}
              </Text>
              <Pressable
                accessibilityLabel="Decrease goal"
                accessibilityRole="button"
                disabled={draft.checkInGoalDays <= 1}
                onPress={() => set({ checkInGoalDays: Math.max(1, draft.checkInGoalDays - 1) })}
                style={(state) => [styles.stepperBtn, webFocusRing(pressableFocused(state))]}
              >
                <Text style={styles.stepperGlyph}>−</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Increase goal"
                accessibilityRole="button"
                disabled={draft.checkInGoalDays >= draft.checkInLength - 1}
                onPress={() => set({ checkInGoalDays: Math.min(draft.checkInLength - 1, draft.checkInGoalDays + 1) })}
                style={(state) => [styles.stepperBtn, webFocusRing(pressableFocused(state))]}
              >
                <Text style={styles.stepperGlyph}>+</Text>
              </Pressable>
            </View>
          )}
          <FieldLabel label={challengesCopy["CI-05"]} />
          <View style={styles.tiles}>
            <ChoiceTile
              accessibilityLabel={wording.loggedOrTap}
              align="center"
              label={wording.loggedOrTap}
              onPress={() => set({ allowManual: true })}
              selected={draft.allowManual}
              style={styles.unitTile}
            />
            <ChoiceTile
              accessibilityLabel={wording.loggedOnly}
              align="center"
              label={wording.loggedOnly}
              onPress={() => set({ allowManual: false })}
              selected={!draft.allowManual}
              style={styles.unitTile}
            />
          </View>
        </>
      ) : (
        <>
      <FieldLabel label={competitionsCopy["FRM-02"]} />
      <View style={styles.tiles}>
        {competitionTypeTiles.map((tile) => (
          <ChoiceTile
            accessibilityLabel={tile.label}
            key={tile.value}
            label={tile.label}
            onPress={() => set({ metric: tile.value })}
            selected={draft.metric === tile.value}
            style={styles.tile}
          />
        ))}
      </View>
      {showsSportField(draft.metric) ? (
        <>
          <FieldLabel label={sportFieldOptional(draft.metric) ? competitionsCopy["FRM-05"] : competitionsCopy["FRM-04"]} />
          <View style={styles.tiles}>
            {(draft.metric === "workout_count" ? competitionWorkoutSports : competitionDistanceSports).map((tile) => (
              <ChoiceTile
                accessibilityLabel={tile.label}
                key={tile.label}
                label={tile.label}
                onPress={() => set({ sportFilter: tile.value })}
                selected={draft.sportFilter === tile.value}
                style={styles.tile}
              />
            ))}
          </View>
        </>
      ) : null}
      {showsUnitField(draft.metric) ? (
        <>
          <FieldLabel label={competitionsCopy["FRM-08"]} />
          <View style={styles.tiles}>
            {competitionUnitTiles.map((tile) => (
              <ChoiceTile
                accessibilityLabel={tile.label}
                key={tile.value}
                label={tile.label}
                onPress={() => set({ displayUnit: tile.value })}
                selected={draft.displayUnit === tile.value}
                style={styles.unitTile}
              />
            ))}
          </View>
        </>
      ) : null}
      <FieldLabel label={competitionsCopy["FRM-10"]} />
      <View style={styles.tiles}>
        {competitionWindowTiles.map((tile) => (
          <ChoiceTile
            accessibilityLabel={tile.label}
            key={tile.value}
            label={tile.label}
            onPress={() => set({ window: tile.value })}
            selected={draft.window === tile.value}
            style={styles.tile}
          />
        ))}
      </View>
      {showsCustomEnds(draft.window) ? (
        <>
          <DateRow
            label={competitionsCopy["FRM-14"]}
            onPress={() => setCalendar("ends")}
            value={formatEndsValue(draft.endsAt, timeZone, zone)}
          />
          <Text style={styles.hint}>{competitionsCopy["FRM-15"]}</Text>
        </>
      ) : null}
      {showsDailyMinimum(draft.metric) ? (
        <NumberField
          hint={dailyMinimumLabel(draft.minMinutesPerDay)}
          label={competitionsCopy["FRM-17"]}
          onChangeText={(value) => {
            const parsed = value.trim() ? Number(value) : null;
            set({ minMinutesPerDay: parsed && parsed > 0 ? Math.floor(parsed) : null });
          }}
          optional
          placeholder={competitionsCopy["FRM-18"]}
          value={draft.minMinutesPerDay == null ? "" : String(draft.minMinutesPerDay)}
        />
      ) : null}
        </>
      )}
      <DateRow
        label={competitionsCopy["FRM-12"]}
        onPress={() => setCalendar("starts")}
        value={formatStartsValue(draft.startsAt, now, timeZone, zone)}
      />
      <TextField
        label={competitionsCopy["FRM-16"]}
        maxLength={60}
        onChangeText={(value) => set({ title: value, titleDirty: true })}
        value={draft.title}
      />
      {compactCustom ? (
        <Text style={styles.oneLine}>{`${rule} · ${joinHelper}`}</Text>
      ) : null}
    </View>
  );

  const preview = (
    <Card style={styles.previewCard}>
      <Text style={styles.previewTitle}>{draft.title}</Text>
      <Text style={styles.previewRule}>{rule}</Text>
      <Text style={styles.previewHelper}>{joinHelper}</Text>
    </Card>
  );

  const notice = noticeBody ? <CompetitionsNotice body={noticeBody} /> : null;
  const submit = (
    <Button
      accessibilityLabel={submitDisabled && noticeKind.kind === "cap" ? competitionsCopy["VO-24"] : submitLabel}
      disabled={submitDisabled}
      loading={saving}
      onPress={onSubmit}
      variant="compact-primary"
    >
      {submitLabel}
    </Button>
  );

  const calendarMax = calendar === "ends"
    ? maxCustomEndDate(draft.startsAt, timeZone)
    : new Date(now.getFullYear() + 2, 11, 31);
  const calendarMin = calendar === "starts"
    ? calendarDateForZonedDay(minCompetitionStart(now, timeZone), timeZone)
    : calendarDateForZonedDay(draft.startsAt, timeZone);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        setFrameWidth((current) => (current === next ? current : next));
      }}
      style={styles.root}
    >
      <View style={[styles.closeRow, { paddingTop: insets.top + spacing.sm, paddingLeft: twoPane ? 0 : insets.left + spacing.xl }]}>
        <RoundIconButton accessibilityLabel={competitionsCopy["VO-N01"]} kind="close" onPress={onClose} />
      </View>
      {twoPane ? (
        <TwoPane
          keyboardShouldPersistTaps="handled"
          left={(
            <ScrollView {...keyboardScrollProps(Platform.OS)} contentContainerStyle={styles.paneFields}>
              <Text style={styles.title}>{competitionsCopy["FRM-01"]}</Text>
              {fields}
            </ScrollView>
          )}
          right={(
            <View style={styles.previewPane}>
              <Text accessibilityRole="header" style={styles.previewEyebrow}>{competitionsCopy["FRM-19"]}</Text>
              <ScrollView {...keyboardScrollProps(Platform.OS)} style={styles.flex}>{preview}</ScrollView>
              <View style={[styles.footer, { paddingBottom: footerBottom }]}>
                {error ? <Text style={styles.error}>{error}</Text> : null}
                {notice}
                {submit}
              </View>
            </View>
          )}
          scrollableLeft={false}
          scrollableRight={false}
        />
      ) : (
        <View style={[styles.compact, { paddingLeft: insets.left + spacing.xl, paddingRight: insets.right + spacing.xl }]}>
          <ScrollView {...keyboardScrollProps(Platform.OS)} contentContainerStyle={styles.paneFields} style={styles.flex}>
            <Text style={styles.title}>{competitionsCopy["FRM-01"]}</Text>
            {fields}
            {compactCustom ? null : preview}
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: footerBottom }]}>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {notice}
            {submit}
          </View>
        </View>
      )}
      <Dialog onDismiss={() => setCalendar(null)} visible={calendar != null}>
        {calendar ? (
          <BrandCalendar
            initialDate={calendar === "starts" ? draft.startsAt : draft.endsAt}
            maximumDate={calendarMax}
            minimumDate={calendarMin}
            onChange={(value) => {
              if (calendar === "starts") {
                set({ startsAt: startDateFromCalendarValue(value, timeZone), startsDirty: true });
              } else {
                const next = endDateFromCalendarValue(value, timeZone);
                if (next.getTime() >= draft.startsAt.getTime()) set({ endsAt: next });
              }
              setCalendar(null);
            }}
            value={calendar === "starts" ? draft.startsAt : draft.endsAt}
          />
        ) : null}
      </Dialog>
    </KeyboardAvoidingView>
  );
}

function noticeText(
  notice: ReturnType<typeof competitionFormNotice>,
  ownerFirstName: string,
  draft: CompetitionFormDraft,
) {
  if (notice.kind === "pending") return pendingLimitNotice();
  if (notice.kind === "week") return weekLimitNotice(notice.day);
  if (notice.kind === "cap") return competitionsCopy["FRM-35"];
  if (notice.kind === "owner") {
    if (draft.kind === "checkin") {
      return interpolateCompetitionCopy(challengesCopy["CI-12"], {
        nouns: checkInWording(draft.checkInActivity).nouns,
      });
    }
    return competitionsCopy["FRM-24"];
  }
  return interpolateCompetitionCopy(competitionsCopy["FRM-25"], { owner: ownerFirstName });
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, flex: 1 },
  closeRow: { paddingBottom: spacing.sm, paddingRight: spacing.xl },
  compact: { flex: 1 },
  flex: { flex: 1 },
  title: { color: colors.ink, ...type.display },
  fields: { gap: spacing.md, paddingBottom: spacing.xl },
  paneFields: { gap: spacing.lg, paddingBottom: spacing.xxl, paddingHorizontal: spacing.xl },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tile: { minWidth: "30%", flexGrow: 1 },
  unitTile: { flex: 1 },
  hint: { color: colors.muted, ...type.label },
  oneLine: { color: colors.muted, ...type.bodySmall },
  previewCard: { gap: spacing.xs },
  previewTitle: { color: colors.ink, ...checkInType.previewTitle },
  previewRule: { color: colors.muted, ...type.bodySmall },
  previewHelper: { color: colors.muted, ...type.bodySmall },
  kindLabelRow: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between" },
  kindHelper: { color: colors.muted, flex: 1, marginLeft: spacing.sm, textAlign: "right", ...type.bodySmall },
  kindStack: { gap: spacing.sm },
  kindTile: { width: "100%" },
  stepper: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    height: size.control,
    paddingLeft: spacing.md,
  },
  stepperLabel: { color: colors.ink, flex: 1, ...type.bodySmall, fontFamily: fonts.bold },
  stepperBtn: {
    alignItems: "center",
    backgroundColor: colors.brandTint,
    height: size.hit,
    justifyContent: "center",
    width: size.hit,
  },
  stepperGlyph: { color: colors.brandPressed, ...type.title, fontFamily: fonts.bold },
  previewPane: { flex: 1, paddingHorizontal: spacing.xl },
  previewEyebrow: {
    color: colors.brandPressed,
    fontFamily: fonts.bold,
    fontSize: type.calendarWeekday.fontSize,
    lineHeight: type.calendarWeekday.lineHeight,
    marginBottom: spacing.md,
  },
  footer: { gap: spacing.md, paddingTop: spacing.md },
  error: { color: colors.danger, ...type.bodySmall },
  pending: { minHeight: size.hit },
});
