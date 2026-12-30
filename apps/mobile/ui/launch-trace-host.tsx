import { usePathname } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  installLaunchTraceFetch,
  launchTrace,
  reportLaunchTraceNow,
  scheduleLaunchTraceReport,
  type LaunchTraceSnapshot,
} from "../lib/launch-trace";
import { captureLaunchTrace } from "../lib/sentry";
import { Button } from "./components";
import { useLayoutMode } from "./layout";
import { colors, elevation, radii, spacing, type } from "./theme";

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

export function LaunchTraceHost({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { mode } = useLayoutMode();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const snap = useLaunchTraceSnapshot();
  const [generation, setGeneration] = useState(0);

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
    if (!snap.held) return;
    reportLaunchTraceNow((_text, next) => {
      captureLaunchTrace(next);
    });
  }, [snap.held]);

  if (snap.held) {
    return (
      <View style={[styles.holdScreen, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }]}>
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
      <View pointerEvents="box-none" style={[styles.overlayWrap, { top: insets.top + spacing.sm }]}>
        <TraceCard snap={snap} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlayWrap: {
    left: spacing.sm,
    position: "absolute",
    right: spacing.sm,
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
    paddingHorizontal: spacing.lg,
  },
  title: { color: colors.ink, ...type.screenTitle },
  body: { color: colors.muted, ...type.body },
  holdScroll: { flex: 1 },
});
