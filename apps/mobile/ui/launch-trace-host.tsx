import { usePathname } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  installLaunchTraceFetch,
  launchTrace,
  reportLaunchTraceNow,
  scheduleLaunchTraceReport,
  type LaunchTraceSnapshot,
} from "../lib/launch-trace";
import { captureLaunchTrace } from "../lib/sentry";
import { useAuthSession } from "../lib/use-auth-session";
import { Button } from "./components";
import { useLayoutMode } from "./layout";
import { useMainTabsIfPresent } from "./main-tabs-context";
import { useReservedRegions } from "./reserved-regions";
import { tabRootChrome } from "./tab-root-header";
import { colors, elevation, radii, size, spacing, type } from "./theme";
import { useStripState, useVerticalBarEdge } from "./vertical-bar-edge";

function useLaunchTraceSnapshot() {
  const [snap, setSnap] = useState<LaunchTraceSnapshot>(() => launchTrace.snapshot());
  useEffect(() => launchTrace.subscribe(() => setSnap(launchTrace.snapshot())), []);
  return snap;
}

function TraceCard({ snap }: { snap: LaunchTraceSnapshot }) {
  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>Launch trace</Text>
      <Text selectable style={styles.trace}>{launchTrace.format()}</Text>
      {snap.held ? <Text style={styles.hold}>Launch loop stopped. Screenshot this card.</Text> : null}
    </View>
  );
}

function stripClearance(edge: "leading" | "trailing" | null, side: "left" | "right") {
  if (edge === "leading" && side === "left") return size.primary + spacing.lg;
  if (edge === "trailing" && side === "right") return size.primary + spacing.lg;
  return 0;
}

export function LaunchTraceHost({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { mode } = useLayoutMode();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const strip = useStripState();
  const edge = useVerticalBarEdge();
  const regions = useReservedRegions();
  const tabs = useMainTabsIfPresent();
  const { session } = useAuthSession();
  const snap = useLaunchTraceSnapshot();
  const [generation, setGeneration] = useState(0);
  const chrome = tabRootChrome(strip, {
    hasSelectedGroup: Boolean(tabs?.selectedGroupId),
    hasSession: Boolean(session),
    platform: Platform.OS,
  });

  useEffect(() => {
    installLaunchTraceFetch();
    launchTrace.recordMount("LaunchTraceHost");
    scheduleLaunchTraceReport((_text, next) => {
      captureLaunchTrace(next);
    });
  }, []);

  useEffect(() => {
    launchTrace.recordRoute(pathname);
  }, [pathname]);

  useEffect(() => {
    launchTrace.recordLayout(mode, width);
  }, [mode, width]);

  useEffect(() => {
    launchTrace.recordStrip(strip.status, strip.edge);
  }, [strip.edge, strip.status]);

  useEffect(() => {
    launchTrace.recordChrome(chrome.headerShown, chrome.control);
  }, [chrome.control, chrome.headerShown]);

  useEffect(() => {
    launchTrace.recordInsets({
      bottom: insets.bottom,
      left: insets.left,
      regions: regions.length,
      right: insets.right,
      top: insets.top,
    });
  }, [insets.bottom, insets.left, insets.right, insets.top, regions.length]);

  useEffect(() => {
    launchTrace.recordGroup(Boolean(tabs?.selectedGroupId));
  }, [tabs?.selectedGroupId]);

  useEffect(() => {
    if (!snap.held) return;
    reportLaunchTraceNow((_text, next) => {
      captureLaunchTrace(next);
    });
  }, [snap.held]);

  const overlayPad = {
    paddingLeft: Math.max(insets.left, spacing.sm) + stripClearance(edge, "left"),
    paddingRight: Math.max(insets.right, spacing.sm) + stripClearance(edge, "right"),
    top: insets.top + spacing.sm,
  };

  if (snap.held) {
    return (
      <View style={[
        styles.holdScreen,
        {
          paddingBottom: insets.bottom + spacing.lg,
          paddingLeft: overlayPad.paddingLeft,
          paddingRight: overlayPad.paddingRight,
          paddingTop: insets.top + spacing.lg,
        },
      ]}>
        <Text style={styles.title}>Launch stopped</Text>
        <Text style={styles.body}>
          The app hit a launch loop and froze on this screen so you can screenshot the trace.
        </Text>
        <ScrollView style={styles.holdScroll}>
          <TraceCard snap={snap} />
        </ScrollView>
        <Button
          onPress={() => {
            launchTrace.resetHold();
            setGeneration((current) => current + 1);
          }}
        >
          Try again
        </Button>
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <View key={generation} style={styles.fill}>{children}</View>
      <View pointerEvents="box-none" style={[styles.overlayWrap, overlayPad]}>
        <TraceCard snap={snap} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlayWrap: {
    left: 0,
    position: "absolute",
    right: 0,
    zIndex: 80,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    boxShadow: elevation.e1,
    padding: spacing.md,
  },
  eyebrow: { color: colors.muted, ...type.eyebrow, textTransform: "uppercase" },
  trace: { color: colors.ink, marginTop: spacing.xs, ...type.micro },
  hold: { color: colors.danger, marginTop: spacing.sm, ...type.label },
  holdScreen: {
    backgroundColor: colors.background,
    flex: 1,
    gap: spacing.lg,
  },
  title: { color: colors.ink, ...type.screenTitle },
  body: { color: colors.muted, ...type.body },
  holdScroll: { flex: 1 },
});
