import { createRng } from '../shared/rng';
import { projectSculptureToGrid } from '../shared/projection';
import type { CubeCoord } from '../shared/sculpture';
import { GRID_SIZE } from '../shared/silhouette';
import { INK, PLUM } from './theme';

/**
 * Paper grain, drawn on a canvas. A 160px tile of speckles and short fibres is
 * generated from a fixed seed, then repeated over the panel. No images.
 */
export function paintPaperGrain(canvas: HTMLCanvasElement): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const tileSize = 160;
  const tile = document.createElement('canvas');
  tile.width = tileSize;
  tile.height = tileSize;
  const t = tile.getContext('2d');
  if (!t) return;
  const rng = createRng(0x9e3779b1);

  for (let i = 0; i < 2600; i += 1) {
    const x = rng() * tileSize;
    const y = rng() * tileSize;
    const dark = rng() < 0.62;
    t.fillStyle = dark ? `rgba(28,26,23,${0.025 + rng() * 0.06})` : `rgba(255,252,240,${0.05 + rng() * 0.1})`;
    const s = rng() < 0.9 ? 1 : 2;
    t.fillRect(x, y, s, s);
  }
  t.lineWidth = 1;
  for (let i = 0; i < 70; i += 1) {
    const x = rng() * tileSize;
    const y = rng() * tileSize;
    const len = 3 + rng() * 9;
    const a = rng() * Math.PI;
    t.strokeStyle = `rgba(28,26,23,${0.025 + rng() * 0.035})`;
    t.beginPath();
    t.moveTo(x, y);
    t.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    t.stroke();
  }

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(dpr, dpr);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, rect.width, rect.height);
  }
  ctx.restore();
}

export type ShadowOptions = {
  /** Peek outline grid (1 = silhouette cell) or null. */
  peekGrid: Uint8Array | null;
  /** Canvas drawn behind the main one: the cut-paper offset layer and the ghosts. */
  ghostCanvas?: HTMLCanvasElement | null;
  /**
   * 0..1. How far apart the ghost copies sit. 1 = far from the solution, 0 = merged.
   * Derived from the existing focus value by the caller. Cosmetic only.
   */
  spread?: number;
};

const GHOST_DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, 0.35],
  [0.9, 0.55],
  [0.1, -0.95],
];

/** Sharpness of the contour edge. Higher means a harder cut. */
const EDGE_SHARPNESS = 6;

const bufferCache = new WeakMap<
  HTMLCanvasElement,
  {
    key: string;
    buf: HTMLCanvasElement;
    ghostKey: string;
    ghostSpread: number;
    ghostPeek: boolean;
    ghostEl: HTMLCanvasElement | null;
  }
>();

/**
 * Cosmetic cut-paper smoothing. The raw 16x16 mask is sampled with a smoothstep
 * bilinear filter and cut at 0.5, so straight edges stay put and corners and
 * stairs turn into soft curves. The raw mask is never changed: focus and the
 * lock check keep using it.
 */
