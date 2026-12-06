import type { CompetitionListResponse, CompetitionSummary } from "@repin/types";
import {
  competitionsCopy,
  competitionsDetailCopy,
  emptyCompetitionsAction,
  emptyCompetitionsBody,
} from "@repin/validation";
import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  listRowAccessibility,
  listRowSubtitle,
  listViewerRole,
  ownerFirstNameFromList,
  visibleListSections,
  type CompetitionListSectionKey,
} from "../../lib/competitions-detail-state";
import { Button, Card, StateCard } from "../components";
import { pressableFocused, webFocusRing } from "../focus-ring";
import { StaleBanner } from "../home";
import { Chevron } from "../icons";
import { ScrollAnchor } from "../scroll-anchor";
import {
  groupedRowClip,
  groupedRowClipStyle,
  selectedRowHighlightStyle,
} from "../community-feed-layout";
import { colors, fonts, size, spacing, type } from "../theme";

export function CompetitionsList({
  list,
  now,
  onNew,
  onOpen,
  onRetry,
  selectedId,
  staleAt,
  state,
}: {
  list: CompetitionListResponse | null;
  now: Date;
  onNew: () => void;
  onOpen: (row: CompetitionSummary, section: CompetitionListSectionKey) => void;
  onRetry: () => void;
  selectedId?: string | null;
  staleAt: string | null;
  state: "loading" | "error" | "ready";
}) {
  if (state === "loading" && !list) return <CompetitionsListSkeleton />;
  if (state === "error" && !list) {
    return (
      <StateCard
        actionLabel={competitionsCopy["ST-07"]}
        message={competitionsCopy["ST-06"]}
        onAction={onRetry}
        title={competitionsCopy["ST-05"]}
      />
    );
  }
  const data = list ?? {
    cancelled: [],
    ended: [],
    live: [],
    myRequests: [],
    requests: [],
    starting: [],
  };
  const role = listViewerRole(data);
  const sections = visibleListSections(data, role);
  const empty = sections.length === 0;
  const ownerFirstName = ownerFirstNameFromList(data);

  return (
    <View style={styles.stack}>
      {staleAt ? <StaleBanner onRetry={onRetry} time={staleAt} /> : null}
      <Button
        accessibilityLabel={competitionsCopy["LST-02"]}
        onPress={onNew}
        variant="compact-primary"
      >
        {competitionsCopy["LST-02"]}
      </Button>
      {empty ? (
        <View style={styles.empty}>
          <Text style={styles.emptyBody}>{emptyCompetitionsBody(role === "owner" ? "owner" : "member", ownerFirstName)}</Text>
          <Button onPress={onNew} variant="compact-primary">
            {emptyCompetitionsAction(role === "owner" ? "owner" : "member")}
          </Button>
        </View>
      ) : sections.map((section) => (
        <ScrollAnchor id={section.key} key={section.key}>
          <Text accessibilityRole="header" style={styles.eyebrow}>
            {section.key === "requests" ? competitionsCopy["LST-03"]
              : section.key === "myRequests" ? competitionsCopy["LST-04"]
                : section.key === "live" ? competitionsCopy["LST-05"]
                  : section.key === "starting" ? competitionsCopy["LST-06"]
                    : section.key === "ended" ? competitionsCopy["LST-07"]
                      : competitionsDetailCopy["ADD-11"]}
          </Text>
          <Card style={styles.sectionCard}>
            {section.rows.map((row, index) => (
              <CompetitionListRow
                clip={groupedRowClip(index, section.rows.length)}
                divider={index > 0}
                key={`${section.key}:${row.id}`}
                now={now}
                onPress={() => onOpen(row, section.key)}
                row={row}
                section={section.key}
                selected={row.id === selectedId}
              />
            ))}
          </Card>
        </ScrollAnchor>
      ))}
    </View>
  );
}

function CompetitionListRow({
  clip,
  divider,
  now,
  onPress,
  row,
  section,
  selected,
}: {
  clip: ReturnType<typeof groupedRowClip>;
  divider: boolean;
  now: Date;
  onPress: () => void;
  row: CompetitionSummary;
  section: CompetitionListSectionKey;
  selected: boolean;
}) {
  const subtitle = listRowSubtitle(row, now, section);
  return (
    <Pressable
      accessibilityLabel={listRowAccessibility(row.title, subtitle)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={(state) => [
        styles.row,
        groupedRowClipStyle(clip),
        divider && styles.rowDivider,
        (state.pressed || selected) && styles.rowSelected,
        webFocusRing(pressableFocused(state)),
      ]}
    >
      <View style={styles.rowCopy}>
        <Text numberOfLines={1} style={[styles.rowTitle, (selected) && styles.rowSelectedType]}>{row.title}</Text>
        <Text numberOfLines={1} style={styles.rowSubtitle}>{subtitle}</Text>
      </View>
      <Chevron color={selected ? colors.brandPressed : colors.muted} />
    </Pressable>
  );
}

export function CompetitionsListSkeleton() {
  return (
    <View style={styles.stack}>
      <View style={styles.skelButton} />
      <View style={styles.skelEyebrow} />
      <Card style={styles.sectionCard}>
        <View style={styles.skelRow} />
        <View style={[styles.skelRow, styles.rowDivider]} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  eyebrow: {
    color: colors.brandPressed,
    fontFamily: fonts.bold,
    fontSize: type.calendarWeekday.fontSize,
    lineHeight: type.calendarWeekday.lineHeight,
    marginBottom: spacing.sm,
  },
  sectionCard: { overflow: "hidden", padding: 0 },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: size.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowDivider: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowSelected: selectedRowHighlightStyle(),
  rowCopy: { flex: 1, minWidth: 0 },
  rowTitle: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
  rowSelectedType: { color: colors.brandPressed },
  rowSubtitle: {
    color: colors.muted,
    fontFamily: fonts.medium,
    fontSize: type.micro.fontSize,
    lineHeight: type.micro.lineHeight,
  },
  empty: { gap: spacing.md, paddingVertical: spacing.lg },
  emptyBody: { color: colors.inkSoft, ...type.bodySmall },
  skelButton: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: size.hit,
    height: size.hit,
  },
  skelEyebrow: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: spacing.xs,
    height: type.calendarWeekday.lineHeight,
    width: "30%",
  },
  skelRow: {
    backgroundColor: colors.surfaceMuted,
    height: size.primary,
  },
});
