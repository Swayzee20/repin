import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  FONT_GATE_MS,
  latchAppRevealed,
  resetAppRevealLatchForTests,
  shouldRevealApp,
} from "./splash-policy";

/* eslint-disable @typescript-eslint/no-floating-promises */

test("the splash gate opens on loaded fonts, a font error, or the safety timeout", () => {
  assert.equal(FONT_GATE_MS, 2_500);
  assert.equal(shouldRevealApp({ fontsLoaded: false, fontError: null, timedOut: false }), false);
  assert.equal(shouldRevealApp({ fontsLoaded: true, fontError: null, timedOut: false }), true);
  assert.equal(shouldRevealApp({ fontsLoaded: false, fontError: new Error("missing ttf"), timedOut: false }), true);
  assert.equal(shouldRevealApp({ fontsLoaded: false, fontError: null, timedOut: true }), true);
});

test("the font gate stays open after the first reveal even if hooks reset", () => {
  resetAppRevealLatchForTests();
  assert.equal(latchAppRevealed(false), false);
  assert.equal(latchAppRevealed(true), true);
  assert.equal(latchAppRevealed(false), true);
  resetAppRevealLatchForTests();
  assert.equal(latchAppRevealed(false), false);
});

test("root layout arms the splash gate before Barlow imports and hides on every exit", () => {
  const layout = readFileSync(new URL("../app/_layout.tsx", import.meta.url), "utf8");
  const gate = readFileSync(new URL("./splash-gate.ts", import.meta.url), "utf8");
  const firstImport = layout.match(/^import[^\n]+/m)?.[0] ?? "";
  assert.match(firstImport, /from "\.\.\/lib\/splash-gate"/);
  assert.match(layout, /from "expo-font"/);
  assert.match(layout, /from "@expo-google-fonts\/barlow\/400Regular"/);
  assert.match(layout, /from "@expo-google-fonts\/barlow\/500Medium"/);
  assert.match(layout, /from "@expo-google-fonts\/barlow\/600SemiBold"/);
  assert.match(layout, /from "@expo-google-fonts\/barlow\/700Bold"/);
  assert.match(layout, /from "@expo-google-fonts\/barlow-condensed\/700Bold"/);
  assert.equal(layout.includes('from "@expo-google-fonts/barlow"'), false);
  assert.equal(layout.includes('from "@expo-google-fonts/barlow-condensed"'), false);
  assert.match(layout, /<RootErrorBoundary>/);
  assert.match(layout, /<FontGate>/);
  assert.match(layout, /shouldRevealApp/);
  assert.match(layout, /hideSplash\(\)/);
  assert.match(gate, /armSplashGate\(\);/);
  assert.match(gate, /SplashScreen\.preventAutoHideAsync/);
  assert.match(gate, /FONT_GATE_MS/);
});
