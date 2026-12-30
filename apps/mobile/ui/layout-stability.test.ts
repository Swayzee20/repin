import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { formPresentation, resolveLayout } from "./layout-math";
import {
  LAYOUT_HYSTERESIS_PX,
  createLayoutModeHold,
  stabilizeLayoutMode,
} from "./layout-stability";

/* eslint-disable @typescript-eslint/no-floating-promises */

const flat = { left: 0, right: 0 };
const duoUnfolded = { left: 0, right: 84 };
const duoFoldedWidth = 466;
const duoUnfoldedWidth = 951;

function rawAt(width: number, insets = flat, division?: Parameters<typeof resolveLayout>[0]["division"]) {
  return resolveLayout({ division, insets, width });
}

test("hysteresis holds twoPane across Duo width jitter around twoPaneMin", () => {
  let previous: ReturnType<typeof stabilizeLayoutMode> | null = null;
  const modes = [760, 759, 761, 758, 750, 762].map((width) => {
    const raw = rawAt(width);
    const mode = stabilizeLayoutMode({ previous, raw });
    previous = mode;
    return mode;
  });
  assert.ok(modes.every((mode) => mode === "twoPane"), String(modes));
  assert.equal(LAYOUT_HYSTERESIS_PX, 48);
});

test("hysteresis holds compact across jitter around compactMax", () => {
  let previous: ReturnType<typeof stabilizeLayoutMode> | null = null;
  const modes = [599, 600, 601, 598, 620, 590].map((width) => {
    const raw = rawAt(width);
    const mode = stabilizeLayoutMode({ previous, raw });
    previous = mode;
    return mode;
  });
  assert.ok(modes.every((mode) => mode === "compact"), String(modes));
});

test("a real Duo fold and unfold still commits immediately", () => {
  const hold = createLayoutModeHold();
  const unfolded = hold.ingest(rawAt(duoUnfoldedWidth, duoUnfolded));
  assert.equal(unfolded.mode, "twoPane");
  const folded = hold.ingest(rawAt(duoFoldedWidth, duoUnfolded));
  assert.equal(folded.mode, "compact");
  const open = hold.ingest(rawAt(duoUnfoldedWidth, duoUnfolded));
  assert.equal(open.mode, "twoPane");
});

test("paneMin jitter does not drop twoPane to wide", () => {
  const hold = createLayoutModeHold();
  const stable = hold.ingest(rawAt(900, flat, { centerX: 450, centerY: 300, height: 600, width: 24 }));
  assert.equal(stable.mode, "twoPane");
  const jitter = hold.ingest(rawAt(900, flat, { centerX: 450, centerY: 300, height: 600, width: 208 }));
  assert.equal(jitter.mode, "twoPane");
});

test("RootStack presentation does not change across Duo fold jitter (render-count stand-in)", () => {
  const hold = createLayoutModeHold();
  let last: ReturnType<typeof formPresentation> | null = null;
  let presentationChanges = 0;
  let ingestCount = 0;
  for (const width of [951, 950, 952, 948, 951, 949, 953]) {
    ingestCount += 1;
    const snapshot = hold.ingest(rawAt(width, duoUnfolded));
    const presentation = formPresentation({ isPad: false, mode: snapshot.mode, os: "ios" });
    if (last !== null && last !== presentation) presentationChanges += 1;
    last = presentation;
  }
  assert.equal(ingestCount, 7);
  assert.equal(presentationChanges, 0);
  assert.equal(last, "fullScreenModal");
});

test("small resizes debounce; three agreeing samples commit wide from twoPane below the hysteresis band", () => {
  const hold = createLayoutModeHold();
  assert.equal(hold.ingest(rawAt(800)).mode, "twoPane");
  assert.equal(hold.ingest(rawAt(700)).mode, "twoPane");
  assert.equal(hold.ingest(rawAt(700)).mode, "twoPane");
  assert.equal(hold.ingest(rawAt(700)).mode, "wide");
});

test("root stack no longer rebuilds native screens from live layout ticks", () => {
  const layout = readFileSync(new URL("../app/_layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /const rootStackScreenOptions/);
  assert.match(layout, /<Stack\s+screenOptions=\{rootStackScreenOptions\}>/);
  assert.match(layout, /useMemo\(\s*\(\) => \(\{ \.\.\.formModalOptions, presentation \}\)/);
  assert.match(layout, /ingestAppLayoutSample|useLayoutMode/);
});
