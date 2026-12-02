import { createRng, getPuzzleSeed, rngRange } from './rng';
import { type CubeCoord } from './sculpture';
import { GRID_SIZE, parseSilhouetteGrid, type SilhouetteDef } from './silhouette';

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

export type OrientationDeg = {
  yaw: number;
  pitch: number;
};

/**
 * Projects a cube sculpture onto a 16x16 XY grid using turntable Euler YXZ
 * (yaw around Y, then pitch around X, roll = 0).
 * Each cube is rasterized as a 1x1 square in XY at its rotated center.
 */
export function projectSculptureToGrid(
  cubes: readonly CubeCoord[],
  yawDeg: number,
  pitchDeg: number
): Uint8Array {
  const out = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const yaw = yawDeg * DEG_TO_RAD;
  const pitch = pitchDeg * DEG_TO_RAD;

  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const half = (GRID_SIZE - 1) / 2;

  for (let i = 0; i < cubes.length; i += 1) {
    const c = cubes[i];
    if (!c) continue;

    // Rotate around Y (yaw)
    const x1 = c.x * cy + c.z * sy;
    const z1 = -c.x * sy + c.z * cy;
    const y1 = c.y;

    // Rotate around X (pitch)
    const y2 = y1 * cp - z1 * sp;

    const gx = Math.round(x1 + half);
    const gy = Math.round(half - y2);

    if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
      out[gy * GRID_SIZE + gx] = 1;
    }
  }

  return out;
}

/**
 * Computes Intersection-over-Union between two binary 16x16 grids.
 */
export function computeGridIoU(a: Uint8Array, b: Uint8Array): number {
  let intersection = 0;
  let union = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const va = a[i] === 1;
    const vb = b[i] === 1;
    if (va && vb) intersection += 1;
    if (va || vb) union += 1;
  }
  return union === 0 ? 0 : intersection / union;
}

/**
 * Computes the IoU of a sculpture's projection at (yawDeg, pitchDeg) against a silhouette.
 */
export function computeSculptureIoU(
  cubes: readonly CubeCoord[],
  silhouette: SilhouetteDef,
  yawDeg: number,
  pitchDeg: number
): number {
  const target = parseSilhouetteGrid(silhouette.grid);
  const projected = projectSculptureToGrid(cubes, yawDeg, pitchDeg);
  return computeGridIoU(projected, target);
}

/**
 * Picks a deterministic initial orientation (SRS section 5.3):
 * yaw in ±[70°, 150°], pitch in ±[20°, 45°], with initial IoU <= 0.5.
 */
export function pickInitialOrientation(
  cubes: readonly CubeCoord[],
  silhouette: SilhouetteDef,
  cycle = 0
): OrientationDeg {
  const rng = createRng(getPuzzleSeed(silhouette.id, cycle) ^ 0x9e3779b9);

  let best: OrientationDeg = { yaw: 110, pitch: 30 };
  let bestIoU = 1;

  for (let attempt = 0; attempt < 300; attempt += 1) {
    const yawSign = rng() < 0.5 ? -1 : 1;
    const pitchSign = rng() < 0.5 ? -1 : 1;
    const yaw = yawSign * rngRange(rng, 70, 150);
    const pitch = pitchSign * rngRange(rng, attempt < 100 ? 20 : 38, 45);
    const iou = computeSculptureIoU(cubes, silhouette, yaw, pitch);
    if (iou < bestIoU) {
      bestIoU = iou;
      best = { yaw, pitch };
    }
    if (iou <= 0.5) {
      return { yaw, pitch };
    }
  }

  for (const yawSign of [-1, 1]) {
    for (const pitchSign of [-1, 1]) {
      for (let y = 70; y <= 150; y += 5) {
        for (let p = 25; p <= 45; p += 5) {
          const yaw = yawSign * y;
          const pitch = pitchSign * p;
          const iou = computeSculptureIoU(cubes, silhouette, yaw, pitch);
          if (iou < bestIoU) {
            bestIoU = iou;
            best = { yaw, pitch };
          }
          if (iou <= 0.5) {
            return { yaw, pitch };
          }
        }
      }
    }
  }

  return best;
}
