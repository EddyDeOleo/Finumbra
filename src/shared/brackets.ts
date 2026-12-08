/**
 * Viewfinder bracket geometry. Pure functions shared by the game renderer and
 * the unit tests.
 *
 * The bracket frame hugs the shadow FIGURE (not the canvas): the figure box
 * inflated by a padding p with 16px minimum and 28px preferred, never more.
 * The closing animation interpolates the viewfinder box from a rest box (the
 * frame grown up to 10px, clamped to the wall) to the frame as focus rises,
 * so the shadow-to-bracket gap never falls below 16px at any t.
 *
 * The frame keeps 10px of clearance from the lamp body and stays outside the
 * lamp cord. Conflicts resolve in order: (a) shrink p toward 16px on the
 * conflicting side, (b) translate shadow and frame down by up to 12% of the
 * wall height, (c) scale the shadow down by at most 10%, (d) move the lamp
 * anchor horizontally within the wall.
 *
 * The game renderer resolves once per layout from measured rects, applies any
 * dy/scale/lampDx as CSS overrides, then positions the viewfinder box every
 * frame from the live projection mask. This module is the single source for
 * the constants and the verifier for the geometry.
 */
import { GRID_SIZE } from './silhouette';

/** Minimum clearance between the shadow figure and the bracket strokes. */
export const MIN_BRACKET_GAP = 16;

/** Preferred frame padding; resolution only ever shrinks it toward 16. */
export const PREF_BRACKET_GAP = 28;

/** Rest box growth past the frame, per side, clamped to the wall. */
export const BRACKET_REST_GROW = 10;

/** Bracket corner box size, matching the .vf width/height. */
export const BRACKET_SIZE = 22;

/**
 * Canvas wall-fit standoff: the shadow fit reserves this around the canvas so
 * the frame and rest boxes have room. Mirrored by the --sh fit terms in CSS.
 */
export const BRACKET_FIT_STANDOFF = 26;

/** Minimum clearance between the bracket frame and the lamp body. */
export const LAMP_FRAME_GAP = 10;

/** Maximum downward shadow translation, as a fraction of wall height. */
export const MAX_SHADOW_SHIFT_FRAC = 0.12;

/** Minimum shadow scale when resolving a lamp conflict. */
export const MIN_SHADOW_SCALE = 0.9;

/** Bulb height as a fraction of lamp height (bulb at SVG y=106 of 116). */
export const BULB_Y_FRACTION = 106 / 116;

/** Cut-paper render pad as a fraction of canvas size (see wall.ts). */
export const SHADOW_RENDER_PAD_FRACTION = 0.06;

/** Lamp anchor x as a fraction of wall width, mirroring the room CSS. */
export const PLAYING_LAMP_X_FRAC = 0.3;
export const ENDED_LAMP_X_FRAC = 0.22;

/** Lamp SVG viewBox dimensions shared by every lamp drawing. */
export const LAMP_SVG_W = 60;
export const LAMP_SVG_H = 116;

/** Suspension braid x-range in lamp SVG units (shared braid rect). */
export const CORD_SVG_X = 28;
export const CORD_SVG_W = 4;

export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type RoomMode = 'playing' | 'ended';

export type ShadowBoxInput = {
  wallW: number;
  wallH: number;
  mode: RoomMode;
};

export type ShadowBoxResult = {
  /** Shadow canvas box in wall px. */
  box: Box;
  /** Fitted size relative to the unfitted size (1 = no scaling). */
  scale: number;
  /** Bulb height in wall px, for lamp-derived layout. */
  bulbY: number;
  /** Lamp height in wall px. */
  lampH: number;
};

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/**
 * Shadow canvas box, mirroring the room CSS variables:
 * lamp-h = clamp(60px, 22cqh, 112px), bulb-y = lamp-h * 106/116,
 * sh-top = bulb-y + 3cqh, sh-cx = 71cqw (playing) / 50cqw (ended),
 * sh-bottom = 68cqh (playing) / 95cqh (ended), and sh is the minimum of the
 * width share, the vertical span, and the canvas fit terms.
 */
