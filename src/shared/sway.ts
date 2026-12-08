import { clamp, computeAngularDistanceDeg, normalizeAngleDeg } from './focus';

/**
 * Intro sway. Before the first real input the sculpture sways gently around its
 * start orientation instead of spinning: a full spin sweeps the yaw through 0,
 * where the shadow becomes recognizable for free. The sway amplitude is small,
 * and applySway scales any offset back toward the start orientation when it
 * would come within SWAY_MIN_DISTANCE_DEG of the solution, so the invariant
 * holds structurally for every puzzle, including practice seeds.
 */

/** Minimum angular distance from the solution while swaying. */
export const SWAY_MIN_DISTANCE_DEG = 35;

/** Sway amplitude around the start orientation. */
export const SWAY_YAW_AMPLITUDE_DEG = 6;
export const SWAY_PITCH_AMPLITUDE_DEG = 4;

/** Incommensurate periods so the path wanders instead of retracing one ellipse. */
export const SWAY_YAW_PERIOD_S = 5.2;
export const SWAY_PITCH_PERIOD_S = 7.1;

export type SwayOffset = {
  dYaw: number;
  dPitch: number;
};

export type SwayOrientation = {
  yaw: number;
  pitch: number;
};

/** Offset from the start orientation after elapsedMs of swaying. */
export function swayOffset(elapsedMs: number, phaseS = 0): SwayOffset {
  const t = elapsedMs / 1000 + phaseS;
  return {
    dYaw: Math.sin((t / SWAY_YAW_PERIOD_S) * Math.PI * 2) * SWAY_YAW_AMPLITUDE_DEG,
    dPitch:
      Math.sin((t / SWAY_PITCH_PERIOD_S) * Math.PI * 2 + 1.1) * SWAY_PITCH_AMPLITUDE_DEG,
  };
}

/**
 * Applies an offset (sway, parallax, or both) to a start orientation, scaling
 * the offset back toward zero until the result is at least SWAY_MIN_DISTANCE_DEG
 * from the solution. The start orientation itself is always at least that far
 * (initial yaw is never within 70 degrees of 0), so scaling to zero is safe.
 */
export function applySway(
  baseYaw: number,
  basePitch: number,
  dYaw: number,
  dPitch: number
): SwayOrientation {
  let scale = 1;
  let yaw = normalizeAngleDeg(baseYaw + dYaw);
  let pitch = clamp(basePitch + dPitch, -80, 80);
  while (scale > 0.001 && computeAngularDistanceDeg(yaw, pitch) < SWAY_MIN_DISTANCE_DEG) {
    scale *= 0.5;
    yaw = normalizeAngleDeg(baseYaw + dYaw * scale);
    pitch = clamp(basePitch + dPitch * scale, -80, 80);
  }
  return { yaw, pitch };
}

/**
 * The lock may only be attempted after real player input, never while the
 * sway is still running, even if the orientation were near the solution.
 */
export function canAttemptLock(solved: boolean, hasInteracted: boolean, swaying: boolean): boolean {
  return !solved && hasInteracted && !swaying;
}
