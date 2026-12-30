import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createLaunchTrace,
  LAUNCH_LOOP_MOUNT_LIMIT,
  LAUNCH_LOOP_PULSE_LIMIT,
  LAUNCH_LOOP_ROUTE_LIMIT,
  sanitizeApiPath,
  sanitizeRoute,
} from "./launch-trace";

/* eslint-disable @typescript-eslint/no-floating-promises */

test("sanitizeApiPath drops query strings and UUID path segments", () => {
  assert.equal(
    sanitizeApiPath("https://example.test/api/groups/11111111-1111-4111-8111-111111111111/competitions?state=open"),
    "/api/groups/:id/competitions",
  );
  assert.equal(sanitizeApiPath("/api/home?view=home&groupId=secret"), "/api/home");
});

test("sanitizeRoute redacts UUID segments and drops query strings", () => {
  assert.equal(
    sanitizeRoute("/community/competitions/11111111-1111-4111-8111-111111111111?groupId=secret"),
    "/community/competitions/:id",
  );
  assert.equal(sanitizeRoute("/groups/detailed-workout"), "/groups/detailed-workout");
});

test("a normal launch with a few mounts and one failed Home request does not trip the hold", () => {
  let t = 1_000;
  const trace = createLaunchTrace(() => t);
  trace.recordMount("LaunchTraceHost");
  trace.recordMount("MainTabsGate");
  trace.recordMount("Home");
  trace.recordRoute("/");
  trace.recordAuthEvent("INITIAL_SESSION", true);
  trace.recordPulse("home-loading");
  t += 200;
  trace.recordApi("/api/home?view=home", 503);
  trace.recordPulse("home-idle");
  const snap = trace.snapshot();
  assert.equal(snap.held, false);
  assert.equal(snap.lastApi[0]?.path, "/api/home");
  assert.equal(snap.lastApi[0]?.status, 503);
  assert.equal(JSON.stringify(snap).includes("secret"), false);
});

test("repeated route changes inside the window trip the hold", () => {
  let t = 5_000;
  const trace = createLaunchTrace(() => t);
  for (let i = 0; i < LAUNCH_LOOP_ROUTE_LIMIT; i += 1) {
    trace.recordRoute(i % 2 === 0 ? "/" : "/sign-in");
    t += 100;
  }
  const snap = trace.snapshot();
  assert.equal(snap.held, true);
  assert.equal(snap.holdReason, "route-loop");
});

test("repeated mounts of the same gate inside the window trip the hold", () => {
  let t = 9_000;
  const trace = createLaunchTrace(() => t);
  for (let i = 0; i < LAUNCH_LOOP_MOUNT_LIMIT; i += 1) {
    trace.recordMount("MainTabsGate");
    t += 50;
  }
  assert.equal(trace.snapshot().held, true);
  assert.equal(trace.snapshot().holdReason, "mount-loop:MainTabsGate");
});

test("several useAuthSession mounts at launch are counted and do not trip the hold", () => {
  const trace = createLaunchTrace(() => 1_000);
  for (let i = 0; i < LAUNCH_LOOP_MOUNT_LIMIT + 3; i += 1) {
    trace.recordMount("useAuthSession", false);
  }
  const snap = trace.snapshot();
  assert.equal(snap.held, false);
  assert.equal(snap.mounts.useAuthSession, LAUNCH_LOOP_MOUNT_LIMIT + 3);
});

test("repeated Home loading toggles trip the hold, and Try again clears it", () => {
  let t = 12_000;
  const trace = createLaunchTrace(() => t);
  for (let i = 0; i < LAUNCH_LOOP_PULSE_LIMIT; i += 1) {
    trace.recordPulse("home-loading");
    t += 40;
  }
  assert.equal(trace.snapshot().held, true);
  trace.resetHold();
  assert.equal(trace.snapshot().held, false);
});

test("format includes pulses and iOS launch signals without raw ids", () => {
  const trace = createLaunchTrace(() => 1_000);
  trace.recordRoute("/community/competitions/11111111-1111-4111-8111-111111111111");
  trace.recordPulse("gate-wait");
  trace.recordStrip("pending", null);
  trace.recordChrome(false, "none");
  trace.recordInsets({ bottom: 34, left: 0, regions: 1, right: 62, top: 59 });
  trace.recordGroup(false);
  trace.recordLayout("compact", 466);
  const text = trace.format();
  assert.match(text, /pulses=gate-wait=1/);
  assert.match(text, /strip=pending:none/);
  assert.match(text, /chrome=header=off control=none/);
  assert.match(text, /group=cleared/);
  assert.match(text, /layoutHistory=compact@466/);
  assert.equal(text.includes("11111111-1111-4111-8111-111111111111"), false);
  assert.equal(text.includes("secret"), false);
});

test("route changes spread beyond the window do not trip the hold", () => {
  let t = 20_000;
  const trace = createLaunchTrace(() => t);
  for (let i = 0; i < LAUNCH_LOOP_ROUTE_LIMIT + 2; i += 1) {
    trace.recordRoute(i % 2 === 0 ? "/" : "/community");
    t += 1_500;
  }
  assert.equal(trace.snapshot().held, false);
});