function renderCutPaper(mask: Uint8Array, buf: HTMLCanvasElement): void {
  const size = buf.width;
  const ctx = buf.getContext('2d');
  if (!ctx) return;
  const pad = size * 0.06;
  const cell = (size - pad * 2) / GRID_SIZE;

  const idx = new Int16Array(size);
  const wgt = new Float32Array(size);
  for (let p = 0; p < size; p += 1) {
    const g = (p + 0.5 - pad) / cell - 0.5;
    const i0 = Math.floor(g);
    const f = g - i0;
    idx[p] = i0;
    wgt[p] = f * f * (3 - 2 * f);
  }

  // Light presmoothing keeps straight edges on the cell boundary but rounds corners and stairs.
  const K = [0.18, 0.64, 0.18] as const;
  const raw = (c: number, r: number): number =>
    c < 0 || c >= GRID_SIZE || r < 0 || r >= GRID_SIZE ? 0 : (mask[r * GRID_SIZE + c] ?? 0);
  const horizontal = new Float32Array(GRID_SIZE * GRID_SIZE);
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      horizontal[r * GRID_SIZE + c] = K[0] * raw(c - 1, r) + K[1] * raw(c, r) + K[2] * raw(c + 1, r);
    }
  }
  const field = new Float32Array(GRID_SIZE * GRID_SIZE);
  const hAt = (c: number, r: number): number =>
    r < 0 || r >= GRID_SIZE ? 0 : (horizontal[r * GRID_SIZE + c] ?? 0);
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      field[r * GRID_SIZE + c] = K[0] * hAt(c, r - 1) + K[1] * hAt(c, r) + K[2] * hAt(c, r + 1);
    }
  }
  const at = (c: number, r: number): number =>
    c < 0 || c >= GRID_SIZE || r < 0 || r >= GRID_SIZE ? 0 : (field[r * GRID_SIZE + c] ?? 0);

  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let py = 0; py < size; py += 1) {
    const r0 = idx[py] ?? 0;
    const wy = wgt[py] ?? 0;
    for (let px = 0; px < size; px += 1) {
      const c0 = idx[px] ?? 0;
      const wx = wgt[px] ?? 0;
      const top = at(c0, r0) * (1 - wx) + at(c0 + 1, r0) * wx;
      const bottom = at(c0, r0 + 1) * (1 - wx) + at(c0 + 1, r0 + 1) * wx;
      const v = top * (1 - wy) + bottom * wy;
      const a = Math.max(0, Math.min(1, (v - 0.5) * EDGE_SHARPNESS + 0.5));
      const o = (py * size + px) * 4;
      d[o] = 43;
      d[o + 1] = 32;
      d[o + 2] = 48;
      d[o + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Cut-paper shadow with converging ghosts. The main canvas holds the smoothed
 * contour. The ghost canvas holds an offset paper layer plus faint copies that
 * slide together as `spread` goes to 0. Blur is applied by the caller through CSS.
 */
export function drawShadow(
  canvas: HTMLCanvasElement,
  cubes: readonly CubeCoord[],
  yawDeg: number,
  pitchDeg: number,
  opts: ShadowOptions
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = canvas.width;

  let cached = bufferCache.get(canvas);
  if (!cached) {
    const buf = document.createElement('canvas');
    buf.width = size;
    buf.height = size;
    cached = { key: '', buf, ghostKey: '', ghostSpread: -1, ghostPeek: false, ghostEl: null };
    bufferCache.set(canvas, cached);
  }
  const key = `${yawDeg.toFixed(2)}|${pitchDeg.toFixed(2)}|${cubes.length}|${cubes[0]?.x ?? 0}|${cubes[0]?.z ?? 0}`;
  if (cached.key !== key) {
    renderCutPaper(projectSculptureToGrid(cubes, yawDeg, pitchDeg), cached.buf);
    cached.key = key;
  }

  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(cached.buf, 0, 0);

  const pad = size * 0.06;
  const cell = (size - pad * 2) / GRID_SIZE;

  const ghost = opts.ghostCanvas;
  if (ghost) {
    const spread = Math.max(0, Math.min(1, opts.spread ?? 0));
    const peek = opts.peekGrid !== null;
    const settled =
      cached.ghostEl === ghost &&
      cached.ghostKey === cached.key &&
      cached.ghostSpread === spread &&
      cached.ghostPeek === peek;
    if (!settled) {
      const g = ghost.getContext('2d');
      if (g) {
        g.clearRect(0, 0, size, size);
        // The offset layer is the paper the shadow was cut from.
        g.globalAlpha = 0.3;
        g.drawImage(cached.buf, cell * 0.14, cell * 0.2);
        if (spread > 0.02) {
          g.globalAlpha = 0.2 * Math.min(1, spread * 1.6);
          for (const [dx, dy] of GHOST_DIRECTIONS) {
            g.drawImage(cached.buf, dx * spread * size * 0.12, dy * spread * size * 0.12);
          }
        }
        g.globalAlpha = 1;
        cached.ghostKey = cached.key;
        cached.ghostSpread = spread;
        cached.ghostPeek = peek;
        cached.ghostEl = ghost;
      }
    }
  }

  if (opts.peekGrid) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        if (opts.peekGrid[y * GRID_SIZE + x] === 1) {
          ctx.strokeRect(pad + x * cell + 1, pad + y * cell + 1, cell - 2, cell - 2);
        }
      }
    }
  }
}
/** Small block picture of a silhouette grid for the end card. */
export function drawSilhouettePicture(canvas: HTMLCanvasElement, grid: Uint8Array): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = canvas.width;
  const cell = size / GRID_SIZE;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = PLUM;
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      if (grid[y * GRID_SIZE + x] === 1) {
        ctx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell) - 0.5, Math.ceil(cell) - 0.5);
      }
    }
  }
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  ctx.globalAlpha = 1;
}
