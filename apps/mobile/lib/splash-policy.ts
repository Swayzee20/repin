/** How long the root layout may wait for Sideline (Barlow) before showing system fonts. */
export const FONT_GATE_MS = 2_500;

/** Splash stays up only while fonts are still in flight with no error and no timeout. */
export function shouldRevealApp(input: {
  fontError: unknown;
  fontsLoaded: boolean;
  timedOut: boolean;
}) {
  return input.fontsLoaded || Boolean(input.fontError) || input.timedOut;
}
