import { Stack } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

import { launchTrace } from "../lib/launch-trace";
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

  useEffect(() => {
    launchTrace.recordMount("TabRootStack");
  }, []);

  useEffect(() => {
    launchTrace.recordStrip(strip.status, strip.edge);
    launchTrace.recordChrome(chrome.headerShown, chrome.control);
    launchTrace.recordGroup(Boolean(selectedGroupId));
  }, [chrome.control, chrome.headerShown, selectedGroupId, strip.edge, strip.status]);

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.background },
        headerBackVisible: false,
        headerShadowVisible: false,
        headerShown: chrome.headerShown,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.brand,
        title: "",
      }}
    >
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