export function computeShadowBox(input: ShadowBoxInput): ShadowBoxResult {
  const { wallW, wallH } = input;
  const lampH = clamp(0.22 * wallH, 60, 112);
  const bulbY = lampH * BULB_Y_FRACTION;
  const shTop = bulbY + 0.03 * wallH;
  const shCx = (input.mode === 'ended' ? 0.5 : 0.71) * wallW;
  const shBottom = (input.mode === 'ended' ? 0.95 : 0.68) * wallH;
  const unfitted = Math.min(0.54 * wallW, shBottom - shTop);
  const size = Math.min(
    unfitted,
    2 * (wallW - shCx - BRACKET_FIT_STANDOFF),
    2 * (shCx - BRACKET_FIT_STANDOFF),
    wallH - shTop - BRACKET_FIT_STANDOFF
  );
  return {
    box: { x: shCx - size / 2, y: shTop, w: size, h: size },
    scale: unfitted <= 0 ? 1 : size / unfitted,
    bulbY,
    lampH,
  };
}

/** Grid-cell bounding box of the filled silhouette cells. */
export function figureCellBox(grid: readonly string[]): Box {
  let c0 = GRID_SIZE;
  let r0 = GRID_SIZE;
  let c1 = -1;
  let r1 = -1;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    const row = grid[r] ?? '';
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (row[c] === '#') {
        if (c < c0) c0 = c;
        if (r < r0) r0 = r;
        if (c > c1) c1 = c;
        if (r > r1) r1 = r;
      }
    }
  }
  if (c1 < 0) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: c0, y: r0, w: c1 - c0 + 1, h: r1 - r0 + 1 };
}

/** Grid-cell bounding box of a live projection mask (1 = filled). */
export function figureMaskBox(mask: Uint8Array): Box {
  let c0 = GRID_SIZE;
  let r0 = GRID_SIZE;
  let c1 = -1;
  let r1 = -1;
  for (let i = 0; i < mask.length; i += 1) {
    if ((mask[i] ?? 0) === 1) {
      const c = i % GRID_SIZE;
      const r = Math.floor(i / GRID_SIZE);
      if (c < c0) c0 = c;
      if (r < r0) r0 = r;
      if (c > c1) c1 = c;
      if (r > r1) r1 = r;
    }
  }
  if (c1 < 0) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: c0, y: r0, w: c1 - c0 + 1, h: r1 - r0 + 1 };
}

/**
 * Cell box mapped to wall px through the same 6% pad and cell pitch the
 * cut-paper renderer uses, so the box matches the painted figure edges.
 */
export function figureCellsPx(cells: Box, canvas: Box): Box {
  const pad = canvas.w * SHADOW_RENDER_PAD_FRACTION;
  const cell = (canvas.w - pad * 2) / GRID_SIZE;
  return {
    x: canvas.x + pad + cells.x * cell,
    y: canvas.y + pad + cells.y * cell,
    w: cells.w * cell,
    h: cells.h * cell,
  };
}

/** Target-silhouette figure box in wall px. */
export function figureBoxPx(grid: readonly string[], canvas: Box): Box {
  return figureCellsPx(figureCellBox(grid), canvas);
}

/** True when the interiors intersect (touching edges do not count). */
export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Edge-to-edge distance between two boxes; 0 when they intersect. */
export function boxGap(a: Box, b: Box): number {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
  return Math.hypot(dx, dy);
}

/** True when inner lies fully inside outer (touching edges count as inside). */
export function boxInside(inner: Box, outer: Box): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w &&
    inner.y + inner.h <= outer.y + outer.h
  );
}

function rangesOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && b0 < a1;
}

