/**
 * Lamp collection. Five lamps, each with its own SVG silhouette, light properties and unlock rule.
 *
 * Rules:
 * - evaluateUnlocks(stats) returns the set of ids the player has earned. Pure, no randomness.
 * - progressFor(id, stats) returns current/target for a progress line.
 * - Light tint applies only to the pool and cone. The shadow, focus and blur are never changed.
 * - Unlocks are based on cumulative stats, not on session order.
 */

export const LAMP_IDS = ['enamel', 'opal', 'verdigris', 'lantern', 'filament'] as const;
export type LampId = (typeof LAMP_IDS)[number];

export type LampStats = {
  /** Total ranked solves, any day, any puzzle. Practice never counts. */
  totalRankedSolves: number;
  /** Best streak ever (streak.best in Redis). */
  bestStreak: number;
  /**
   * Puzzles where this player is the recorded first solver on the puzzle's own UTC day
   * (user:{uid}:stats firstLamps in Redis). Never derived from the streak.
   */
  firstSolverPuzzles: number;
};

export type LampDef = {
  id: LampId;
  name: string;
  /** Short dry condition text shown to players who have not earned it yet. */
  conditionText: string;
  /** Fraction of base amber to mix into the pool/cone (0 = pure amber, 1 = pure tint). */
  tintStrength: number;
  /** CSS colour for the tint. Must contrast with the shadow plum. */
  tintColor: string;
  /**
   * Pool size multiplier (1 = default). Larger values make the pool ellipse wider.
   * The pool brightness stays the same so a bigger pool never washes out the shadow.
   */
  poolScale: number;
  /**
   * Pool softness. 1 = default falloff (transparent at 62% of radius).
   * Lower = harder circle, higher = softer feather.
   */
  poolEdge: number;
  /** AudioContext OscillatorType for the lamp hum. */
  humType: 'sine' | 'triangle' | 'sawtooth' | 'square';
  /** Hum fundamental frequency in Hz. */
  humPitch: number;
  /** Short string key for the click timbre variant. */
  clickTimbre: 'sharp' | 'soft' | 'click' | 'thud' | 'tick';
  /**
   * Pull-cord attachment point in the lamp's own SVG coordinates (0..60, 0..116):
   * a real point on the shade rim, the socket or the lantern frame. The cord
   * button hangs from here and a small eyelet is drawn over the joint.
   */
  cordAnchor: { x: number; y: number };
  /**
   * Body rect in the lamp's own SVG coordinates: shade, bulb and socket,
   * without the glow bloom and without the suspension braid. Matches the
   * measurable `.lamp-body` group in the SVG; the renderer measures that group
   * and never hardcodes a size.
   */
  bodyBox: { x: number; y: number; w: number; h: number };
};

export const LAMPS: Record<LampId, LampDef> = {
  enamel: {
    id: 'enamel',
    name: 'Enamel',
    conditionText: 'Default.',
    tintStrength: 0,
    tintColor: '#f2b441',
    poolScale: 1,
    poolEdge: 1,
    humType: 'sine',
    humPitch: 55,
    clickTimbre: 'click',
    cordAnchor: { x: 57, y: 96 },
    bodyBox: { x: 0, y: 43, w: 61, h: 71 },
  },
  opal: {
    id: 'opal',
    name: 'Opal',
    conditionText: 'Light your first shadow.',
    tintStrength: 0.46,
    tintColor: '#a9c8e8',
    poolScale: 1.08,
    poolEdge: 1.15,
    humType: 'sine',
    humPitch: 65,
    clickTimbre: 'soft',
    cordAnchor: { x: 48, y: 106 },
    bodyBox: { x: 7, y: 55, w: 46, h: 58 },
  },
  verdigris: {
    id: 'verdigris',
    name: 'Verdigris',
    conditionText: 'Reach a 3-day streak.',
    tintStrength: 0.32,
    tintColor: '#7bbfa0',
    poolScale: 0.95,
    poolEdge: 0.88,
    humType: 'triangle',
    humPitch: 50,
    clickTimbre: 'thud',
    cordAnchor: { x: 52, y: 98 },
    bodyBox: { x: 3, y: 41, w: 54, h: 73 },
  },
  lantern: {
    id: 'lantern',
    name: 'Lantern',
    conditionText: 'Reach a 7-day streak.',
    tintStrength: 0.4,
    tintColor: '#e8936a',
    poolScale: 1.22,
    poolEdge: 1.4,
    humType: 'sine',
    humPitch: 44,
    clickTimbre: 'soft',
    cordAnchor: { x: 38, y: 111 },
    bodyBox: { x: 3, y: 47, w: 54, h: 70 },
  },
  filament: {
    id: 'filament',
    name: 'Filament',
    conditionText: 'Be the first to light any day.',
    tintStrength: 0.18,
    tintColor: '#f9e08a',
    poolScale: 0.72,
    poolEdge: 0.6,
    humType: 'sawtooth',
    humPitch: 60,
    clickTimbre: 'sharp',
    cordAnchor: { x: 38, y: 67 },
    bodyBox: { x: 15, y: 57, w: 27, h: 55 },
  },
};

export type UnlockProgress = {
  current: number;
  target: number;
};

export function evaluateUnlocks(stats: LampStats): Set<LampId> {
  const owned = new Set<LampId>(['enamel']);
  if (stats.totalRankedSolves >= 1) owned.add('opal');
  if (stats.bestStreak >= 3) owned.add('verdigris');
  if (stats.bestStreak >= 7) owned.add('lantern');
  if (stats.firstSolverPuzzles >= 1) owned.add('filament');
  return owned;
}

/** Current progress toward an unlock. Returns null for lamps that are already owned or unknown. */
export function progressFor(id: LampId, stats: LampStats): UnlockProgress | null {
  switch (id) {
    case 'enamel':
      return null; // always owned
    case 'opal':
      return { current: Math.min(1, stats.totalRankedSolves), target: 1 };
    case 'verdigris':
      return { current: Math.min(3, stats.bestStreak), target: 3 };
    case 'lantern':
      return { current: Math.min(7, stats.bestStreak), target: 7 };
    case 'filament':
      return { current: Math.min(1, stats.firstSolverPuzzles), target: 1 };
    default:
      return null;
  }
}

/** True for the five known lamp ids. Rejects unknown, empty and wrong-case input. */
export function isLampId(raw: string | undefined): raw is LampId {
  return raw !== undefined && LAMP_IDS.some((id) => id === raw);
}

/** Safe parser for a stored equipped id. Falls back to 'enamel'. */
export function parseLampId(raw: string | undefined): LampId {
  return isLampId(raw) ? raw : 'enamel';
}

export type EquipVerdict = 'ok' | 'unknown' | 'unowned';

/**
 * The equip decision, shared by the route and the tests: unknown ids are
 * rejected before ownership is even considered.
 */
export function validateEquip(raw: string | undefined, owned: ReadonlySet<LampId>): EquipVerdict {
  if (!isLampId(raw)) return 'unknown';
  return owned.has(raw) ? 'ok' : 'unowned';
}
