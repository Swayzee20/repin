import type { CheckInWhich } from "@repin/types";
import {
  competitionCreatorFirstName,
  competitionOwnerFirstName,
  competitionsCopy,
  competitionsDetailCopy,
  firstNameForToast,
  leaveToast,
} from "@repin/validation";
import { Stack, useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  checkInActionErrorMessage,
  runCompetitionCheckIn,
  runCompetitionUndoCheckIn,
} from "../../../../lib/checkin-actions";
import { checkInActivity, isCheckInChallenge } from "../../../../lib/checkin-state";
import { communityContextOpensPushed } from "../../../../lib/community-revamp-layout";
import { appRedirectGuard } from "../../../../lib/redirect-guard";
import { readCommunityPostParam } from "../../../../lib/community-selection";
import {
  approveCompetition,
  cancelCompetition,
  declineCompetition,
  joinCompetition,
  leaveCompetition,
  removeCompetitionEntry,
  withdrawCompetition,
} from "../../../../lib/competitions-detail-api";
import { rememberCancelledCompetition, setCompetitionsFlash } from "../../../../lib/competitions-flash";
import {
  competitionsCommunityParams,
  competitionsNewHref,
  navigateAfterCompetitionCancel,
} from "../../../../lib/competitions-routes";
import { useCompetitionDetail } from "../../../../lib/use-competitions";
import type { CompetitionsConfirmState } from "../../../../ui/competitions/confirms";
import { CompetitionDetailView } from "../../../../ui/competitions/detail";
import { CompetitionsToast } from "../../../../ui/competitions/toast";
import { Dialog } from "../../../../ui/dialog";
import { keyboardScrollProps } from "../../../../ui/keyboard";
import { tabScreenTopStyle, useLayoutMode, WideColumn } from "../../../../ui/layout";
import { useMainTabs } from "../../../../ui/main-tabs-context";
import { Menu, MenuItem } from "../../../../ui/menu";
import { RoundIconButton } from "../../../../ui/primitives";
import {
  pushedHeaderScreenOptions,
  pushedNativeHeaderEnabled,
  pushedShowsRoundBack,
  titledPushedHeaderClearance,
} from "../../../../ui/pushed-header";
import { colors, spacing, type } from "../../../../ui/theme";
import { useStripState } from "../../../../ui/vertical-bar-edge";
import { WorkoutDetailModal } from "../../../../ui/workout-detail-modal";

