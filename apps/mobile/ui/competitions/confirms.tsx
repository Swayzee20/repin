import { StyleSheet, Text, View } from "react-native";

import {
  cancelConfirmBody,
  challengesCopy,
  competitionsDetailCopy,
  declineConfirmBody,
  interpolateCompetitionCopy,
  leaveConfirmBody,
} from "@repin/validation";

import { Button } from "../components";
import { Dialog } from "../dialog";
import { colors, spacing, type } from "../theme";

export type CompetitionsConfirmState =
  | { kind: "leave"; title: string }
  | { kind: "decline"; name: string }
  | { kind: "withdraw" }
  | { kind: "cancel"; title: string; checkIn?: boolean }
  | { kind: "remove"; name: string; title: string }
  | null;

export function CompetitionsConfirm({
  onConfirm,
  onDismiss,
  pending = false,
  state,
}: {
  onConfirm: () => void;
  onDismiss: () => void;
  pending?: boolean;
  state: CompetitionsConfirmState;
}) {
  const copy = confirmCopy(state);
  return (
    <Dialog
      closeLabel={copy?.dismissLabel ?? "Close"}
      dismissDisabled={pending}
      onDismiss={onDismiss}
      visible={state != null}
    >
      {copy ? (
        <>
          <Text accessibilityRole="header" style={styles.title}>{copy.title}</Text>
          <Text style={styles.body}>{copy.body}</Text>
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button disabled={pending} onPress={onDismiss} variant="tonal">
                {copy.dismissLabel}
              </Button>
            </View>
            <View style={styles.action}>
              <Button loading={pending} onPress={onConfirm} variant="compact-primary">
                {copy.confirmLabel}
              </Button>
            </View>
          </View>
        </>
      ) : null}
    </Dialog>
  );
}

function confirmCopy(state: CompetitionsConfirmState) {
  if (!state) return null;
  if (state.kind === "leave") {
    return {
      title: competitionsDetailCopy["DET-15"],
      body: leaveConfirmBody(state.title),
      dismissLabel: competitionsDetailCopy["DET-17"].cancel,
      confirmLabel: competitionsDetailCopy["DET-17"].leave,
    };
  }
  if (state.kind === "decline") {
    return {
      title: competitionsDetailCopy["REV-18"],
      body: declineConfirmBody(state.name),
      dismissLabel: competitionsDetailCopy["REV-20"].cancel,
      confirmLabel: competitionsDetailCopy["REV-20"].decline,
    };
  }
  if (state.kind === "withdraw") {
    return {
      title: competitionsDetailCopy["REV-21"],
      body: competitionsDetailCopy["REV-22"],
      dismissLabel: competitionsDetailCopy["REV-23"].cancel,
      confirmLabel: competitionsDetailCopy["REV-23"].withdraw,
    };
  }
  if (state.kind === "cancel") {
    return {
      title: competitionsDetailCopy["ADD-03"],
      body: state.checkIn
        ? interpolateCompetitionCopy(challengesCopy["ADD-04-CI"], { title: state.title })
        : cancelConfirmBody(state.title),
      dismissLabel: competitionsDetailCopy["ADD-05"],
      confirmLabel: competitionsDetailCopy["ADD-06"],
    };
  }
  return {
    title: competitionsDetailCopy["ADD-07"],
    body: interpolateCompetitionCopy(challengesCopy["CI-81"], {
      name: state.name,
      title: state.title,
    }),
    dismissLabel: competitionsDetailCopy["ADD-09"],
    confirmLabel: competitionsDetailCopy["ADD-10"],
  };
}

const styles = StyleSheet.create({
  title: { color: colors.ink, ...type.heading },
  body: { color: colors.inkSoft, ...type.bodySmall },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  action: { flex: 1 },
});
