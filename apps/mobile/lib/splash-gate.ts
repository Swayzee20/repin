import * as SplashScreen from "expo-splash-screen";

import { installLaunchTraceFetch } from "./launch-trace";
import { FONT_GATE_MS } from "./splash-policy";

installLaunchTraceFetch();

let hidden = false;
let safety: ReturnType<typeof setTimeout> | null = null;

/** Hide the native splash. Safe to call more than once; native failures are ignored. */
export function hideSplash() {
  if (hidden) return;
  hidden = true;
  if (safety) {
    clearTimeout(safety);
    safety = null;
  }
  SplashScreen.hideAsync().catch(() => {});
}

/**
 * Hold the splash, then hide it even if React never mounts (font import throw,
 * useFonts deadlock). Must be the first import from `app/_layout.tsx`.
 */
export function armSplashGate() {
  SplashScreen.preventAutoHideAsync().catch(() => {});
  if (hidden || safety) return;
  safety = setTimeout(() => {
    safety = null;
    hideSplash();
  }, FONT_GATE_MS);
}

armSplashGate();
