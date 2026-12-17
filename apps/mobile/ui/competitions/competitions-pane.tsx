import type { CheckInWhich } from "@repin/types";
import {
  competitionCreatorFirstName,
  competitionOwnerFirstName,
  competitionsCopy,
  competitionsDetailCopy,
  firstNameForToast,
  leaveToast,
} from "@repin/validation";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  checkInActionErrorMessage,
  runCompetitionCheckIn,
  runCompetitionUndoCheckIn,
} from "../../lib/checkin-actions";
import { checkInActivity, isCheckInChallenge } from "../../lib/checkin-state";
import {
  approveCompetition,
  cancelCompetition,
  declineCompetition,
  joinCompetition,
  leaveCompetition,
  removeCompetitionEntry,
  withdrawCompetition,
} from "../../lib/competitions-detail-api";
import { listViewerRole, ownerDisplayNameFromList } from "../../lib/competitions-detail-state";
import { rememberCancelledCompetition } from "../../lib/competitions-flash";
import { competitionsNewHref, navigateAfterCompetitionCancel } from "../../lib/competitions-routes";
import { useCompetitionDetail, useCompetitionsList } from "../../lib/use-competitions";
import { Dialog } from "../dialog";
import { keyboardScrollProps } from "../keyboard";
import { TwoPane, tabScreenTopStyle, useLayoutMode } from "../layout";
import { Menu, MenuItem } from "../menu";
import { RoundIconButton } from "../primitives";
import { pushedNativeHeaderEnabled, pushedShowsRoundBack } from "../pushed-header";
import { colors, size, spacing, type } from "../theme";
import { WorkoutDetailModal } from "../workout-detail-modal";
import type { CompetitionsConfirmState } from "./confirms";
import { CompetitionDetailPlaceholder, CompetitionDetailView } from "./detail";
import { CompetitionsList } from "./list";
import { CompetitionsToast } from "./toast";

export function CompetitionsPane({
  detail,
  focusSection,
  list,
  onBack,
  selected,
}: {
  detail: ReactNode;
  focusSection?: string | null;
  list: ReactNode;
  onBack: () => void;
  selected: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { mode } = useLayoutMode();
  const header = (
    <View style={styles.header}>
      {(mode === "twoPane" || pushedShowsRoundBack(Platform.OS)) ? (
        <RoundIconButton accessibilityLabel={competitionsCopy["VO-N02"]} kind="back" onPress={onBack} />
      ) : null}
      {mode === "twoPane" || pushedShowsRoundBack(Platform.OS) || !pushedNativeHeaderEnabled(Platform.OS) ? (
        <Text style={styles.title}>{competitionsCopy["LST-01"]}</Text>
      ) : null}
    </View>
  );

  if (mode !== "twoPane") {
    return (
      <View style={[styles.root, tabScreenTopStyle(insets.top)]}>
        {header}
        <ScrollView {...keyboardScrollProps(Platform.OS)} contentContainerStyle={styles.scroll}>
          {list}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.root, tabScreenTopStyle(insets.top)]}>
      <TwoPane
        fallback="hide-right"
        keyboardShouldPersistTaps="handled"
        leftAnchorKey={focusSection === "requests" ? "requests" : undefined}
        left={(
          <View style={styles.pane}>
            {header}
            {list}
          </View>
        )}
        right={(
          <ScrollView {...keyboardScrollProps(Platform.OS)} contentContainerStyle={styles.scroll}>
            {selected ? detail : detail}
          </ScrollView>
        )}
        scrollableLeft
        scrollableRight={false}
      />
    </View>
  );
}

