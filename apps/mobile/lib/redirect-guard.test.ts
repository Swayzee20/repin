import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { RAPID_REDIRECT_MAX, createRedirectGuard } from "./redirect-guard";

/* eslint-disable @typescript-eslint/no-floating-promises */

test("redirects skip when the target is already the current route", () => {
  const guard = createRedirectGuard();
  assert.equal(guard.allow("/", "/"), "skip");
  assert.equal(guard.allow("/sign-in", "/sign-in"), "skip");
  assert.equal(guard.blocked(), false);
});

test("rapid tab/sign-in ping-pong stops after the cap and stays blocked", () => {
  const blocked: { from: string; to: string }[] = [];
  const guard = createRedirectGuard({
    max: 4,
    onBlocked: (info) => blocked.push({ from: info.from, to: info.to }),
    windowMs: 2_000,
  });
  const now = 1_000;
  const decisions = [
    guard.allow("/", "/sign-in", now),
    guard.allow("/sign-in", "/", now + 10),
    guard.allow("/", "/sign-in", now + 20),
    guard.allow("/sign-in", "/", now + 30),
    guard.allow("/", "/sign-in", now + 40),
    guard.allow("/sign-in", "/", now + 50),
  ];
  assert.deepEqual(decisions.slice(0, 4), ["go", "go", "go", "go"]);
  assert.equal(decisions[4], "blocked");
  assert.equal(decisions[5], "blocked");
  assert.equal(guard.blocked(), true);
  assert.equal(blocked.length, 1);
  assert.equal(RAPID_REDIRECT_MAX, 6);
});

test("a later window can redirect again after reset", () => {
  const guard = createRedirectGuard({ max: 1, windowMs: 50 });
  assert.equal(guard.allow("/", "/sign-in", 0), "go");
  assert.equal(guard.allow("/sign-in", "/", 10), "blocked");
  guard.reset();
  assert.equal(guard.allow("/", "/community", 100), "go");
});

test("auth and community redirects consult the guard and render a static fallback", () => {
  const root = readFileSync(new URL("../app/_layout.tsx", import.meta.url), "utf8");
  const gate = readFileSync(new URL("../ui/main-tabs-gate.tsx", import.meta.url), "utf8");
  const competitions = readFileSync(new URL("../app/(tabs)/community/competitions/index.tsx", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../app/(tabs)/community/competitions/[competitionId].tsx", import.meta.url), "utf8");
  const context = readFileSync(new URL("../ui/community-context-screen.tsx", import.meta.url), "utf8");
  assert.match(root, /appRedirectGuard/);
  assert.match(root, /RedirectLoopFallback/);
  assert.match(gate, /appRedirectGuard/);
  assert.match(gate, /RedirectLoopFallback/);
  assert.match(competitions, /appRedirectGuard/);
  assert.match(detail, /appRedirectGuard/);
  assert.match(context, /appRedirectGuard/);
});
