import { competitionsCopy } from "@repin/validation";
import { Stack, useFocusEffect, useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { communityContextOpensPushed } from "../../../../lib/community-revamp-layout";
import { readCommunityPostParam } from "../../../../lib/community-selection";
import { consumeCompetitionsFlash } from "../../../../lib/competitions-flash";
import { appRedirectGuard } from "../../../../lib/redirect-guard";
import { listViewerRole, ownerDisplayNameFromList } from "../../../../lib/competitions-detail-state";
import {
  competitionsCommunityParams,
  competitionsDetailHref,
  competitionsNewHref,
} from "../../../../lib/competitions-routes";
import { useCompetitionsList } from "../../../../lib/use-competitions";
import { CompetitionsList } from "../../../../ui/competitions/list";
import { CompetitionsToast } from "../../../../ui/competitions/toast";
import { keyboardScrollProps } from "../../../../ui/keyboard";
import { tabScreenTopStyle, useLayoutMode, WideColumn } from "../../../../ui/layout";
import { useMainTabs } from "../../../../ui/main-tabs-context";
import { RoundIconButton } from "../../../../ui/primitives";
import {
  pushedHeaderScreenOptions,
  pushedNativeHeaderEnabled,
  pushedShowsRoundBack,
  titledPushedHeaderClearance,
} from "../../../../ui/pushed-header";
import { colors, spacing, type } from "../../../../ui/theme";
import { useStripState } from "../../../../ui/vertical-bar-edge";

export default function CompetitionsListRoute() {
  const router = useRouter();
  const pathname = usePathname();
  const { mode } = useLayoutMode();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    section?: string | string[];
  }>();
  const { selectedGroupId } = useMainTabs();
  const groupId = readCommunityPostParam(params.groupId) ?? selectedGroupId;
  const section = readCommunityPostParam(params.section);
  const nativeHeader = pushedNativeHeaderEnabled(Platform.OS);
  const strip = useStripState();
  const headerHeight = useHeaderHeight();
  const headerClearance = titledPushedHeaderClearance({
    headerHeight,
    platform: Platform.OS,
    safeTop: insets.top,
    strip,
  });
  const { list, load, staleAt, state } = useCompetitionsList(groupId);
  const now = new Date();
  const [toast, setToast] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    const flash = consumeCompetitionsFlash();
    if (flash) setToast(flash);
  }, []));

  useEffect(() => {
    if (communityContextOpensPushed(mode)) return;
    if (appRedirectGuard.allow(pathname, "/community") !== "go") return;
    router.replace({
      pathname: "/community",
      params: competitionsCommunityParams({
        groupId: groupId ?? "",
        section,
      }),
    });
  }, [groupId, mode, pathname, router, section]);

  if (!communityContextOpensPushed(mode)) return null;

  return (
    <>
      {nativeHeader ? (
        <Stack.Screen
          options={{
            ...pushedHeaderScreenOptions(),
            headerTitle: competitionsCopy["LST-01"],
            title: competitionsCopy["LST-01"],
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
                <Text style={styles.title}>{competitionsCopy["LST-01"]}</Text>
              ) : null}
            </View>
            <ScrollView {...keyboardScrollProps(Platform.OS)} contentContainerStyle={styles.scroll} style={styles.flex}>
              <CompetitionsList
                list={list}
                now={now}
                onNew={() => router.push(competitionsNewHref({
                  groupId: groupId ?? "",
                  ownerName: ownerDisplayNameFromList(list),
                  role: list && listViewerRole(list) === "owner" ? "owner" : "member",
                }))}
                onOpen={(row) => {
                  if (!groupId) return;
                  router.push(competitionsDetailHref({ competitionId: row.id, groupId }));
                }}
                onRetry={() => void load()}
                selectedId={null}
                staleAt={staleAt}
                state={state}
              />
            </ScrollView>
          </WideColumn>
          </View>
        </SafeAreaView>
        <CompetitionsToast message={toast ?? ""} onClear={() => setToast(null)} visible={Boolean(toast)} />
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
