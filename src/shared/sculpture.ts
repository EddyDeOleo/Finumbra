import { getDifficultyForDayOfWeek, type DifficultyConfig } from './difficulty';
import { createRng, getPuzzleSeed, rngInt, rngRange } from './rng';
import { GRID_SIZE, parseSilhouetteGrid, type SilhouetteDef } from './silhouette';

export const MAX_SCULPTURE_CUBES = 400;

export type CubeCoord = {
  x: number;
  y: number;
  z: number;
};

export type Sculpture = {
  puzzleId: string;
  cycle: number;
  seed: number;
  difficulty: DifficultyConfig;
  cubes: readonly CubeCoord[];
};

/**
 * Generates a 2D smooth value-noise field on a 16x16 grid using bilinear interpolation
 * of a coarse 4x4 seeded grid.
 */
function createSmoothNoiseField(rng: () => number): Float64Array {
  const coarseSize = 5;
  const coarse = new Float64Array(coarseSize * coarseSize);
  for (let i = 0; i < coarse.length; i += 1) {
    coarse[i] = rngRange(rng, -1, 1);
  }

  const field = new Float64Array(GRID_SIZE * GRID_SIZE);
  for (let y = 0; y < GRID_SIZE; y += 1) {
    const gy = (y / (GRID_SIZE - 1)) * (coarseSize - 1);
    const y0 = Math.floor(gy);
    const y1 = Math.min(coarseSize - 1, y0 + 1);
    const ty = gy - y0;
    const sy = ty * ty * (3 - 2 * ty);

    for (let x = 0; x < GRID_SIZE; x += 1) {
      const gx = (x / (GRID_SIZE - 1)) * (coarseSize - 1);
      const x0 = Math.floor(gx);
      const x1 = Math.min(coarseSize - 1, x0 + 1);
      const tx = gx - x0;
      const sx = tx * tx * (3 - 2 * tx);

      const c00 = coarse[y0 * coarseSize + x0] ?? 0;
      const c10 = coarse[y0 * coarseSize + x1] ?? 0;
      const c01 = coarse[y1 * coarseSize + x0] ?? 0;
      const c11 = coarse[y1 * coarseSize + x1] ?? 0;

      const nx0 = c00 + (c10 - c00) * sx;
      const nx1 = c01 + (c11 - c01) * sx;
      field[y * GRID_SIZE + x] = nx0 + (nx1 - nx0) * sy;
    }
  }
  return field;
}

/**
 * Builds a cube sculpture from a 16x16 silhouette (SRS section 5.2).
 * Projecting along Z at (yaw=0, pitch=0) recovers the exact silhouette.
 */
export function generateSculpture(
  silhouette: SilhouetteDef,
  cycle = 0,
  difficultyOverride?: DifficultyConfig
): Sculpture {
  const difficulty = difficultyOverride ?? getDifficultyForDayOfWeek(silhouette.dayOfWeek);
  const seed = getPuzzleSeed(silhouette.id, cycle);
  const rng = createRng(seed);
  const cells = parseSilhouetteGrid(silhouette.grid);
  const noise = createSmoothNoiseField(rng);

  const half = (GRID_SIZE - 1) / 2;
  const cubes: CubeCoord[] = [];
  const columnMeta: { x: number; y: number; z0: number; t: number }[] = [];

  let totalCubes = 0;
  for (let gy = 0; gy < GRID_SIZE; gy += 1) {
    for (let gx = 0; gx < GRID_SIZE; gx += 1) {
      if (cells[gy * GRID_SIZE + gx] !== 1) continue;

      const nVal = noise[gy * GRID_SIZE + gx] ?? 0;
      let z0 = Math.round(nVal * difficulty.depthZ);
      // Random jumps in ~25% of columns so the silhouette isn't trivially readable from side views.
      if (rng() < 0.25) {
        z0 = rngInt(rng, -difficulty.depthZ, difficulty.depthZ);
      }

      const t = difficulty.maxThicknessT > 1 ? rngInt(rng, 1, difficulty.maxThicknessT) : 1;
      columnMeta.push({ x: gx - half, y: half - gy, z0, t });
      totalCubes += t;
    }
  }

  // Enforce MAX_SCULPTURE_CUBES (400) while preserving every column's presence.
  if (totalCubes > MAX_SCULPTURE_CUBES) {
    let excess = totalCubes - MAX_SCULPTURE_CUBES;
    for (let i = columnMeta.length - 1; i >= 0 && excess > 0; i -= 1) {
      const col = columnMeta[i];
      if (!col) continue;
      if (col.t > 1) {
        const drop = Math.min(col.t - 1, excess);
        col.t -= drop;
        excess -= drop;
      }
    }
  }

  for (const col of columnMeta) {
    for (let k = 0; k < col.t; k += 1) {
      cubes.push({ x: col.x, y: col.y, z: col.z0 + k });
    }
  }

  return {
    puzzleId: silhouette.id,
    cycle,
    seed,
    difficulty,
    cubes,
  };
}
