import type { Session } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";

import { launchTrace } from "./launch-trace";
import { setMobileSentryUser } from "./sentry";
import { clearWorkoutDetailCaches } from "./workout-detail-cache";
import { supabase } from "./supabase";

export function useAuthSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const userId = useRef<string | null>(null);

  useEffect(() => {
    launchTrace.recordMount("useAuthSession", false);
    if (!supabase) {
      setMobileSentryUser(null);
      return;
    }
    let active = true;
    const timeout = setTimeout(() => {
      if (active) {
        launchTrace.recordAuthEvent("GET_SESSION_TIMEOUT", false);
        setReady(true);
      }
    }, 4_000);
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      userId.current = data.session?.user.id ?? null;
      setMobileSentryUser(userId.current);
      setSession(data.session);
      setReady(true);
      launchTrace.recordAuthEvent("GET_SESSION", Boolean(data.session));
    }).catch(() => {
      if (active) {
        launchTrace.recordAuthEvent("GET_SESSION_ERROR", false);
        setReady(true);
      }
    }).finally(() => clearTimeout(timeout));
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      launchTrace.recordAuthEvent(event, Boolean(nextSession));
      const nextUserId = nextSession?.user.id ?? null;
      if (userId.current && userId.current !== nextUserId) {
        clearWorkoutDetailCaches();
      }
      userId.current = nextUserId;
      setMobileSentryUser(nextUserId);
      setSession(nextSession);
      setReady(true);
    });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return { ready, session };
}
