/**
 * Pull-cord clearance against the sculpture. Pure functions shared by the
 * splash/game renderer and the unit tests.
 *
 * The sculpture's worst-case bounds are the perspective-projected bounding
 * sphere of the cubes (rotation-invariant, so it already covers the whole
 * sway and parallax ranges) plus the maximum vertical bob top and bottom, so
 * the check holds at every moment of the animation with margin.
 * Conflicts resolve in order: (a) shorten the visible pull length toward
 * 24px, (b) shift the sculpture group down by up to 12% of the room height,
 * (c) scale it about the plinth base by at most 10%. Later steps keep the
 * earlier ones. The lamp body must never overlap the sculpture bounds.
 */
import { boxGap, boxesOverlap, LAMP_SVG_H, LAMP_SVG_W } from './brackets';
import type { CubeCoord } from './sculpture';

export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
};

/** Current knot-to-bead length in the pull-cord art. */
export const CORD_PULL_DEFAULT = 47;
/** Shortest visible pull length: 24px below the knot. */
export const CORD_PULL_MIN = 24;
/** Bead circle r7 plus its stroke, in room px (the art is 1 unit = 1px). */
export const CORD_BEAD_OUTER_R = 8;
/** How far the bead travels down on a pull. */
export const CORD_PULL_TRAVEL = 11;
/** Required clearance between the bead and the sculpture bounds. */
export const CORD_SCULPT_GAP = 12;
/** Maximum vertical bob of the splash canvas. */
export const CORD_BOB_PX = 6;
/** Maximum downward sculpture shift, as a fraction of room height. */
export const CORD_MAX_SHIFT_FRAC = 0.12;
/** Minimum sculpture scale when resolving a conflict. */
export const CORD_MIN_SCALE = 0.9;
/** Half space-diagonal of the 1.08 outline hull cubes. */
export const HULL_HALF_DIAG = (1.08 * Math.sqrt(3)) / 2;
/** Camera half field of view in degrees (scene.ts uses fov 36). */
export const CAMERA_HALF_FOV_DEG = 18;

const EPS = 1e-9;

/** Rendered px per world unit at the origin plane (mirrors scene.ts). */
export function viewPxPerUnit(canvasW: number, canvasH: number, distance: number): number {
  return (
    Math.min(canvasW, canvasH) / 2 / (distance * Math.tan((CAMERA_HALF_FOV_DEG * Math.PI) / 180))
  );
}

/** Bounding-sphere radius of cube centers plus the hull half-diagonal. */
export function sculptureSphereRadiusUnits(cubes: readonly CubeCoord[]): number {
  let m = 0;
  for (const c of cubes) {
    m = Math.max(m, Math.sqrt(c.x * c.x + c.y * c.y + c.z * c.z));
  }
  return m + HULL_HALF_DIAG;
}

export type SculptBoundsInput = {
  cubes: readonly CubeCoord[];
  /** Scene canvas box in room px (the sculpture centers on it). */
  canvas: Box;
  /** Camera distance used for this screen (scene.ts). */
  distance: number;
  bobPx: number;
};

/**
 * Worst-case sculpture bounds in room px: the perspective-projected bounding
 * sphere plus the full bob travel top and bottom. The sphere is
 * rotation-invariant, so it already covers the whole sway (±6° yaw, ±4°
 * pitch) and parallax (±8°) ranges at every moment — no arc-length margin is
 * added on top, since that double-counts rotation and provably cannot fit a
 * 290px room.
 */
export function sculptureWorstBounds(input: SculptBoundsInput): Box {
  const units = sculptureSphereRadiusUnits(input.cubes);
  const pxPerUnit = viewPxPerUnit(input.canvas.w, input.canvas.h, input.distance);
  const t = Math.min(0.999, units / input.distance);
  const rPx = (pxPerUnit * units) / Math.sqrt(1 - t * t);
  const cx = input.canvas.x + input.canvas.w / 2;
  const cy = input.canvas.y + input.canvas.h / 2;
  return {
    x: cx - rPx,
    y: cy - rPx - input.bobPx,
    w: 2 * rPx,
    h: 2 * rPx + 2 * input.bobPx,
  };
}

/** Lamp anchor (SVG units) mapped onto the measured lamp box. */
export function cordAnchorRoom(
  lampBox: Box,
  anchor: { x: number; y: number }
): { x: number; y: number } {
  return {
    x: lampBox.x + (anchor.x / LAMP_SVG_W) * lampBox.w,
    y: lampBox.y + (anchor.y / LAMP_SVG_H) * lampBox.h,
  };
}

