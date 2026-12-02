import { DEG_TO_RAD, RAD_TO_DEG } from './projection';

export const MAX_BLUR_PX = 14;
export const LOCK_ANGLE_DEG = 5;
export const LOCK_IOU_THRESHOLD = 0.94;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Wraps an angle in degrees to [-180, 180].
 */
export function normalizeAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

/**
 * Computes the 3D geodesic angular distance (in degrees) between the current
 * turntable orientation (yaw, pitch) and the solution (0, 0).
 * Using the rotation angle of Ry(yaw) * Rx(pitch) from identity guarantees
 * strict monotonicity as yaw -> 0 and pitch -> 0.
 */
export function computeAngularDistanceDeg(yawDeg: number, pitchDeg: number): number {
  const y = normalizeAngleDeg(yawDeg) * DEG_TO_RAD;
  const p = clamp(pitchDeg, -80, 80) * DEG_TO_RAD;

  // Trace of R = Ry(y) * Rx(p):
  // trace = cos(y) + cos(p) + cos(y)*cos(p)
  // cos(theta) = (trace - 1) / 2
  const cosTheta = clamp((Math.cos(y) + Math.cos(p) + Math.cos(y) * Math.cos(p) - 1) / 2, -1, 1);
  return Math.acos(cosTheta) * RAD_TO_DEG;
}

export type FocusState = {
  distanceDeg: number;
  /** Normalized focus in [0, 1], 1 = perfectly sharp. */
  focus: number;
  /** Blur in CSS pixels in [0, 14]. */
  blurPx: number;
};

/**
 * Computes focus and blur (SRS section 5.4):
 * f = clamp(1 - d / R, 0, 1)^2
 * blur = (1 - f) * 14
 */
export function computeFocusState(
  yawDeg: number,
  pitchDeg: number,
  focusRadiusDeg: number
): FocusState {
  const distanceDeg = computeAngularDistanceDeg(yawDeg, pitchDeg);
  const linear = clamp(1 - distanceDeg / focusRadiusDeg, 0, 1);
  const focus = linear * linear;
  const blurPx = (1 - focus) * MAX_BLUR_PX;
  return { distanceDeg, focus, blurPx };
}

export function isSolvedOrientation(
  distanceDeg: number,
  iou: number
): boolean {
  return distanceDeg < LOCK_ANGLE_DEG || iou >= LOCK_IOU_THRESHOLD;
}
