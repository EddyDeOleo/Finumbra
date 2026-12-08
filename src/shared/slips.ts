/**
 * Community slip layout. Pure planner shared by the game renderer and the unit
 * tests: slips live only inside the VISIBLE room rect (never the full wall),
 * outside the bracket frame, clear of the lamp bounding box and the shadow.
 * Each slip gets its estimated intrinsic width, capped at 140px or 40% of the
 * visible wall, whichever is smaller. Columns that cannot fit a slip get none,
 * and walls under 280x200 get no slips at all (the end card shows the answers
 * as a fallback line instead).
 *
 * Slip metrics mirror the .slip CSS (padding, one text line, 2px border, 12px
 * column gap, 8px tape overhang above the box). The edge inset absorbs the
 * small slip rotations (about 3px at the corners) and subpixel rounding.
 */

export type Rect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

/** Minimum clearance between slips and the lamp, frame and shadow boxes. */
export const SLIP_MIN_GAP = 12;
/** Inset inside the visible rect; absorbs rotation corners and rounding. */
export const SLIP_EDGE_INSET = 4;
/** Visible walls below this size get no slips at all. */
export const SLIP_MIN_VISIBLE_W = 280;
export const SLIP_MIN_VISIBLE_H = 200;
/** Absolute slip width cap; the live cap also honors 40% of visible width. */
export const SLIP_MAX_W = 140;
/** Tape strip overhang above the slip box. */
export const SLIP_TAPE_ABOVE = 8;
/** Slip box height: padding plus one text line plus border. */
export const SLIP_H = 34;
/** Vertical gap between slips in a column. */
export const SLIP_GAP = 12;
/** Column top sits the lamp gap plus the tape overhang below the lamp bottom. */
export const SLIP_TOP_BELOW_LAMP = SLIP_MIN_GAP + SLIP_TAPE_ABOVE;
/** Width estimator: mono advance per char, plus chrome (padding + gap + border). */
export const SLIP_EST_CHAR_PX = 7;
export const SLIP_EST_CHROME_PX = 24;

/** Live slip width cap for a visible wall width. */
export function slipWidthCap(visibleW: number): number {
  return Math.min(SLIP_MAX_W, 0.4 * visibleW);
}

/** Conservative intrinsic width estimate for one answer plus its count. */
export function estimateSlipWidth(name: string, count: number, cap: number): number {
  const chars = [...name].length + String(count).length;
  return Math.min(cap, SLIP_EST_CHROME_PX + SLIP_EST_CHAR_PX * chars);
}

export type SlipZone = 'left' | 'right' | 'bottom' | 'top';

export type SlipSlot = {
  zone: SlipZone;
  /** Predicted rect, tape included; the runtime guard verifies the real one. */
  rect: Rect;
};

export type SlipPlan = {
  /** One entry per shown slip, in placement order. */
  slots: ReadonlyArray<SlipSlot>;
  /** Names that did not fit: the "+N more" count. */
  more: number;
  /** Side-column top in room px. */
  colTop: number;
  leftCol: { x: number; w: number } | null;
  rightCol: { x: number; w: number } | null;
  bottomBand: { x: number; y: number; w: number } | null;
  topBand: { x: number; y: number; w: number } | null;
  /** Width cap applied to every slot. */
  cap: number;
};

export type SlipPlanInput = {
  /** Visible room rect in room px (never the full wall). */
  visible: Rect;
  lamp: Rect;
  /** Resolved bracket frame box. */
  frame: Rect;
  shadow: Rect;
  /** Estimated intrinsic widths, one per answer. */
  widths: ReadonlyArray<number>;
};

/** Maximum slips shown on the wall; the rest fold into "+N more". */
export const SLIP_MAX_SHOWN = 3;
/**
 * Reserved "+N more" corner: generous box for the mark at bottom-right
 * (0.62rem mono, right 2%, bottom 4px). Slots never enter it while the mark
 * shows, so the mark cannot collide with a slip.
 */
export const SLIP_MARK_W = 76;
export const SLIP_MARK_H = 22;

