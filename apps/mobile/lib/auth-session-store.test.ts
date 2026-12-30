import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import type { Session } from "@supabase/supabase-js";

import {
  applyAuthStateChange,
  createAuthSessionStore,
  sameAuthSession,
  shouldClearUserScopedData,
  type AuthClient,
} from "./auth-session-store";

/* eslint-disable @typescript-eslint/no-floating-promises */

function session(id: string, token = "a"): Session {
  return { access_token: token, user: { id } } as Session;
}

test("TOKEN_REFRESHED and INITIAL_SESSION keep the current session when the payload is null", () => {
  const current = { ready: true, session: session("user-1") };
  for (const event of ["TOKEN_REFRESHED", "INITIAL_SESSION"]) {
    const next = applyAuthStateChange({ current, event, nextSession: null });
    assert.equal(next.session, current.session);
    assert.equal(next.ready, true);
  }
});

test("SIGNED_OUT clears the session; a new user replaces it", () => {
  const current = { ready: true, session: session("user-1") };
  const signedOut = applyAuthStateChange({ current, event: "SIGNED_OUT", nextSession: null });
  assert.equal(signedOut.session, null);
  const swapped = applyAuthStateChange({
    current,
    event: "SIGNED_IN",
    nextSession: session("user-2"),
  });
  assert.equal(swapped.session?.user.id, "user-2");
});

test("home caches survive token refresh and clear on user switch", () => {
  assert.equal(shouldClearUserScopedData("TOKEN_REFRESHED", "user-1", "user-1"), false);
  assert.equal(shouldClearUserScopedData("INITIAL_SESSION", "user-1", "user-1"), false);
  assert.equal(shouldClearUserScopedData("SIGNED_OUT", "user-1", null), true);
  assert.equal(shouldClearUserScopedData("SIGNED_IN", "user-1", "user-2"), true);
  assert.equal(shouldClearUserScopedData("SIGNED_IN", null, "user-1"), false);
});

test("one store hydrates once and ignores duplicate snapshots", () => {
  let getSessionCalls = 0;
  const listeners = new Set<(event: string, session: Session | null) => void>();
  const client: AuthClient = {
    auth: {
      getSession: async () => {
        getSessionCalls += 1;
        return { data: { session: session("user-1") } };
      },
      onAuthStateChange(callback) {
        listeners.add(callback);
        return { data: { subscription: { unsubscribe() { listeners.delete(callback); } } } };
      },
    },
  };
  const store = createAuthSessionStore({
    client,
    schedule: (callback) => {
      callback();
      return () => {};
    },
  });
  let renders = 0;
  store.subscribe(() => {
    renders += 1;
  });
  return Promise.resolve().then(() => {
    assert.equal(getSessionCalls, 1);
    assert.equal(store.getState().session?.user.id, "user-1");
    const afterHydrate = renders;
    for (const listener of listeners) listener("TOKEN_REFRESHED", session("user-1"));
    assert.equal(renders, afterHydrate);
    assert.equal(sameAuthSession(session("user-1"), session("user-1")), true);
    assert.equal(sameAuthSession(session("user-1", "a"), session("user-1", "b")), false);
  });
});

test("Home no longer wipes coming-up data on every auth event", () => {
  const home = readFileSync(new URL("../app/(tabs)/(home)/index.tsx", import.meta.url), "utf8");
  assert.match(home, /useAuthSession/);
  assert.equal(home.includes("onAuthStateChange"), false);
  assert.match(home, /shouldClearUserScopedData/);
});
