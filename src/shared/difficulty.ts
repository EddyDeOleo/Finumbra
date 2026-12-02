/**
 * Weekly difficulty configuration (SRS section 5.5 + Group B tuning).
 */

export type DifficultyConfig = {
  /** Depth range Z: columns start in [-Z, +Z]. */
  depthZ: number;
  /** Maximum column thickness T (1..T cubes per filled cell). */
  maxThicknessT: number;
  /** Focus falloff radius R in degrees. */
  focusRadiusDeg: number;
  /** Seconds before the Peek button unlocks. */
  peekDelaySeconds: number;
  /** Par time in seconds for star rating. */
  parSeconds: number;
  /** Whether the day features an ambiguous silhouette. */
  ambiguous: boolean;
  /** Human-readable label for the difficulty tier. */
  label: string;
};

const MON_TUE: DifficultyConfig = {
  depthZ: 2,
  maxThicknessT: 1,
  focusRadiusDeg: 48,
  peekDelaySeconds: 30,
  parSeconds: 25,
  ambiguous: false,
  label: 'Gentle',
};

const WED_THU: DifficultyConfig = {
  depthZ: 3,
  maxThicknessT: 1,
  focusRadiusDeg: 40,
  peekDelaySeconds: 45,
  parSeconds: 35,
  ambiguous: false,
  label: 'Steady',
};

const FRI_SAT: DifficultyConfig = {
  depthZ: 5,
  maxThicknessT: 2,
  focusRadiusDeg: 32,
  peekDelaySeconds: 45,
  parSeconds: 45,
  ambiguous: false,
  label: 'Tricky',
};

const SUNDAY: DifficultyConfig = {
  depthZ: 6,
  maxThicknessT: 3,
  focusRadiusDeg: 26,
  peekDelaySeconds: 45,
  parSeconds: 60,
  ambiguous: true,
  label: 'Mystery',
};

/**
 * Returns difficulty config for JS Date.getUTCDay() (0 = Sunday .. 6 = Saturday).
 */
export function getDifficultyForDayOfWeek(dayOfWeek: number): DifficultyConfig {
  const normalized = ((dayOfWeek % 7) + 7) % 7;
  if (normalized === 0) return SUNDAY;
  if (normalized === 1 || normalized === 2) return MON_TUE;
  if (normalized === 3 || normalized === 4) return WED_THU;
  return FRI_SAT;
}

/**
 * Computes 0..3 stars from solve time, par time, and Peek usage.
 */
export function computeStars(timeMs: number, parSeconds: number, usedPeek: boolean): number {
  const timeSec = timeMs / 1000;
  let stars = 1;
  if (timeSec <= parSeconds) {
    stars = 3;
  } else if (timeSec <= parSeconds * 2) {
    stars = 2;
  }
  if (usedPeek) {
    stars = Math.max(0, stars - 1);
  }
  return stars;
}

/** Assist: seconds between focus-radius growth steps once 2x par has passed. */
export const ASSIST_STEP_SECONDS = 30;
/** Assist: fractional growth of the base radius per step. */
export const ASSIST_GROWTH_PER_STEP = 0.25;
/** Assist: the effective radius never exceeds this multiple of the base radius. */
export const ASSIST_MAX_MULTIPLIER = 2;

/**
 * Effective focus radius with the silent time assist. Nothing changes until
 * elapsed time passes 2x par; then the radius grows by 25% of the base value
 * every 30 seconds (first step at 2x par + 30s), capped at 2x the base radius.
 */
export function getEffectiveFocusRadius(
  baseRadiusDeg: number,
  parSeconds: number,
  elapsedSeconds: number
): number {
  const over = elapsedSeconds - parSeconds * 2;
  if (over < ASSIST_STEP_SECONDS) return baseRadiusDeg;
  const steps = Math.floor(over / ASSIST_STEP_SECONDS);
  const multiplier = Math.min(ASSIST_MAX_MULTIPLIER, 1 + ASSIST_GROWTH_PER_STEP * steps);
  return baseRadiusDeg * multiplier;
}