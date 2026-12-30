import { useSyncExternalStore } from "react";

import { createAuthSessionStore } from "./auth-session-store";
import { setMobileSentryUser } from "./sentry";
import { supabase } from "./supabase";
import { clearWorkoutDetailCaches } from "./workout-detail-cache";

const store = createAuthSessionStore({
  clearUserCaches: () => {
    clearWorkoutDetailCaches();
  },
  client: supabase,
  setSentryUser: setMobileSentryUser,
});

export function useAuthSession() {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}
