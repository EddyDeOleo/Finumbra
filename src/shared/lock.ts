import { computeAngularDistanceDeg, isSolvedOrientation, normalizeAngleDeg } from './focus';
import { computeSculptureIoU } from './projection';
import type { CubeCoord } from './sculpture';
import type { SilhouetteDef } from './silhouette';

/** Pitch is clamped to this range by the client controls (SRS FR-03). */
export const MAX_PITCH_DEG = 80;

/**
 * Server-side lock check. Recomputes, with the same shared code the client uses,
 * whether the claimed final orientation really locks the shadow
 * (under 5 degrees from the solution or IoU of at least 0.94).
 *
 * Limit: the server cannot see the player's path. Orientation (0, 0) always solves
 * every puzzle, so this rejects honest mistakes and lazy forgeries, not a cheater
 * who knows that.
 */
export function verifyLock(
  silhouette: SilhouetteDef,
  cubes: readonly CubeCoord[],
  yawDeg: unknown,
  pitchDeg: unknown
): boolean {
  if (typeof yawDeg !== 'number' || typeof pitchDeg !== 'number') return false;
  if (!Number.isFinite(yawDeg) || !Number.isFinite(pitchDeg)) return false;
  if (Math.abs(pitchDeg) > MAX_PITCH_DEG + 1e-6) return false;
  const yaw = normalizeAngleDeg(yawDeg);
  const distance = computeAngularDistanceDeg(yaw, pitchDeg);
  const iou = computeSculptureIoU(cubes, silhouette, yaw, pitchDeg);
  return isSolvedOrientation(distance, iou);
}