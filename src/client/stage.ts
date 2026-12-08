/**
 * Stage props drawn as inline SVG, shared by the splash and the game:
 * the pendant lamp and the plinth. Plus the dust motes that drift in the light cone.
 *
 * The lamp is the single renderer for the whole collection: splash and game both go
 * through applyLampToRoom, driven by the equipped id. Every lamp keeps its bulb at
 * the same height so the cone, motes and cord anchors never move.
 */
import { LAMPS, type LampId } from '../shared/lamps';
import { lampSvg } from './lamps';

export { lampMiniSvg, lampSvg } from './lamps';

/** Where the bulb sits inside every lamp SVG, as a fraction of its height. */
export const BULB_Y_FRACTION = 106 / 116;

/** Mixes two #rrggbb colours. t = 0 gives a, t = 1 gives b. */
export function mixHex(a: string, b: string, t: number): string {
  const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
  const k = clamp01(t);
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mixed = pa.map((ca, i) => {
    const cb = pb[i] ?? 0;
    const base = Number.isFinite(ca) ? ca : 0;
    const over = Number.isFinite(cb) ? cb : 0;
    return Math.round(base + (over - base) * k);
  });
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Renders an equipped lamp into a room and applies its light: the pool and cone
 * colour (--light, mixed from the current weekday amber so the tint layers on top
 * of the tone shift), the pool size (--pool-scale) and the pool softness
 * (--pool-edge). The shadow, focus, blur and ghosts are never touched.
 */
export function applyLampToRoom(room: HTMLElement, id: LampId): void {
  const def = LAMPS[id] ?? LAMPS.enamel;
  const lampEl = room.querySelector<HTMLElement>('.lamp');
  if (lampEl) lampEl.innerHTML = lampSvg(def.id);
  const amber =
    window.getComputedStyle(document.documentElement).getPropertyValue('--color-amber').trim() ||
    '#f2b441';
  room.style.setProperty('--light', mixHex(amber, def.tintColor, def.tintStrength));
  room.style.setProperty('--pool-scale', String(def.poolScale));
  room.style.setProperty('--pool-edge', String(def.poolEdge));
  room.style.setProperty('--cord-ax', String(def.cordAnchor.x));
  room.style.setProperty('--cord-ay', String(def.cordAnchor.y));
}

/**
 * Plinth: a solid block seen in three quarter view. Lit top face, a left face that
 * catches the lamp, a right face in shade, a rim light on the edges and a contact
 * shadow where the sculpture hovers over it.
 */
export function plinthSvg(): string {
  return `<svg viewBox="0 0 200 70" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="pl-top" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fbf1d8"/>
      <stop offset="1" stop-color="#dcc99c"/>
    </linearGradient>
    <linearGradient id="pl-left" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#a98f62"/>
      <stop offset="1" stop-color="#6f5b3f"/>
    </linearGradient>
    <linearGradient id="pl-right" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#3a2f36"/>
      <stop offset="1" stop-color="#1f1823"/>
    </linearGradient>
    <radialGradient id="pl-contact" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#000" stop-opacity="0.36"/>
      <stop offset="1" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <path d="M4 22 L100 42 V66 L4 46 Z" fill="url(#pl-left)" stroke="#1c1a17" stroke-width="2" stroke-linejoin="round"/>
  <path d="M100 42 L196 22 V46 L100 66 Z" fill="url(#pl-right)" stroke="#1c1a17" stroke-width="2" stroke-linejoin="round"/>
  <path d="M100 2 L196 22 L100 42 L4 22 Z" fill="url(#pl-top)" stroke="#1c1a17" stroke-width="2" stroke-linejoin="round"/>
  <ellipse cx="100" cy="23" rx="30" ry="7.5" fill="url(#pl-contact)"/>
  <path d="M5 22.4 L100 3 L195 22.4" fill="none" stroke="#fffaf0" stroke-opacity="0.85" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M100 43.5 V64.5" stroke="#f2b441" stroke-opacity="0.8" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M7 24.5 L98 43.4" stroke="#f2b441" stroke-opacity="0.45" stroke-width="1" stroke-linecap="round"/>
</svg>`;
}
export function hydrateStage(root: ParentNode = document, lampId: LampId = 'enamel'): void {
  root.querySelectorAll<HTMLElement>('[data-lamp]').forEach((el) => {
    if (el.childElementCount === 0) el.innerHTML = lampSvg(lampId);
  });
  root.querySelectorAll<HTMLElement>('[data-plinth]').forEach((el) => {
    if (el.childElementCount === 0) el.innerHTML = plinthSvg();
  });
}

/** Swings the lamp once. Skipped by the caller under prefers-reduced-motion. */
export function swayLamp(root: ParentNode = document): void {
  const lamp = root.querySelector<HTMLElement>('.lamp');
  if (!lamp) return;
  lamp.classList.remove('sway');
  void lamp.offsetWidth;
  lamp.classList.add('sway');
  window.setTimeout(() => lamp.classList.remove('sway'), 1500);
}

export type Motes = {
  /** Draws one frame. Call from the host's existing animation loop. */
  update(nowMs: number): void;
  /** Re-measure canvas size and lamp anchor. Called automatically on resize. */
  refresh(): void;
};

const MAX_MOTES = 24;


/** A mote lives in the visible part of the cone: the triangle bulb, (right edge, 55% down), (left edge, bottom). */
type Mote = { s: number; r: number; ds: number; phase: number; wobble: number; radius: number; alpha: number };

/**
 * Faint dust inside the light cone. At most 24 particles on a small canvas.
 * No loop of its own: the host calls update() from its frame loop.
 * Returns null under prefers-reduced-motion.
 */
export function createMotes(canvas: HTMLCanvasElement, lamp: HTMLElement | null, reduced: boolean): Motes | null {
  if (reduced) {
    canvas.classList.add('hidden');
    return null;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  let seed = 0x2f6e2b1;
  const rand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const place = (m: Mote): void => {
    // Uniform point in the triangle (reflect when outside).
    let s = rand();
    let r = rand();
    if (s + r > 1) {
      s = 1 - s;
      r = 1 - r;
    }
    m.s = s;
    m.r = r;
  };
  const motes: Mote[] = [];
  for (let i = 0; i < MAX_MOTES; i += 1) {
    const m: Mote = {
      s: 0,
      r: 0,
      ds: 0.004 + rand() * 0.01,
      phase: rand() * Math.PI * 2,
      wobble: 0.012 + rand() * 0.02,
      radius: 0.7 + rand() * 1.1,
      alpha: 0.18 + rand() * 0.32,
    };
    place(m);
    motes.push(m);
  }

  let last = 0;
  // Cached geometry: canvas size plus the lamp anchor in canvas coords. The
  // frame loop must never measure layout, so update() only reads this cache.
  let cw = 0;
  let ch = 0;
  let ax = 0;
  let ay = 0;
  let anchored = false;
  let primed = false;

  const refresh = (): void => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w < 8 || h < 8) {
      anchored = false;
      return;
    }
    const box = canvas.getBoundingClientRect();
    const lampRect = lamp?.getBoundingClientRect();
    cw = w;
    ch = h;
    ax = lampRect ? lampRect.left - box.left + lampRect.width / 2 : w * 0.3;
    ay = lampRect ? lampRect.top - box.top + lampRect.height * BULB_Y_FRACTION : 0;
    anchored = true;
  };

  // Room resize (and the canvas hiding with it) refreshes the cache. Lamp
  // swaps and end-card toggles call refresh() explicitly via the host.
  const roTarget = canvas.parentElement ?? canvas;
  new ResizeObserver(() => refresh()).observe(roTarget);
  if (roTarget !== canvas) new ResizeObserver(() => refresh()).observe(canvas);

  return {
    update(nowMs: number): void {
      if (document.hidden) return;
      // Fail safe: measure once when the cache is missing, never draw blind.
      // After that the observer owns the cache, so hidden frames stay free.
      if (!anchored && !primed) {
        primed = true;
        refresh();
      }
      if (!anchored) return;
      const w = cw;
      const h = ch;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const dt = last === 0 ? 0 : Math.min(0.1, (nowMs - last) / 1000);
      last = nowMs;

      // Triangle A (bulb), B (right edge, 55% down), C (left edge, bottom).
      const bx = w;
      const by = h * 0.55;
      const cx = 0;
      const cy = h;

      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        // Drift slowly away from the bulb along the cone, then respawn near it.
        m.s += m.ds * dt;
        m.r += m.ds * 0.6 * dt;
        if (m.s + m.r > 1) place(m);
        const wob = Math.sin(nowMs / 2600 + m.phase) * m.wobble;
        const x = ax + m.s * (bx - ax) + m.r * (cx - ax) + wob * w;
        const y = ay + m.s * (by - ay) + m.r * (cy - ay) + wob * h * 0.5;
        const reach = m.s + m.r;
        const fade = Math.min(1, reach * 5) * (1 - reach * 0.5);
        ctx.fillStyle = `rgba(255, 238, 196, ${(m.alpha * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, m.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    refresh,
  };
}