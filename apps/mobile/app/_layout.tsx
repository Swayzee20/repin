import { hideSplash } from "../lib/splash-gate";
import { Barlow_400Regular } from "@expo-google-fonts/barlow/400Regular";
import { Barlow_500Medium } from "@expo-google-fonts/barlow/500Medium";
import { Barlow_600SemiBold } from "@expo-google-fonts/barlow/600SemiBold";
import { Barlow_700Bold } from "@expo-google-fonts/barlow/700Bold";
import { BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed/700Bold";
import { Redirect, Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState, type ReactNode } from "react";
import { Platform, StyleSheet } from "react-native";
import { ReservedRegionsProvider } from "../ui/reserved-regions";
import { RootErrorBoundary } from "../ui/root-error-boundary";

import { normalizeInviteRedirect } from "../lib/invite-route";
import { launchTrace } from "../lib/launch-trace";
import { isLayoutPreview } from "../lib/layout-preview";
import { initMobileSentry, wrapRoot } from "../lib/sentry";
import { FONT_GATE_MS, shouldRevealApp } from "../lib/splash-policy";
import { useAuthSession } from "../lib/use-auth-session";
import { KeyboardDoneAccessory } from "../ui/keyboard-done";
import { LaunchTraceHost } from "../ui/launch-trace-host";
import { useLayoutMode } from "../ui/layout";
import { formPresentation } from "../ui/layout-math";
import { MainTabsProvider } from "../ui/main-tabs-context";
import { PushNotificationsHost } from "../ui/push-notifications-host";
import { colors } from "../ui/theme";
import { WorkoutChooserHost } from "../ui/workout-chooser-host";

initMobileSentry();

const brandFonts = {
  BarlowCondensed_700Bold,
  Barlow_400Regular,
  Barlow_500Medium,
  Barlow_600SemiBold,
  Barlow_700Bold,
};

function FontGate({ children }: { children: ReactNode }) {
  const [fontsLoaded, fontError] = useFonts(brandFonts);
  const [timedOut, setTimedOut] = useState(false);
  const showApp = shouldRevealApp({ fontError, fontsLoaded, timedOut });

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), FONT_GATE_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (showApp) hideSplash();
  }, [showApp]);

  useEffect(() => {
    launchTrace.recordMount("FontGate");
  }, []);

  if (!showApp) return null;
  return children;
}

function RootLayout() {
  return (
    <RootErrorBoundary>
      <FontGate>
        <MainTabsProvider>
          <ReservedRegionsProvider style={styles.root}>
            <LaunchTraceHost>
              <PushNotificationsHost>
                <RootStack />
                <SignedOutRedirect />
                <WorkoutChooserHost />
                <KeyboardDoneAccessory />
                <StatusBar style="dark" />
              </PushNotificationsHost>
            </LaunchTraceHost>
          </ReservedRegionsProvider>
        </MainTabsProvider>
      </FontGate>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, flex: 1 },
});

/**
 * Workout forms slide up from the bottom. An unfolded iPhone (iOS, not iPad,
 * two-pane) presents `fullScreenModal` so the preview pane is not clipped by
 * the page sheet. Folded phones, iPhone portrait, iPad, Android, and web stay
 * `modal`. The navigator reads `presentation` when the form is presented;
 * folding or unfolding while it is open does not re-present it. Close stays
 * the top-left X — a full-screen modal has no swipe-down dismiss.
 */
const formModalOptions = {
  animation: "slide_from_bottom",
  contentStyle: { backgroundColor: colors.background },
  headerShown: false,
  presentation: "modal",
} as const;

function RootStack() {
  const { mode } = useLayoutMode();
  const isPad = Platform.OS === "ios" && Platform.isPad;
  const presentation = formPresentation({
    isPad,
    mode,
    os: Platform.OS,
  });

  return (
    <Stack
      screenOptions={{
        animation: "slide_from_right",
        contentStyle: { backgroundColor: colors.background },
        headerShown: false,
      }}
    >
      <Stack.Screen name="groups/[id]/log-workout" options={{ ...formModalOptions, presentation }} />
      <Stack.Screen name="groups/[id]/detailed-workout" options={{ ...formModalOptions, presentation }} />
      <Stack.Screen name="groups/[id]/new-post" options={{ ...formModalOptions, presentation }} />
      <Stack.Screen name="groups/[id]/posts/[postId]/edit" options={{ ...formModalOptions, presentation }} />
      <Stack.Screen name="groups/[id]/workouts/[sessionId]/edit" options={{ ...formModalOptions, presentation }} />
      <Stack.Screen name="goals/new" options={{ ...formModalOptions, presentation }} />
      <Stack.Screen name="goals/[id]/edit" options={{ ...formModalOptions, presentation }} />
      <Stack.Screen name="competitions/new" options={{ ...formModalOptions, presentation }} />
    </Stack>
  );
}

const signedOutTabPaths = new Set(["/", "/community", "/profile"]);

function SignedOutRedirect() {
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ redirect?: string | string[] }>();
  const { ready, session } = useAuthSession();
  useEffect(() => {
    launchTrace.recordMount("SignedOutRedirect");
  }, []);
  if (__DEV__ && isLayoutPreview()) return null;
  if (launchTrace.snapshot().held) return null;
  if (!ready || session || !signedOutTabPaths.has(pathname)) return null;
  const inviteRedirect = normalizeInviteRedirect(params.redirect);
  return (
    <Redirect
      href={inviteRedirect ? { pathname: "/sign-in", params: { redirect: inviteRedirect } } : "/sign-in"}
    />
  );
}

export default wrapRoot(RootLayout);
