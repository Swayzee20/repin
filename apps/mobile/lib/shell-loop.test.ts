import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { noteRootLayoutMount, resetRootLayoutMountsForTests } from "./shell-loop";

/* eslint-disable @typescript-eslint/no-floating-promises */

test("root layout mounts in a burst are flagged as a loop", () => {
  resetRootLayoutMountsForTests();
  const first = noteRootLayoutMount(0);
  assert.equal(first.count, 1);
  assert.equal(first.loop, false);
  let last = first;
  for (let index = 0; index < 8; index += 1) {
    last = noteRootLayoutMount(10);
  }
  assert.equal(last.loop, true);
  assert.ok(last.count > 8);
});

test("FontGate latches reveal and counts remounts; the error boundary does not auto-reload", () => {
  const layout = readFileSync(new URL("../app/_layout.tsx", import.meta.url), "utf8");
  const policy = readFileSync(new URL("./splash-policy.ts", import.meta.url), "utf8");
  const boundary = readFileSync(new URL("../ui/root-error-boundary.tsx", import.meta.url), "utf8");
  assert.match(policy, /latchAppRevealed/);
  assert.match(layout, /latchAppRevealed/);
  assert.match(layout, /noteRootLayoutMount/);
  assert.match(boundary, /\[repin-shell\] root-error/);
  assert.equal(boundary.includes("this.reset()"), false);
  assert.match(boundary, /onAction=\{this\.reset\}/);
});
