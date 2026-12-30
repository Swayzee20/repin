import { StyleSheet, View } from "react-native";

import { colors, spacing } from "./theme";
import { StateCard } from "./components";

/** Frozen screen after a redirect ping-pong. No auto-retry. */
export function RedirectLoopFallback() {
  return (
    <View style={styles.screen}>
      <StateCard
        icon="exclamationmark.triangle"
        message="The app stopped after too many screen changes. Close and reopen it if this stays."
        title="Couldn't open this screen"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: "center",
    padding: spacing.xxl,
  },
});