export default function CompetitionDetailRoute() {
  const router = useRouter();
  const pathname = usePathname();
  const { mode } = useLayoutMode();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    competitionId?: string | string[];
    groupId?: string | string[];
  }>();
  const { selectedGroupId } = useMainTabs();
  const groupId = readCommunityPostParam(params.groupId) ?? selectedGroupId;
  const competitionId = readCommunityPostParam(params.competitionId);
  const nativeHeader = pushedNativeHeaderEnabled(Platform.OS);
  const strip = useStripState();
  const headerHeight = useHeaderHeight();
  const headerClearance = titledPushedHeaderClearance({
    headerHeight,
    platform: Platform.OS,
    safeTop: insets.top,
    strip,
  });
  const { detail, error, load, notFound, pending, setDetail, setPending } = useCompetitionDetail(
    groupId,
    competitionId,
  );
  const [confirm, setConfirm] = useState<CompetitionsConfirmState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [removeUser, setRemoveUser] = useState<{ id: string; name: string } | null>(null);
  const [viewWorkoutId, setViewWorkoutId] = useState<string | null>(null);
  const now = new Date();
  const ownerFirstName = competitionOwnerFirstName(detail?.ownerDisplayName);
  const crewName = "your crew";
  const viewerTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    if (communityContextOpensPushed(mode)) return;
    if (appRedirectGuard.allow(pathname, "/community") !== "go") return;
    router.replace({
      pathname: "/community",
      params: competitionsCommunityParams({
        competitionId,
        groupId: groupId ?? "",
      }),
    });
  }, [competitionId, groupId, mode, pathname, router]);

  if (!communityContextOpensPushed(mode)) return null;

  const runConfirm = async () => {
    if (!groupId || !detail || !confirm) return;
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
        router.back();
      } else if (confirm.kind === "cancel") {
        const next = await cancelCompetition({ competitionId: detail.id, groupId });
        rememberCancelledCompetition(groupId, next);
        setCompetitionsFlash(competitionsDetailCopy["TST-08"]);
        setConfirm(null);
        setRemoveUser(null);
        navigateAfterCompetitionCancel(router, { groupId, twoPane: false });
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
    } catch (actionError) {
      setToast(actionError instanceof Error ? actionError.message : competitionsCopy["ST-05"]);
    } finally {
      setPending(false);
    }
  };

  const runCheckIn = async (which: CheckInWhich) => {
    if (!groupId || !detail) return;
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
    } catch (actionError) {
      setToast(checkInActionErrorMessage(actionError));
    } finally {
      setPending(false);
    }
  };

  const runUndoCheckIn = async (which: CheckInWhich) => {
    if (!groupId || !detail) return;
    setPending(true);
    try {
      const next = await runCompetitionUndoCheckIn({
        competitionId: detail.id,
        groupId,
        which,
      });
      setDetail(next.detail);
      setToast(next.toast);
    } catch (actionError) {
      setToast(checkInActionErrorMessage(actionError));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      {nativeHeader ? (
        <Stack.Screen
          options={{
            ...pushedHeaderScreenOptions(),
            headerTitle: detail?.title ?? competitionsDetailCopy["DET-01"],
            title: detail?.title ?? competitionsDetailCopy["DET-01"],
          }}
        />
      ) : null}
      <View style={[styles.root, tabScreenTopStyle(insets.top)]}>
        <SafeAreaView edges={["left", "right", "bottom"]} style={styles.flex}>
          <View style={headerClearance > 0 ? [styles.flex, { paddingTop: headerClearance }] : styles.flex}>
          <WideColumn fill>
            <View style={styles.header}>
              {pushedShowsRoundBack(Platform.OS) ? (
                <RoundIconButton
                  accessibilityLabel={competitionsCopy["VO-N02"]}
                  kind="back"
                  onPress={() => router.back()}
                />
              ) : null}
              {pushedShowsRoundBack(Platform.OS) || !nativeHeader ? (
                <Text numberOfLines={1} style={styles.title}>
                  {detail?.title ?? competitionsDetailCopy["DET-01"]}
                </Text>
              ) : null}
            </View>
            <ScrollView {...keyboardScrollProps(Platform.OS)} contentContainerStyle={styles.scroll} style={styles.flex}>
              <CompetitionDetailView
                confirm={confirm}
                crewName={crewName}
                detail={detail}
                error={error}
                notFound={notFound}
                now={now}
                onApprove={async () => {
                  if (!groupId || !detail) return;
                  setPending(true);
                  try {
                    const next = await approveCompetition({ competitionId: detail.id, groupId });
                    setDetail(next);
                    setToast(competitionsDetailCopy["TST-01"]);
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
                  if (!groupId || !detail) return;
                  const activity = checkInActivity(detail);
                  const query = activity === "any" ? "" : `?workoutType=${activity}`;
                  router.push(`/groups/${groupId}/log-workout${query}`);
                }}
                onManualCheckIn={(which) => void runCheckIn(which)}
                onUndoCheckIn={(which) => void runUndoCheckIn(which)}
                onViewCheckInWorkout={(workoutId) => setViewWorkoutId(workoutId)}
                onConfirm={() => void runConfirm()}
                onDecline={() => setConfirm({
                  kind: "decline",
                  name: competitionCreatorFirstName(detail?.createdByDisplayName),
                })}
                onDismissConfirm={() => setConfirm(null)}
                onEdit={() => {
                  if (!groupId || !competitionId) return;
                  router.push(competitionsNewHref({ editId: competitionId, groupId }));
                }}
                onJoin={async () => {
                  if (!groupId || !detail) return;
                  setPending(true);
                  try {
                    const next = await joinCompetition({ competitionId: detail.id, groupId });
                    setDetail(next);
                    setToast(competitionsDetailCopy["TST-04"]);
                  } catch (actionError) {
                    setToast(actionError instanceof Error ? actionError.message : competitionsCopy["ST-05"]);
                  } finally {
                    setPending(false);
                  }
                }}
                onLeave={() => setConfirm({ kind: "leave", title: detail?.title ?? "" })}
                onRemove={(row) => setRemoveUser({ id: row.userId, name: firstNameForToast(row.displayName) })}
                onRetry={() => void load()}
                onWithdraw={() => setConfirm({ kind: "withdraw" })}
                ownerFirstName={ownerFirstName}
                pending={pending}
                staleAt={null}
                viewerTimeZone={viewerTimeZone}
              />
            </ScrollView>
          </WideColumn>
          </View>
        </SafeAreaView>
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
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, flex: 1 },
  flex: { flex: 1 },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  title: { color: colors.ink, flex: 1, ...type.screenTitle },
  scroll: { paddingBottom: spacing.xxl, paddingHorizontal: spacing.xl },
});