/** Reserved mark corner for a visible rect. */
export function slipMarkZone(visible: Rect): Rect {
  return {
    x: visible.x + visible.w - SLIP_EDGE_INSET - SLIP_MARK_W,
    y: visible.y + visible.h - SLIP_EDGE_INSET - SLIP_MARK_H,
    w: SLIP_MARK_W,
    h: SLIP_MARK_H,
  };
}

/**
 * Plan slip slots inside the visible wall. Priority per slip: beside the
 * frame where it fits, else the band below the frame, else the band above
 * the frame to the right of the lamp. Side columns balance left-first.
 */
export function planSlipLayout(input: SlipPlanInput): SlipPlan {
  const { visible, lamp, frame, shadow, widths } = input;
  const cap = slipWidthCap(visible.w);
  const empty: SlipPlan = {
    slots: [],
    more: widths.length,
    colTop: 0,
    leftCol: null,
    rightCol: null,
    bottomBand: null,
    topBand: null,
    cap,
  };
  if (visible.w < SLIP_MIN_VISIBLE_W || visible.h < SLIP_MIN_VISIBLE_H) return empty;

  const vx0 = visible.x + SLIP_EDGE_INSET;
  const vx1 = visible.x + visible.w - SLIP_EDGE_INSET;
  const vy0 = visible.y + SLIP_EDGE_INSET;
  const vy1 = visible.y + visible.h - SLIP_EDGE_INSET;
  const frameR = Math.max(frame.x + frame.w, shadow.x + shadow.w);
  const frameL = Math.min(frame.x, shadow.x);
  const frameT = Math.min(frame.y, shadow.y);
  const frameB = Math.max(frame.y + frame.h, shadow.y + shadow.h);

  // Side columns between the wall edges and the frame/shadow.
  const leftX0 = vx0;
  const leftX1 = frameL - SLIP_MIN_GAP;
  const rightX0 = frameR + SLIP_MIN_GAP;
  const rightX1 = vx1;
  const leftW = leftX1 - leftX0;
  const rightW = rightX1 - rightX0;
  const colTop = Math.max(vy0 + SLIP_TAPE_ABOVE, lamp.y + lamp.h + SLIP_TOP_BELOW_LAMP);
  const colH = vy1 - colTop;
  const colRows = colH >= SLIP_H ? Math.floor((colH + SLIP_GAP) / (SLIP_H + SLIP_GAP)) : 0;

  // Band below the frame and lamp, full visible width. The top clears by the
  // gap plus the tape overhang, since tape sits above each slip box.
  const bandBX0 = vx0;
  const bandBX1 = vx1;
  const bandBW = bandBX1 - bandBX0;
  const bandBTop = Math.max(frameB, lamp.y + lamp.h) + SLIP_TOP_BELOW_LAMP;
  const bandBH = vy1 - bandBTop;
  const bandBRows = bandBH >= SLIP_H ? Math.floor((bandBH + SLIP_GAP) / (SLIP_H + SLIP_GAP)) : 0;

  // Band above the frame, right of the lamp.
  const bandTX0 = lamp.x + lamp.w + SLIP_MIN_GAP;
  const bandTX1 = vx1;
  const bandTW = bandTX1 - bandTX0;
  const bandTTop = vy0 + SLIP_TAPE_ABOVE;
  const bandTBottom = frameT - SLIP_MIN_GAP;
  const bandTH = bandTBottom - bandTTop;
  const bandTRows = bandTH >= SLIP_H ? Math.floor((bandTH + SLIP_GAP) / (SLIP_H + SLIP_GAP)) : 0;

  type Taker = { rows: number; width: number; used: number; zone: SlipZone; x0: number; y0: number };
  const takers: Record<SlipZone, Taker> = {
    left: { rows: colRows, width: leftW, used: 0, zone: 'left', x0: leftX0, y0: colTop },
    right: { rows: colRows, width: rightW, used: 0, zone: 'right', x0: rightX0, y0: colTop },
    bottom: { rows: bandBRows, width: bandBW, used: 0, zone: 'bottom', x0: bandBX0, y0: bandBTop },
    top: { rows: bandTRows, width: bandTW, used: 0, zone: 'top', x0: bandTX0, y0: bandTTop },
  };
  const fits = (t: Taker, w: number): boolean => t.used < t.rows && t.width > 0 && w <= t.width;
  const take = (t: Taker, w: number): SlipSlot => {
    const slot: SlipSlot = {
      zone: t.zone,
      rect: { x: t.x0, y: t.y0 + t.used * (SLIP_H + SLIP_GAP) - SLIP_TAPE_ABOVE, w, h: SLIP_H + SLIP_TAPE_ABOVE },
    };
    t.used += 1;
    return slot;
  };

  const slots: SlipSlot[] = [];
  for (const rawW of widths) {
    if (slots.length >= SLIP_MAX_SHOWN) break;
    const w = Math.min(rawW, cap);
    // Side columns first, balanced left-first; then bottom band, then top band.
    const sides =
      takers.left.used <= takers.right.used
        ? [takers.left, takers.right]
        : [takers.right, takers.left];
    const order = [...sides, takers.bottom, takers.top];
    for (const t of order) {
      if (fits(t, w)) {
        slots.push(take(t, w));
        break;
      }
    }
  }

  // The mark shows when names remain; keep its corner clear by dropping any
  // slot that reaches it (always a tail row, so earlier rows never shift).
  let shown = slots;
  let more = widths.length - shown.length;
  if (more > 0) {
    const mark = slipMarkZone(visible);
    const kept = shown.filter((s) => intersectionArea(s.rect, mark) === 0);
    if (kept.length !== shown.length) {
      shown = kept;
      more = widths.length - shown.length;
    }
  }

  return {
    slots: shown,
    more,
    colTop,
    leftCol: leftW > 0 && colRows > 0 ? { x: leftX0, w: leftW } : null,
    rightCol: rightW > 0 && colRows > 0 ? { x: rightX0, w: rightW } : null,
    bottomBand: bandBW > 0 && bandBRows > 0 ? { x: bandBX0, y: bandBTop, w: bandBW } : null,
    topBand: bandTW > 0 && bandTRows > 0 ? { x: bandTX0, y: bandTTop, w: bandTW } : null,
    cap,
  };
}

