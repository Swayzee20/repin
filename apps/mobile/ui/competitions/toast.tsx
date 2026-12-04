import { useEffect, useRef } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { toastFrame, toastGutter } from "../overlay-state";
import { colors, fonts, radii, size, spacing, type } from "../theme";
import { useStripPresent } from "../vertical-bar-edge";

const toastMs = 6_000;

export function CompetitionsToast({
  contained = false,
  message,
  onClear,
  visible,
}: {
  contained?: boolean;
  message: string;
  onClear: () => void;
  visible: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const stripPresent = useStripPresent();
  const frame = toastFrame({ gutter: toastGutter, insets, stripPresent, width });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!visible) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      onClear();
    }, toastMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [onClear, visible]);

  if (!visible) return null;

  const toast = (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        contained ? null : {
          bottom: frame.bottom,
          left: frame.left,
          position: "absolute",
          width: frame.width,
        },
      ]}
    >
      <Text style={styles.message}>{message}</Text>
    </View>
  );

  if (contained) return toast;
  return (
    <View pointerEvents="box-none" style={styles.windowDock}>
      {toast}
    </View>
  );
}

const styles = StyleSheet.create({
  windowDock: { ...StyleSheet.absoluteFill, zIndex: 30 },
  toast: {
    alignItems: "center",
    backgroundColor: colors.ink,
    borderRadius: radii.lg,
    flexDirection: "row",
    height: size.primary,
    paddingHorizontal: spacing.md,
  },
  message: {
    color: colors.surface,
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: type.bodySmall.fontSize,
    lineHeight: type.bodySmall.lineHeight,
  },
});