export function CompetitionsCommunityHost({
  competitionId,
  groupId,
  onBack,
  section,
}: {
  competitionId: string | null;
  groupId: string;
  onBack: () => void;
  section?: string | null;
}) {
  const router = useRouter();
  const { list, load, staleAt, state } = useCompetitionsList(groupId);
  const { detail, error, load: loadDetail, notFound, pending, setDetail, setPending } = useCompetitionDetail(
    groupId,
    competitionId,
  );
  const [confirm, setConfirm] = useState<CompetitionsConfirmState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [removeUser, setRemoveUser] = useState<{ id: string; name: string } | null>(null);
  const [viewWorkoutId, setViewWorkoutId] = useState<string | null>(null);
  const now = new Date();
  const ownerFirstName = competitionOwnerFirstName(
    detail?.ownerDisplayName ?? ownerDisplayNameFromList(list),
  );
  const crewName = "your crew";
  const viewerTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const runConfirm = async () => {
    if (!detail || !confirm) return;
    setPending(true);
    try {
      if (confirm.kind === "leave") {
        const next = await leaveCompetition({ competitionId: detail.id, groupId });
        setDetail(next);
        setToast(leaveToast(next.title));
      } else if (confirm.kind === "decline") {
        const next = await declineCompetition({ competitionId: detail.id, groupId });
        setDetail(next);
        setToast(competitionsDetailCopy["TST-02"]);
      } else if (confirm.kind === "withdraw") {
        await withdrawCompetition({ competitionId: detail.id, groupId });
        setToast(competitionsDetailCopy["TST-03"]);
      } else if (confirm.kind === "cancel") {
        const next = await cancelCompetition({ competitionId: detail.id, groupId });
        rememberCancelledCompetition(groupId, next);
        setToast(competitionsDetailCopy["TST-08"]);
        setConfirm(null);
        setRemoveUser(null);
        navigateAfterCompetitionCancel(router, { groupId, twoPane: true });
        await load();
        return;
      } else if (confirm.kind === "remove" && removeUser) {
        const next = await removeCompetitionEntry({
          competitionId: detail.id,
          groupId,
          userId: removeUser.id,
        });
        setDetail(next);
        setToast(competitionsDetailCopy["TST-09"]);
      }
      setConfirm(null);
      setRemoveUser(null);
      await load();
    } catch (actionError) {
      setToast(actionError instanceof Error ? actionError.message : competitionsCopy["ST-05"]);
    } finally {
      setPending(false);
    }
  };

  const runCheckIn = async (which: CheckInWhich) => {
    if (!detail) return;
    setPending(true);
    try {
      const next = await runCompetitionCheckIn({
        competitionId: detail.id,
        groupId,
        now,
        timeZone: detail.timeZone,
        which,
      });
      setDetail(next.detail);
      setToast(next.toast);
      await load();
    } catch (actionError) {
      setToast(checkInActionErrorMessage(actionError));
    } finally {
      setPending(false);
    }
  };

  const runUndoCheckIn = async (which: CheckInWhich) => {
    if (!detail) return;
    setPending(true);
    try {
      const next = await runCompetitionUndoCheckIn({
        competitionId: detail.id,
        groupId,
        which,
      });
      setDetail(next.detail);
      setToast(next.toast);
      await load();
    } catch (actionError) {
      setToast(checkInActionErrorMessage(actionError));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <CompetitionsPane
        focusSection={section}
        detail={competitionId ? (
          <CompetitionDetailView
            confirm={confirm}
            crewName={crewName}
            detail={detail}
            error={error}
            notFound={notFound}
            now={now}
            onApprove={async () => {
              if (!detail) return;
              setPending(true);
              try {
                const next = await approveCompetition({ competitionId: detail.id, groupId });
                setDetail(next);
                setToast(competitionsDetailCopy["TST-01"]);
                await load();
              } catch (actionError) {
                setToast(actionError instanceof Error ? actionError.message : competitionsCopy["ST-05"]);
              } finally {
                setPending(false);
              }
            }}
            onCancelCompetition={() => setConfirm({
              kind: "cancel",
              title: detail?.title ?? "",
              checkIn: Boolean(detail && isCheckInChallenge(detail)),
            })}
            onLogCheckIn={() => {
              if (!detail) return;
              const activity = checkInActivity(detail);
              const query = activity === "any" ? "" : `?workoutType=${activity}`;
              router.push(`/groups/${groupId}/log-workout${query}`);
            }}
            onManualCheckIn={(which) => void runCheckIn(which)}
            onUndoCheckIn={(which) => void runUndoCheckIn(which)}
            onViewCheckInWorkout={(workoutId) => setViewWorkoutId(workoutId)}
            onConfirm={() => void runConfirm()}
            onDecline={() => setConfirm({ kind: "decline", name: competitionCreatorFirstName(detail?.createdByDisplayName) })}
            onDismissConfirm={() => setConfirm(null)}
            onEdit={() => {
              if (!competitionId) return;
              router.push(competitionsNewHref({ editId: competitionId, groupId }));
            }}
            onJoin={async () => {
              if (!detail) return;
              setPending(true);
              try {
                const next = await joinCompetition({ competitionId: detail.id, groupId });
                setDetail(next);
                setToast(competitionsDetailCopy["TST-04"]);
                await load();
              } catch (actionError) {
                setToast(actionError instanceof Error ? actionError.message : competitionsCopy["ST-05"]);
              } finally {
                setPending(false);
              }
            }}
            onLeave={() => setConfirm({ kind: "leave", title: detail?.title ?? "" })}
            onRemove={(row) => setRemoveUser({ id: row.userId, name: firstNameForToast(row.displayName) })}
            onRetry={() => void loadDetail()}
            onWithdraw={() => setConfirm({ kind: "withdraw" })}
            ownerFirstName={ownerFirstName}
            pending={pending}
            staleAt={null}
            viewerTimeZone={viewerTimeZone}
          />
        ) : (
          <CompetitionDetailPlaceholder />
        )}
        list={(
          <CompetitionsList
            list={list}
            now={now}
            onNew={() => router.push(competitionsNewHref({
              groupId,
              ownerName: ownerDisplayNameFromList(list),
              role: list && listViewerRole(list) === "owner" ? "owner" : "member",
            }))}
            onOpen={(row) => {
              router.setParams({ competitionId: row.id, pane: "competitions", post: "" });
            }}
            onRetry={() => void load()}
            selectedId={competitionId}
            staleAt={staleAt}
            state={state}
          />
        )}
        onBack={onBack}
        selected={Boolean(competitionId)}
      />
      <Dialog onDismiss={() => setRemoveUser(null)} visible={removeUser != null}>
        {removeUser ? (
          <Menu>
            <MenuItem
              accessibilityLabel={competitionsDetailCopy["VO-17"]}
              label={competitionsDetailCopy["ADD-02"]}
              onPress={() => {
                setConfirm({ kind: "remove", name: removeUser.name, title: detail?.title ?? "" });
                setRemoveUser(null);
              }}
            />
          </Menu>
        ) : null}
      </Dialog>
      <CompetitionsToast message={toast ?? ""} onClear={() => setToast(null)} visible={Boolean(toast)} />
      <WorkoutDetailModal
        groupId={groupId}
        onDismiss={() => setViewWorkoutId(null)}
        sessionId={viewWorkoutId}
        visible={Boolean(viewWorkoutId)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, flex: 1 },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: size.hit,
    paddingBottom: spacing.sm,
  },
  title: { color: colors.ink, flex: 1, ...type.screenTitle },
  pane: { gap: spacing.md, paddingBottom: spacing.xxl },
  scroll: { gap: spacing.md, paddingBottom: spacing.xxl },
});
