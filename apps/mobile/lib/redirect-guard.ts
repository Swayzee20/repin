export const RAPID_REDIRECT_MAX = 6;
export const RAPID_REDIRECT_WINDOW_MS = 2_000;

export type RedirectDecision = "skip" | "go" | "blocked";

export type RedirectGuard = {
  allow(from: string, to: string, now?: number): RedirectDecision;
  blocked(): boolean;
  reset(): void;
};

/**
 * Stops Expo Router ping-pong: skip when already on the target, and freeze after
 * N redirects in a short window so the shell cannot remount forever.
 */
export function createRedirectGuard(options?: {
  max?: number;
  onBlocked?: (info: { count: number; from: string; to: string }) => void;
  windowMs?: number;
}): RedirectGuard {
  const max = options?.max ?? RAPID_REDIRECT_MAX;
  const windowMs = options?.windowMs ?? RAPID_REDIRECT_WINDOW_MS;
  let blocked = false;
  let count = 0;
  let windowStart = 0;

  return {
    allow(from: string, to: string, now = Date.now()) {
      if (from === to) return "skip";
      if (blocked) return "blocked";
      if (now - windowStart > windowMs) {
        count = 0;
        windowStart = now;
      }
      count += 1;
      if (count > max) {
        blocked = true;
        options?.onBlocked?.({ count, from, to });
        return "blocked";
      }
      return "go";
    },
    blocked() {
      return blocked;
    },
    reset() {
      blocked = false;
      count = 0;
      windowStart = 0;
    },
  };
}

export const appRedirectGuard = createRedirectGuard({
  onBlocked({ count, from, to }) {
    console.warn("[repin-shell] redirect loop blocked", { count, from, to });
  },
});
