import { Redirect, useGlobalSearchParams, usePathname } from "expo-router";
import { useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { normalizeInviteRedirect } from "../lib/invite-route";
import { isLayoutPreview } from "../lib/layout-preview";
import { appRedirectGuard } from "../lib/redirect-guard";
import { useAuthSession } from "../lib/use-auth-session";
import { RedirectLoopFallback } from "./redirect-loop-fallback";
import { colors } from "./theme";

export function MainTabsGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ redirect?: string | string[] }>();
  const { ready, session } = useAuthSession();
  const inviteRedirect = normalizeInviteRedirect(params.redirect);
  const seenSession = useRef(false);
  if (session) seenSession.current = true;

  const layoutPreview = __DEV__ && isLayoutPreview();
  if (!ready && !layoutPreview) {
    if (seenSession.current) return <View style={styles.fill}>{children}</View>;
    return <View style={styles.fill} />;
  }
  if (!session && !layoutPreview) {
    const decision = appRedirectGuard.allow(pathname, "/sign-in");
    if (decision === "blocked") return <RedirectLoopFallback />;
    if (decision === "skip") return <View style={styles.fill} />;
    return (
      <Redirect
        href={inviteRedirect ? { pathname: "/sign-in", params: { redirect: inviteRedirect } } : "/sign-in"}
      />
    );
  }

  return <View style={styles.fill}>{children}</View>;
}

const styles = StyleSheet.create({
  fill: { backgroundColor: colors.background, flex: 1 },
});
