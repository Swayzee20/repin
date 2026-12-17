export const colors = {
  background: "#FFFAF4",
  surface: "#FFFFFF",
  surfaceMuted: "#FFF7F0",
  ink: "#2B211C",
  inkSoft: "#4A3B33",
  muted: "#6B5B52",
  subtle: "#7A6A61",
  border: "#F0E4DA",
  borderStrong: "#E3D5CB",
  brand: "#C94300",
  brandPressed: "#9E3500",
  brandTint: "#FFF1E6",
  selection: "#EBE7E1",
  glassFill: "#FFFBF6",
  glassEdge: "#ECE3DB",
  disabledFill: "#EFE5DC",
  disabledText: "#8C7B70",
  success: "#2E7D5B",
  successSoft: "#EAF6F1",
  warningSoft: "#FFF4DE",
  danger: "#B42318",
  dangerSoft: "#FDECEA",
  boardBorder: "#F6E3D6",
  tonalEdge: "#F6D9C6",
  boardTransparent: "rgba(255,247,240,0)",
  accent: "#F5B83D",
  accentCoral: "#F28C6B",
  feedFade: "rgba(255,247,240,0.58)",
  feedFadeSoft: "rgba(255,247,240,0.54)",
  overlay: "rgba(43,33,28,0.28)",
  overlaySoft: "rgba(43,33,28,0.16)",
  overlayStrong: "rgba(43,33,28,0.72)",
  overlayLine: "rgba(43,33,28,0.32)",
  scrimPhoto: "rgba(18,18,18,0.88)",
  photoFill: "rgba(18,18,18,0.66)",
  photoRing: "rgba(255,255,255,0.35)",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const layout = {
  compactMax: 600,
  twoPaneMin: 760,
  paneMin: 320,
  maxReadable: 600,
  formMax: 420,
  margin: spacing.xxl,
  paneGutter: spacing.xl,
  foldClearance: spacing.md,
} as const;

export const radii = { sm: 8, md: 10, lg: 14, pill: 999 } as const;

export const elevation = {
  e1: "0 2px 8px rgba(43,33,28,.06)",
  e2: "0 6px 20px rgba(43,33,28,.12)",
  e3: "0 16px 40px rgba(43,33,28,.18)",
  glass: "0 3px 10px rgba(43,33,28,.10)",
} as const;

/** Choose-a-day marks. 40pt is spacing.huge; the ring thickness is not on the size scale. */
export const calendar = {
  dayMark: spacing.huge,
  dayRing: 1.5,
} as const;

/** Check-in grid strip (DESIGN-LANGUAGE.md §3). Folded Duo uses gapNarrow at L=30. */
export const checkInGrid = {
  cellHeight: 8,
  gap: 2,
  gapNarrow: 1.5,
  minCellWidth: 7,
  radius: 2,
  wrapRowGap: 3,
  todayBorder: 1.5,
  toComeBorder: 1,
  legendSwatch: 8,
  chipGlyph: 8,
  chipSize: 16,
  barHeight: 6,
  barRadius: 3,
  personRow: 56,
  avatar: 32,
  doneCheck: 28,
  legendMinHeight: 30,
} as const;

/** Home Goal progress ring (DESIGN-LANGUAGE.md §3). Same size on every layout. */
export const progressRing = {
  diameter: spacing.huge,
  fillStroke: 4,
  trackStroke: 2,
  gapPt: 2,
  gapDeg: 8,
  tickCount: 90,
  rowHeight: 68,
  titleGap: spacing.md,
} as const;

export const size = {
  hit: 44,
  control: 48,
  primary: 52,
  iconButton: 36,
  avatars: {
    xs: 24,
    sm: 36,
    md: 44,
    lg: 64,
  },
  highlightBadge: 28,
  icon: {
    md: 20,
    sm: 16,
  },
} as const;

export const controls = {
  buttonHeight: 52,
  inputHeight: 50,
} as const;

export const fonts = {
  regular: "Barlow_400Regular",
  medium: "Barlow_500Medium",
  semibold: "Barlow_600SemiBold",
  bold: "Barlow_700Bold",
  display: "BarlowCondensed_700Bold",
} as const;

/** Local display sizes from Challenges SPEC §4.5 (not type.* tokens). */
export const checkInType = {
  cardTitle: { fontFamily: fonts.display, fontSize: 18, lineHeight: 22 },
  previewTitle: { fontFamily: fonts.display, fontSize: 17, lineHeight: 21 },
  modalTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24 },
  kindTile: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  headerRule: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  headerStatus: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  leaderboardRule: { fontFamily: fonts.medium, fontSize: 10, lineHeight: 14 },
  toast: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
} as const;

/** Tabular figures for standings, stats, and the ring (DESIGN-LANGUAGE.md §2.2). */
export const tabularNums = { fontVariant: ["tabular-nums"] } as const;

/** Android extra font padding throws off vertical centering in fixed-height controls. */
export const androidFixedText = { includeFontPadding: false } as const;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 35, letterSpacing: 0, lineHeight: 39 },
  screenTitle: { fontFamily: fonts.display, fontSize: 29, letterSpacing: 0, lineHeight: 33 },
  title: { fontFamily: fonts.display, fontSize: 24, letterSpacing: 0, lineHeight: 29 },
  heading: { fontFamily: fonts.display, fontSize: 21, letterSpacing: 0, lineHeight: 25 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25 },
  section: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 23 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 23 },
  bodySmall: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  ringLabel: {
    fontFamily: fonts.display,
    fontSize: 14,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
  },
  eyebrow: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.1, lineHeight: 18 },
  /** Weekday letters. Bold 12; the shared steps jump from micro 11 to label 13. */
  calendarWeekday: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 18 },
  micro: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, includeFontPadding: false },
  button: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20, includeFontPadding: false },
} as const;