function offsetBox(box: Box, dx: number, dy: number): Box {
  return { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
}

function scaleBox(box: Box, cx: number, cy: number, s: number): Box {
  return { x: cx + (box.x - cx) * s, y: cy + (box.y - cy) * s, w: box.w * s, h: box.h * s };
}

export type FramePadding = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type FrameResolution = 'none' | 'a' | 'b' | 'c' | 'd' | 'failed';

export type FrameInput = {
  wall: Box;
  lampBody: Box;
  cord: Box;
  shadow: Box;
  figure: Box;
};

export type FrameResult = {
  frame: Box;
  rest: Box;
  p: FramePadding;
  dy: number;
  scale: number;
  lampDx: number;
  resolution: FrameResolution;
  /** Minimum figure-to-frame padding (the shadow-to-bracket gap). */
  gap: number;
  lampClearance: number;
  shadowMoved: Box;
  figureMoved: Box;
  lampMoved: Box;
  cordMoved: Box;
};

/** Figure box inflated by per-side padding. */
export function inflateBox(fig: Box, p: FramePadding): Box {
  return { x: fig.x - p.left, y: fig.y - p.top, w: fig.w + p.left + p.right, h: fig.h + p.top + p.bottom };
}

const EPS = 1e-9;

function frameClean(frame: Box, lamp: Box, cord: Box, wall: Box, shadow: Box): boolean {
  return (
    boxGap(frame, lamp) >= LAMP_FRAME_GAP - EPS &&
    !boxesOverlap(frame, cord) &&
    boxInside(frame, wall) &&
    boxInside(shadow, wall)
  );
}

type Side = 'top' | 'right' | 'bottom' | 'left';

/**
 * Largest padding for one side that clears the lamp (10px), the cord
 * (outside) and the wall, given the current frame edges on the other axes.
 * May return less than 16 when that side alone cannot clear.
 */
function sideMaxP(
  side: Side,
  fig: Box,
  frame: Box,
  lamp: Box,
  cord: Box,
  wall: Box
): number {
  let max = PREF_BRACKET_GAP;
  if (side === 'top') {
    max = Math.min(max, fig.y - wall.y);
    if (rangesOverlap(frame.x, frame.x + frame.w, lamp.x - LAMP_FRAME_GAP, lamp.x + lamp.w + LAMP_FRAME_GAP)) {
      max = Math.min(max, fig.y - (lamp.y + lamp.h + LAMP_FRAME_GAP));
    }
    if (rangesOverlap(frame.x, frame.x + frame.w, cord.x, cord.x + cord.w)) {
      max = Math.min(max, fig.y - (cord.y + cord.h));
    }
  } else if (side === 'left') {
    max = Math.min(max, fig.x - wall.x);
    if (rangesOverlap(frame.y, frame.y + frame.h, lamp.y - LAMP_FRAME_GAP, lamp.y + lamp.h + LAMP_FRAME_GAP)) {
      max = Math.min(max, fig.x - (lamp.x + lamp.w + LAMP_FRAME_GAP));
    }
    if (rangesOverlap(frame.y, frame.y + frame.h, cord.y, cord.y + cord.h)) {
      max = Math.min(max, fig.x - (cord.x + cord.w));
    }
  } else if (side === 'right') {
    max = Math.min(max, wall.x + wall.w - (fig.x + fig.w));
    if (rangesOverlap(frame.y, frame.y + frame.h, lamp.y - LAMP_FRAME_GAP, lamp.y + lamp.h + LAMP_FRAME_GAP)) {
      max = Math.min(max, lamp.x - LAMP_FRAME_GAP - (fig.x + fig.w));
    }
    if (rangesOverlap(frame.y, frame.y + frame.h, cord.y, cord.y + cord.h)) {
      max = Math.min(max, cord.x - (fig.x + fig.w));
    }
  } else {
    max = Math.min(max, wall.y + wall.h - (fig.y + fig.h));
    if (rangesOverlap(frame.x, frame.x + frame.w, lamp.x - LAMP_FRAME_GAP, lamp.x + lamp.w + LAMP_FRAME_GAP)) {
      max = Math.min(max, lamp.y - LAMP_FRAME_GAP - (fig.y + fig.h));
    }
    if (rangesOverlap(frame.x, frame.x + frame.w, cord.x, cord.x + cord.w)) {
      max = Math.min(max, cord.y - (fig.y + fig.h));
    }
  }
  return max;
}

/**
 * Resolve the bracket frame against the lamp, cord and wall. Tries, in order:
 * preferred padding, (a) per-side padding reduction toward 16px, (b) downward
 * shadow translation, (c) shadow scaling, (d) horizontal lamp move. Each step
 * is attempted from the (a)-result so the report names the single step that
 * sufficed. Never returns padding below 16px.
 */
export function resolveFrame(input: FrameInput): FrameResult {
  const { wall, lampBody, cord, shadow, figure } = input;
  let p: FramePadding = {
    top: PREF_BRACKET_GAP,
    right: PREF_BRACKET_GAP,
    bottom: PREF_BRACKET_GAP,
    left: PREF_BRACKET_GAP,
  };
  const finish = (
    frame: Box,
    resolution: FrameResolution,
    dy: number,
    scale: number,
    lampDx: number,
    shadowMoved: Box,
    figureMoved: Box,
    lampMoved: Box,
    cordMoved: Box
  ): FrameResult => {
    const lampClearance = boxGap(frame, lampMoved);
    return {
      frame,
      rest: restBox(frame, wall, lampMoved),
      p: { ...p },
      dy,
      scale,
      lampDx,
      resolution,
      gap: Math.min(p.top, p.right, p.bottom, p.left),
      lampClearance,
      shadowMoved,
      figureMoved,
      lampMoved,
      cordMoved,
    };
  };

  let frame = inflateBox(figure, p);
  if (frameClean(frame, lampBody, cord, wall, shadow)) {
    return finish(frame, 'none', 0, 1, 0, shadow, figure, lampBody, cord);
  }

  // (a) Shrink padding toward 16px on conflicting sides, to a fixpoint: each
  // pass only decreases padding, and overlap tests only flip true->false.
  for (let i = 0; i < 12; i += 1) {
    frame = inflateBox(figure, p);
    if (frameClean(frame, lampBody, cord, wall, shadow)) {
      return finish(frame, 'a', 0, 1, 0, shadow, figure, lampBody, cord);
    }
    const np: FramePadding = {
      top: Math.min(p.top, Math.max(MIN_BRACKET_GAP, sideMaxP('top', figure, frame, lampBody, cord, wall))),
      right: Math.min(p.right, Math.max(MIN_BRACKET_GAP, sideMaxP('right', figure, frame, lampBody, cord, wall))),
      bottom: Math.min(p.bottom, Math.max(MIN_BRACKET_GAP, sideMaxP('bottom', figure, frame, lampBody, cord, wall))),
      left: Math.min(p.left, Math.max(MIN_BRACKET_GAP, sideMaxP('left', figure, frame, lampBody, cord, wall))),
    };
    if (np.top === p.top && np.right === p.right && np.bottom === p.bottom && np.left === p.left) break;
    p = np;
  }
  frame = inflateBox(figure, p);
  if (frameClean(frame, lampBody, cord, wall, shadow)) {
    return finish(frame, 'a', 0, 1, 0, shadow, figure, lampBody, cord);
  }

  // (b) Translate shadow and frame down, at most 12% of the wall height.
  const maxDy = MAX_SHADOW_SHIFT_FRAC * wall.h;
  let dyNeed = 0;
  if (rangesOverlap(frame.x, frame.x + frame.w, lampBody.x - LAMP_FRAME_GAP, lampBody.x + lampBody.w + LAMP_FRAME_GAP)) {
    dyNeed = Math.max(dyNeed, lampBody.y + lampBody.h + LAMP_FRAME_GAP - frame.y);
  }
  if (rangesOverlap(frame.x, frame.x + frame.w, cord.x, cord.x + cord.w)) {
    dyNeed = Math.max(dyNeed, cord.y + cord.h - frame.y);
  }
  if (dyNeed > EPS && dyNeed <= maxDy + EPS) {
    const dy = Math.min(dyNeed, maxDy);
    const sh = offsetBox(shadow, 0, dy);
    const fg = offsetBox(figure, 0, dy);
    const fr = offsetBox(frame, 0, dy);
    if (frameClean(fr, lampBody, cord, wall, sh)) {
      return finish(fr, 'b', dy, 1, 0, sh, fg, lampBody, cord);
    }
  }

  // (c) Scale the shadow down about its center, at most 10%.
  const cx = shadow.x + shadow.w / 2;
  const cy = shadow.y + shadow.h / 2;
  const scaledAt = (s: number): { sh: Box; fg: Box; fr: Box } => {
    const sh = scaleBox(shadow, cx, cy, s);
    const fg = scaleBox(figure, cx, cy, s);
    return { sh, fg, fr: inflateBox(fg, p) };
  };
  const feasibleAt = (s: number): boolean => {
    const g = scaledAt(s);
    return frameClean(g.fr, lampBody, cord, wall, g.sh);
  };
  if (feasibleAt(MIN_SHADOW_SCALE)) {
    let lo = MIN_SHADOW_SCALE;
    let hi = 1;
    for (let i = 0; i < 12; i += 1) {
      const mid = (lo + hi) / 2;
      if (feasibleAt(mid)) lo = mid;
      else hi = mid;
    }
    const g = scaledAt(lo);
    if (frameClean(g.fr, lampBody, cord, wall, g.sh)) {
      return finish(g.fr, 'c', 0, lo, 0, g.sh, g.fg, lampBody, cord);
    }
  }

  // (d) Move the lamp anchor horizontally within the wall, smallest shift
  // first, ties toward the left. The cord moves with the lamp.
  const maxLeft = lampBody.x - wall.x;
  const maxRight = wall.x + wall.w - (lampBody.x + lampBody.w);
  const tryDx = (dx: number): boolean => {
    const lamp = offsetBox(lampBody, dx, 0);
    const cd = offsetBox(cord, dx, 0);
    return boxInside(lamp, wall) && frameClean(frame, lamp, cd, wall, shadow);
  };
  for (let step = 2; step <= Math.max(maxLeft, maxRight) + EPS; step += 2) {
    if (step <= maxLeft + EPS && tryDx(-step)) {
      return finish(
        frame, 'd', 0, 1, -step, shadow, figure,
        offsetBox(lampBody, -step, 0), offsetBox(cord, -step, 0)
      );
    }
    if (step <= maxRight + EPS && tryDx(step)) {
      return finish(
        frame, 'd', 0, 1, step, shadow, figure,
        offsetBox(lampBody, step, 0), offsetBox(cord, step, 0)
      );
    }
  }
  return finish(frame, 'failed', 0, 1, 0, shadow, figure, lampBody, cord);
}

/**
 * Rest box: the frame grown up to 10px per side toward the lamp only as far
 * as verified clear (half a pixel of float margin), and clamped to the wall.
 * Diagonal approaches defeat scalar bounds, so the lamp cap is checked, with
 * g = 0 always valid since the frame itself clears the lamp.
 */
export function restBox(frame: Box, wall: Box, lamp: Box): Box {
  const marged: Box = { x: lamp.x - 0.5, y: lamp.y - 0.5, w: lamp.w + 1, h: lamp.h + 1 };
  let g = 0;
  for (let c = BRACKET_REST_GROW; c > 0; c -= 0.5) {
    const grown: Box = { x: frame.x - c, y: frame.y - c, w: frame.w + c * 2, h: frame.h + c * 2 };
    if (!boxesOverlap(grown, marged)) {
      g = c;
      break;
    }
  }
  const t = Math.min(g, Math.max(0, frame.y - wall.y));
  const l = Math.min(g, Math.max(0, frame.x - wall.x));
  const r = Math.min(g, Math.max(0, wall.x + wall.w - (frame.x + frame.w)));
  const b = Math.min(g, Math.max(0, wall.y + wall.h - (frame.y + frame.h)));
  return { x: frame.x - l, y: frame.y - t, w: frame.w + l + r, h: frame.h + t + b };
}

/** Viewfinder box at focus t: rest at 0 closing onto the frame at 1. */
export function frameBoxAtT(frame: Box, rest: Box, t: number): Box {
  const k = clamp(t, 0, 1);
  const lerp = (a: number, b: number): number => a + (b - a) * k;
  return {
    x: lerp(rest.x, frame.x),
    y: lerp(rest.y, frame.y),
    w: lerp(rest.w, frame.w),
    h: lerp(rest.h, frame.h),
  };
}

export type SvgBox = {
  x: number;
  y: number;
  w: number;
  h: number;
};

/** Map a lamp-body SVG box onto the rendered lamp element box. */
export function lampBodyBoxPx(
  body: SvgBox,
  lampLeft: number,
  lampTop: number,
  lampW: number,
  lampH: number
): Box {
  return {
    x: lampLeft + (body.x / LAMP_SVG_W) * lampW,
    y: lampTop + (body.y / LAMP_SVG_H) * lampH,
    w: (body.w / LAMP_SVG_W) * lampW,
    h: (body.h / LAMP_SVG_H) * lampH,
  };
}

/** Suspension cord strip in wall px, from the rendered lamp box. */
export function lampCordBoxPx(
  lampLeft: number,
  lampTop: number,
  lampW: number,
  lampH: number,
  fixtureY: number,
  wallTop: number
): Box {
  const bottom = lampTop + (fixtureY / LAMP_SVG_H) * lampH;
  return {
    x: lampLeft + (CORD_SVG_X / LAMP_SVG_W) * lampW,
    y: wallTop,
    w: (CORD_SVG_W / LAMP_SVG_W) * lampW,
    h: Math.max(0, bottom - wallTop),
  };
}
