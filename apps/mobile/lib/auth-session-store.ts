import type { Session } from "@supabase/supabase-js";

export type AuthSnapshot = {
  ready: boolean;
  session: Session | null;
};

export type AuthClient = {
  auth: {
    getSession: () => Promise<{ data: { session: Session | null } }>;
    onAuthStateChange: (
      callback: (event: string, session: Session | null) => void,
    ) => { data: { subscription: { unsubscribe: () => void } } };
  };
};

const GET_SESSION_MS = 4_000;

export function sameAuthSession(left: Session | null, right: Session | null) {
  if (left === right) return true;
  if (!left || !right) return false;
  return left.user.id === right.user.id && left.access_token === right.access_token;
}

/** Keep the current session when a refresh/hydrate event briefly reports null. */
export function applyAuthStateChange(input: {
  current: AuthSnapshot;
  event: string;
  nextSession: Session | null;
}): AuthSnapshot {
  const { current, event, nextSession } = input;
  if (
    (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION")
    && !nextSession
    && current.session
  ) {
    return { ready: true, session: current.session };
  }
  return { ready: true, session: nextSession };
}

/** Home and workout caches must survive token refresh; they must not survive a user switch. */
export function shouldClearUserScopedData(
  event: string,
  previousUserId: string | null,
  nextUserId: string | null,
) {
  if (event === "SIGNED_OUT") return true;
  if (previousUserId && previousUserId !== nextUserId) return true;
  return false;
}

export function createAuthSessionStore(deps: {
  clearUserCaches?: (previousUserId: string) => void;
  client: AuthClient | null;
  schedule?: (callback: () => void, delayMs: number) => () => void;
  setSentryUser?: (userId: string | null) => void;
}) {
  const schedule = deps.schedule ?? ((callback, delayMs) => {
    const handle = setTimeout(callback, delayMs);
    return () => clearTimeout(handle);
  });
  const listeners = new Set<() => void>();
  let snapshot: AuthSnapshot = {
    ready: !deps.client,
    session: null,
  };
  let userId: string | null = null;

  function emit() {
    for (const listener of [...listeners]) listener();
  }

  function setSnapshot(next: AuthSnapshot) {
    if (snapshot.ready === next.ready && sameAuthSession(snapshot.session, next.session)) {
      return;
    }
    snapshot = next;
    emit();
  }

  function apply(event: string, nextSession: Session | null) {
    const nextUserId = nextSession?.user.id ?? null;
    if (shouldClearUserScopedData(event, userId, nextUserId) && userId) {
      deps.clearUserCaches?.(userId);
    }
    userId = nextUserId;
    deps.setSentryUser?.(nextUserId);
    setSnapshot(applyAuthStateChange({ current: snapshot, event, nextSession }));
  }

  if (!deps.client) {
    deps.setSentryUser?.(null);
  } else {
    const client = deps.client;
    const cancelTimeout = schedule(() => {
      setSnapshot({ ready: true, session: snapshot.session });
    }, GET_SESSION_MS);
    void client.auth.getSession().then(({ data }) => {
      cancelTimeout();
      apply("INITIAL_SESSION", data.session);
    }).catch(() => {
      cancelTimeout();
      setSnapshot({ ready: true, session: snapshot.session });
    });
    client.auth.onAuthStateChange((event, nextSession) => {
      apply(event, nextSession);
    });
  }

  return {
    getState(): AuthSnapshot {
      return snapshot;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
