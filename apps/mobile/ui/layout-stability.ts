import type { LayoutMode, LayoutSnapshot } from "./layout-math";
import { layout } from "./theme";

/** Stay on the current side of a breakpoint unless width moves at least this far. */
export const LAYOUT_HYSTERESIS_PX = 48;

/** Consecutive raw-mode samples that must agree before a small resize commits. */
export const LAYOUT_MODE_DEBOUNCE_SAMPLES = 3;

/** Width jump treated as a real fold / unfold / Split View snap, not jitter. */
export const LAYOUT_FOLD_JUMP_PX = 160;

const SHELL_LOG = "[repin-shell]";

export type LayoutModeHold = {
  committed(): LayoutMode | null;
  ingest(raw: LayoutSnapshot): LayoutSnapshot;
  reset(): void;
};

function nearPaneMin(snapshot: LayoutSnapshot, slack: number) {
  return snapshot.split.left.width >= layout.paneMin - slack
    && snapshot.split.right.width >= layout.paneMin - slack;
}

/**
 * Keep compact/wide/twoPane from flipping on Duo fold-sensor jitter and
 * Split View width oscillation around `layout.compactMax` / `twoPaneMin` / `paneMin`.
 */
export function stabilizeLayoutMode(input: {
  hysteresisPx?: number;
  previous: LayoutMode | null;
  raw: LayoutSnapshot;
}): LayoutMode {
  const previous = input.previous;
  const next = input.raw.mode;
  if (!previous || previous === next) return next;

  const slack = input.hysteresisPx ?? LAYOUT_HYSTERESIS_PX;
  const { contentWidth } = input.raw;

  if (previous === "twoPane" && next === "wide") {
    if (contentWidth >= layout.twoPaneMin - slack && nearPaneMin(input.raw, slack)) {
      return previous;
    }
  }
  if (previous === "wide" && next === "twoPane") {
    if (contentWidth < layout.twoPaneMin + slack && !nearPaneMin(input.raw, slack)) {
      return previous;
    }
  }
  if (previous === "compact" && next === "wide" && contentWidth < layout.compactMax + slack) {
    return previous;
  }
  if (previous === "wide" && next === "compact" && contentWidth > layout.compactMax - slack) {
    return previous;
  }
  return next;
}

export function createLayoutModeHold(options?: {
  debounceSamples?: number;
  foldJumpPx?: number;
  hysteresisPx?: number;
  onHold?: (info: { committed: LayoutMode; contentWidth: number; raw: LayoutMode }) => void;
}): LayoutModeHold {
  const debounceSamples = options?.debounceSamples ?? LAYOUT_MODE_DEBOUNCE_SAMPLES;
  const foldJumpPx = options?.foldJumpPx ?? LAYOUT_FOLD_JUMP_PX;
  let committed: LayoutMode | null = null;
  let lastWidth = 0;
  let pending: LayoutMode | null = null;
  let pendingCount = 0;
  let heldLogged = false;

  return {
    committed() {
      return committed;
    },
    ingest(raw: LayoutSnapshot) {
      const held = stabilizeLayoutMode({
        hysteresisPx: options?.hysteresisPx,
        previous: committed,
        raw,
      });
      if (committed === null) {
        committed = held;
        lastWidth = raw.contentWidth;
        pending = null;
        pendingCount = 0;
        heldLogged = false;
        return held === raw.mode ? raw : { ...raw, mode: held };
      }

      if (held === committed) {
        pending = null;
        pendingCount = 0;
        if (raw.mode !== committed && !heldLogged) {
          heldLogged = true;
          options?.onHold?.({ committed, contentWidth: raw.contentWidth, raw: raw.mode });
        }
        if (raw.mode === committed) heldLogged = false;
        lastWidth = raw.contentWidth;
        return { ...raw, mode: committed };
      }

      const jump = Math.abs(raw.contentWidth - lastWidth) >= foldJumpPx;
      if (pending !== held) {
        pending = held;
        pendingCount = 1;
      } else {
        pendingCount += 1;
      }
      if (jump || pendingCount >= debounceSamples) {
        committed = held;
        lastWidth = raw.contentWidth;
        pending = null;
        pendingCount = 0;
        heldLogged = false;
        return { ...raw, mode: committed };
      }
      return { ...raw, mode: committed };
    },
    reset() {
      committed = null;
      lastWidth = 0;
      pending = null;
      pendingCount = 0;
      heldLogged = false;
    },
  };
}

const appLayoutHold = createLayoutModeHold({
  onHold({ committed, contentWidth, raw }) {
    console.warn(`${SHELL_LOG} held layout mode`, { committed, contentWidth, raw });
  },
});

/** App-wide hold so every `useLayoutMode` caller agrees on the committed mode. */
export function ingestAppLayoutSample(raw: LayoutSnapshot) {
  return appLayoutHold.ingest(raw);
}

export function resetAppLayoutHoldForTests() {
  appLayoutHold.reset();
}