export type CordResolution = 'none' | 'a' | 'b' | 'c' | 'failed';

export type CordClearanceInput = {
  room: Box;
  anchor: { x: number; y: number };
  pullLen: number;
  travel: number;
  sculpt: Box;
  lampBody: Box;
  /** Scale origin: the plinth base center, in room px. */
  floorBase: { x: number; y: number };
};

export type CordClearanceResult = {
  /** Lowest bead point at full pull. */
  beadLow: { x: number; y: number };
  clearance: number;
  pullLen: number;
  dy: number;
  scale: number;
  resolution: CordResolution;
  sculptMoved: Box;
};

function beadBox(anchor: { x: number; y: number }, pullLen: number, travel: number): Box {
  return {
    x: anchor.x - CORD_BEAD_OUTER_R,
    y: anchor.y + pullLen - CORD_BEAD_OUTER_R,
    w: CORD_BEAD_OUTER_R * 2,
    h: CORD_BEAD_OUTER_R * 2 + travel,
  };
}

function offsetBox(box: Box, dx: number, dy: number): Box {
  return { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
}

function scaleBoxAbout(box: Box, base: { x: number; y: number }, s: number): Box {
  return {
    x: base.x + (box.x - base.x) * s,
    y: base.y + (box.y - base.y) * s,
    w: box.w * s,
    h: box.h * s,
  };
}

/**
 * Resolve bead-vs-sculpture clearance. Tries, in order: full pull length,
 * (a) shortening toward 24px, (b) shifting down up to 12% of the room height,
 * (c) scaling about the plinth base down to 0.9 combined with the shift.
 * Later steps keep the earlier ones; padding, shift and scale move in whole
 * px / hundredth steps so the renderer applies exact values.
 */
export function resolveCordClearance(input: CordClearanceInput): CordClearanceResult {
  const { room, anchor, travel, lampBody, floorBase } = input;
  const { sculpt } = input;
  const maxDy = Math.floor(CORD_MAX_SHIFT_FRAC * room.h);
  // No bottom containment: the worst-case bottom already reaches past the
  // room edge on short rooms before any resolution (real pixels clip at the
  // canvas edge, pre-existing), while the task bounds the shift to 12% of the
  // room height and the scale to 0.9.
  const clean = (pullLen: number, moved: Box): boolean =>
    boxGap(beadBox(anchor, pullLen, travel), moved) >= CORD_SCULPT_GAP - EPS &&
    !boxesOverlap(moved, lampBody);
  const finish = (
    pullLen: number,
    dy: number,
    scale: number,
    resolution: CordResolution,
    moved: Box
  ): CordClearanceResult => ({
    beadLow: { x: anchor.x, y: anchor.y + pullLen + CORD_BEAD_OUTER_R + travel },
    clearance: boxGap(beadBox(anchor, pullLen, travel), moved),
    pullLen,
    dy,
    scale,
    resolution,
    sculptMoved: moved,
  });

  // (a) Shorten the pull, longest first.
  const startLen = Math.min(input.pullLen, CORD_PULL_DEFAULT);
  for (let len = startLen; len >= CORD_PULL_MIN; len -= 1) {
    if (clean(len, sculpt)) {
      return finish(len, 0, 1, len >= input.pullLen ? 'none' : 'a', sculpt);
    }
  }
  // (b) Shift down, least first.
  for (let dy = 1; dy <= maxDy; dy += 1) {
    const moved = offsetBox(sculpt, 0, dy);
    if (clean(CORD_PULL_MIN, moved)) {
      return finish(CORD_PULL_MIN, dy, 1, 'b', moved);
    }
  }
  // (c) Least shrink first, and for each the least shift.
  for (let s100 = 99; s100 >= 90; s100 -= 1) {
    const s = s100 / 100;
    for (let dy = 0; dy <= maxDy; dy += 1) {
      const moved = offsetBox(scaleBoxAbout(sculpt, floorBase, s), 0, dy);
      if (clean(CORD_PULL_MIN, moved)) {
        return finish(CORD_PULL_MIN, dy, s, 'c', moved);
      }
    }
  }
  return finish(CORD_PULL_MIN, 0, 1, 'failed', sculpt);
}