export type FallbackMode = 'hidden' | 'row' | 'plainFull' | 'plainBare';

/**
 * End-card fallback decision: full mini row when no wall slip shows and the
 * card fits with it, the plain text line when the row would scroll the card,
 * a bare "+N more" when slips show but the wall mark had to hide, else hidden.
 * Answers on the wall and in the card never duplicate.
 */
export function fallbackMode(
  namesCount: number,
  shown: number,
  markShown: boolean,
  cardScrollsWithRow: boolean
): FallbackMode {
  if (namesCount === 0) return 'hidden';
  if (shown > 0) {
    if (!markShown && namesCount - shown > 0) return 'plainBare';
    return 'hidden';
  }
  return cardScrollsWithRow ? 'plainFull' : 'row';
}

export type SlipCheck = 'ok' | 'hide-outside' | 'hide-overlap';

/**
 * Fail-closed placement check for one measured slip rect: it must lie fully
 * inside the visible rect and clear every exclusion box. The runtime guard in
 * game.ts measures real rects and hides whatever fails this check.
 */
export function checkSlipPlacement(
  rect: Rect,
  visible: Rect,
  exclusions: ReadonlyArray<Rect>
): SlipCheck {
  const inside =
    rect.x >= visible.x &&
    rect.y >= visible.y &&
    rect.x + rect.w <= visible.x + visible.w &&
    rect.y + rect.h <= visible.y + visible.h;
  if (!inside) return 'hide-outside';
  for (const zone of exclusions) {
    if (intersectionArea(rect, zone) > 0) return 'hide-overlap';
  }
  return 'ok';
}

/** Overlap area of two rects; 0 when they do not intersect. */
export function intersectionArea(a: Rect, b: Rect): number {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  return Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
}

/** Edge-to-edge distance between two rects; 0 when they intersect. */
export function rectGap(a: Rect, b: Rect): number {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
  return Math.hypot(dx, dy);
}
