/**
 * Splash parallax targets. Presentation only: the splash never shows the shadow closer to the
 * solution than it did before the parallax. The solution is pitch 0, and the lowest pitch the
 * splash ever showed is MIN_SPLASH_PITCH_DEG.
 */

export const MIN_SPLASH_PITCH_DEG = 28;
export const BASE_SPLASH_PITCH_DEG = 36;
export const PARALLAX_DEG = 8;

export type ParallaxInput = {
  reduced: boolean;
  /** True for a device with a hovering mouse. Touch devices get the slow automatic sway. */
  hoverMouse: boolean;
  cursorSeen: boolean;
  /** Cursor position in [-1, 1] across the window. */
  cursorX: number;
  cursorY: number;
  timeMs: number;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Yaw and pitch offsets in degrees, each within plus or minus PARALLAX_DEG. */
export function parallaxTarget(input: ParallaxInput): [number, number] {
  if (input.reduced) return [0, 0];
  if (input.hoverMouse) {
    if (!input.cursorSeen) return [0, 0];
    return [clamp(input.cursorX, -1, 1) * PARALLAX_DEG, clamp(input.cursorY, -1, 1) * PARALLAX_DEG];
  }
  const t = input.timeMs / 1000;
  return [Math.sin(t / 3.1) * PARALLAX_DEG, Math.sin(t / 4.3 + 1.2) * PARALLAX_DEG];
}

/** The pitch the splash draws. Never below MIN_SPLASH_PITCH_DEG, whatever the offset. */
export function splashPitch(offsetPitchDeg: number): number {
  return Math.max(MIN_SPLASH_PITCH_DEG, BASE_SPLASH_PITCH_DEG + clamp(offsetPitchDeg, -PARALLAX_DEG, PARALLAX_DEG));
}