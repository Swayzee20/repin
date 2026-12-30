import { Stack } from "expo-router";
import { useMemo } from "react";
import { Platform } from "react-native";

import { useAuthSession } from "../lib/use-auth-session";
import { useMainTabs } from "./main-tabs-context";
import { RoundIconButton } from "./primitives";
import { tabRootChrome } from "./tab-root-header";
import { colors } from "./theme";
import { useStripState } from "./vertical-bar-edge";

export default function TabRootStack({
  includeCommunityPushedScreens = false,
}: {
  includeCommunityPushedScreens?: boolean;
} = {}) {
  const strip = useStripState();
  const { session } = useAuthSession();
  const { selectedGroupId, toggleWorkoutChooser } = useMainTabs();
  const chrome = tabRootChrome(strip, {
    hasSelectedGroup: Boolean(selectedGroupId),
    hasSession: Boolean(session),
    platform: Platform.OS,
  });
  const screenOptions = useMemo(() => ({
    contentStyle: { backgroundColor: colors.background },
    headerBackVisible: false,
    headerShadowVisible: false,
    headerShown: chrome.headerShown,
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.brand,
    title: "",
  }), [chrome.headerShown]);

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen
        name="index"
        options={{
          headerRight: chrome.control === "header-button"
            ? () => (
              <RoundIconButton
                accessibilityLabel="Log a workout"
                kind="plus"
                onPress={toggleWorkoutChooser}
              />
            )
            : undefined,
          headerShown: chrome.headerShown,
          title: "",
        }}
      >
        {chrome.control === "toolbar" ? (
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button
              accessibilityLabel="Log a workout"
              icon="plus"
              onPress={toggleWorkoutChooser}
              tintColor={colors.brand}
              variant="prominent"
            >
              Log a workout
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        ) : null}
      </Stack.Screen>
      {includeCommunityPushedScreens ? (
        <>
          <Stack.Screen name="highlights" options={{ headerShown: chrome.headerShown, title: "Highlights" }} />
          <Stack.Screen name="activity" options={{ headerShown: chrome.headerShown, title: "Activity" }} />
          <Stack.Screen name="competitions" options={{ headerShown: chrome.headerShown }} />
        </>
      ) : null}
    </Stack>
  );
}
