/**
 * 16x16 silhouette definitions, parser, and validator (SRS sections 5.1 & 7).
 */

export const GRID_SIZE = 16;
export const MIN_SILHOUETTE_CELLS = 60;
export const MAX_SILHOUETTE_CELLS = 140;

export type ThemeName =
  | 'Animals'
  | 'Tools'
  | 'Home'
  | 'Nature'
  | 'Transport'
  | 'Food'
  | 'Mystery';

export type SilhouetteDef = {
  id: string;
  name: string;
  theme: ThemeName;
  /** JS UTC day of week (1=Mon .. 6=Sat, 0=Sun). */
  dayOfWeek: number;
  baseDifficulty: 1 | 2 | 3 | 4;
  grid: readonly string[];
};

export type SilhouetteValidation = {
  valid: boolean;
  cellCount: number;
  components: number;
  errors: string[];
};

export function parseSilhouetteGrid(grid: readonly string[]): Uint8Array {
  const cells = new Uint8Array(GRID_SIZE * GRID_SIZE);
  for (let y = 0; y < GRID_SIZE; y += 1) {
    const row = grid[y];
    if (!row) continue;
    for (let x = 0; x < GRID_SIZE; x += 1) {
      if (row[x] === '#') {
        cells[y * GRID_SIZE + x] = 1;
      }
    }
  }
  return cells;
}

export function validateSilhouette(def: SilhouetteDef): SilhouetteValidation {
  const errors: string[] = [];
  if (def.grid.length !== GRID_SIZE) {
    errors.push(`Expected ${GRID_SIZE} rows, got ${def.grid.length}`);
  }

  let cellCount = 0;
  for (let y = 0; y < def.grid.length; y += 1) {
    const row = def.grid[y] ?? '';
    if (row.length !== GRID_SIZE) {
      errors.push(`Row ${y} has length ${row.length}, expected ${GRID_SIZE}`);
    }
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (ch !== '#' && ch !== '.') {
        errors.push(`Invalid char '${ch}' at (${x},${y})`);
      } else if (ch === '#') {
        cellCount += 1;
      }
    }
  }

  if (cellCount < MIN_SILHOUETTE_CELLS || cellCount > MAX_SILHOUETTE_CELLS) {
    errors.push(
      `Cell count ${cellCount} out of range [${MIN_SILHOUETTE_CELLS}, ${MAX_SILHOUETTE_CELLS}]`
    );
  }

  const cells = parseSilhouetteGrid(def.grid);
  const visited = new Uint8Array(GRID_SIZE * GRID_SIZE);
  let components = 0;

  for (let i = 0; i < cells.length; i += 1) {
    if (cells[i] === 1 && visited[i] === 0) {
      components += 1;
      const stack: number[] = [i];
      visited[i] = 1;
      while (stack.length > 0) {
        const cur = stack.pop();
        if (cur === undefined) break;
        const cx = cur % GRID_SIZE;
        const cy = Math.floor(cur / GRID_SIZE);
        const neighbors: [number, number][] = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx >= 0 && nx < GRID_SIZE && ny >= 0 && ny < GRID_SIZE) {
            const ni = ny * GRID_SIZE + nx;
            if (cells[ni] === 1 && visited[ni] === 0) {
              visited[ni] = 1;
              stack.push(ni);
            }
          }
        }
      }
    }
  }

  if (components !== 1) {
    errors.push(`Expected 1 connected component, found ${components}`);
  }

  return {
    valid: errors.length === 0,
    cellCount,
    components,
    errors,
  };
}

/**
 * 14 silhouettes across 2 weekly cycles (Mon..Sun x 2).
 */
export const SILHOUETTES: readonly SilhouetteDef[] = [
  // Cycle 1
  {
    id: 'c1-cat',
    name: 'Cat',
    theme: 'Animals',
    dayOfWeek: 1,
    baseDifficulty: 1,
    grid: [
      '..#....#........',
      '..##..##........',
      '..######........',
      '..######........',
      '..######........',
      '...####.........',
      '...#####........',
      '..#######.......',
      '..#######.......',
      '..#######....##.',
      '..########..###.',
      '..#########.###.',
      '..############..',
      '..###########...',
      '..###..###......',
      '..###..###......',
    ],
  },
  {
    id: 'c1-wrench',
    name: 'Wrench',
    theme: 'Tools',
    dayOfWeek: 2,
    baseDifficulty: 1,
    grid: [
      '....##....##....',
      '...###....###...',
      '..####....####..',
      '..####....####..',
      '..############..',
      '...##########...',
      '....########....',
      '......####......',
      '......####......',
      '......####......',
      '......####......',
      '......####......',
      '......####......',
      '.....######.....',
      '.....######.....',
      '......####......',
    ],
  },
  {
    id: 'c1-teapot',
    name: 'Teapot',
    theme: 'Home',
    dayOfWeek: 3,
    baseDifficulty: 2,
    grid: [
      '.......##.......',
      '......####......',
      '.....######.....',
      '....########....',
      '.##.########.##.',
      '.###.######..###',
      '..#########..###',
      '...########..###',
      '....#######..###',
      '....###########.',
      '....##########..',
      '....##########..',
      '.....########...',
      '.....########...',
      '......######....',
      '................',
    ],
  },
  {
    id: 'c1-pine-tree',
    name: 'Pine Tree',
    theme: 'Nature',
    dayOfWeek: 4,
    baseDifficulty: 2,
    grid: [
      '.......##.......',
      '......####......',
      '.....######.....',
      '....########....',
      '.....######.....',
      '....########....',
      '...##########...',
      '..############..',
      '....########....',
      '...##########...',
      '..############..',
      '.##############.',
      '......####......',
      '......####......',
      '......####......',
      '.....######.....',
    ],
  },
  {
    id: 'c1-sailboat',
    name: 'Sailboat',
    theme: 'Transport',
    dayOfWeek: 5,
    baseDifficulty: 3,
    grid: [
      '.......#........',
      '......###.......',
      '.....#####......',
      '....######.#....',
      '...#######.##...',
      '..########.###..',
      '.#########.##...',
      '.############...',
      '.......###......',
      '.......###......',
      '.##############.',
      '.##############.',
      '..############..',
      '...##########...',
      '....########....',
      '................',
    ],
  },
  {
    id: 'c1-apple',
    name: 'Apple',
    theme: 'Food',
    dayOfWeek: 6,
    baseDifficulty: 3,
    grid: [
      '........##.###..',
      '.......##.####..',
      '.......######...',
      '...####.####....',
      '..###########...',
      '..##########....',
      '..#########.....',
      '..#########.....',
      '..#########.....',
      '...#########....',
      '...##########...',
      '...##########...',
      '...##########...',
      '....########....',
      '.....##..##.....',
      '................',
    ],
  },
  {
    id: 'c1-duck-rabbit',
    name: 'Duck or Rabbit',
    theme: 'Mystery',
    dayOfWeek: 0,
    baseDifficulty: 4,
    grid: [
      '..........#####.',
      '.........######.',
      '........######..',
      '.#######.####...',
      '#########.##....',
      '..###########...',
      '....##########..',
      '....###########.',
      '.....##########.',
      '.....##########.',
      '......########..',
      '......#######...',
      '.....########...',
      '....#########...',
      '....########....',
      '....#######.....',
    ],
  },

  // Cycle 2
  {
    id: 'c2-fish',
    name: 'Fish',
    theme: 'Animals',
    dayOfWeek: 1,
    baseDifficulty: 1,
    grid: [
      '................',
      '......####......',
      '.....######.....',
      '....########....',
      '.#..#########...',
      '##.###########..',
      '##############..',
      '###############.',
      '###############.',
      '##############..',
      '##.###########..',
      '.#..#########...',
      '....########....',
      '.....######.....',
      '......####......',
      '................',
    ],
  },
  {
    id: 'c2-hammer',
    name: 'Hammer',
    theme: 'Tools',
    dayOfWeek: 2,
    baseDifficulty: 1,
    grid: [
      '..########......',
      '.###########....',
      '.#############..',
      '.#############..',
      '..###########...',
      '.....####.......',
      '.....####.......',
      '.....####.......',
      '.....####.......',
      '.....####.......',
      '.....####.......',
      '.....####.......',
      '.....####.......',
      '.....####.......',
      '.....####.......',
      '.....####.......',
    ],
  },
  {
    id: 'c2-lamp',
    name: 'Table Lamp',
    theme: 'Home',
    dayOfWeek: 3,
    baseDifficulty: 2,
    grid: [
      '....########....',
      '...##########...',
      '..############..',
      '.##############.',
      '.##############.',
      '.......##.......',
      '.......##.......',
      '.......##.......',
      '.......##.......',
      '.......##.......',
      '.......##.......',
      '......####......',
      '......####......',
      '.....######.....',
      '....########....',
      '...##########...',
    ],
  },
  {
    id: 'c2-mushroom',
    name: 'Mushroom',
    theme: 'Nature',
    dayOfWeek: 4,
    baseDifficulty: 2,
    grid: [
      '.....######.....',
      '...##########...',
      '..############..',
      '.##############.',
      '.##############.',
      '################',
      '################',
      '.##############.',
      '......####......',
      '......####......',
      '......####......',
      '......####......',
      '.....######.....',
      '.....######.....',
      '.....######.....',
      '......####......',
    ],
  },
  {
    id: 'c2-rocket',
    name: 'Rocket',
    theme: 'Transport',
    dayOfWeek: 5,
    baseDifficulty: 3,
    grid: [
      '.......##.......',
      '......####......',
      '.....######.....',
      '.....######.....',
      '....########....',
      '....########....',
      '....########....',
      '....########....',
      '...##########...',
      '..############..',
      '.##############.',
      '.###.######.###.',
      '.##..######..##.',
      '......####......',
      '.....######.....',
      '......####......',
    ],
  },
  {
    id: 'c2-ice-cream',
    name: 'Ice Cream',
    theme: 'Food',
    dayOfWeek: 6,
    baseDifficulty: 3,
    grid: [
      '.......###......',
      '......#####.....',
      '....########....',
      '...##########...',
      '...###########..',
      '..############..',
      '..###########...',
      '...#########....',
      '....#######.....',
      '....######......',
      '.....#####......',
      '.....####.......',
      '......###.......',
      '......###.......',
      '.......##.......',
      '.......#........',
    ],
  },
  {
    id: 'c2-vase-faces',
    name: 'Vase or Faces',
    theme: 'Mystery',
    dayOfWeek: 0,
    baseDifficulty: 4,
    grid: [
      '...##########...',
      '...##########...',
      '....########....',
      '.....######.....',
      '......####......',
      '......####......',
      '.....######.....',
      '....########....',
      '...##########...',
      '...##########...',
      '....########....',
      '.....######.....',
      '......####......',
      '....########....',
      '...##########...',
      '..############..',
    ],
  },
];

export function getSilhouetteById(id: string): SilhouetteDef | undefined {
  return SILHOUETTES.find((s) => s.id === id);
}

/**
 * Daily selection (SRS section 5.6):
 * index = daysSinceLaunch % SILHOUETTES.length, cycle = Math.floor(daysSinceLaunch / SILHOUETTES.length).
 */
export const LAUNCH_EPOCH_UTC_MS = Date.UTC(2026, 11, 1); // 2026-12-01T00:00:00Z

export function getDayNumberForDate(date: Date = new Date()): number {
  const utcDayMs = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const diffDays = Math.floor((utcDayMs - LAUNCH_EPOCH_UTC_MS) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

export function getPuzzleForDayNumber(dayNumber: number): {
  dayNumber: number;
  cycle: number;
  silhouette: SilhouetteDef;
} {
  const zeroBased = Math.max(0, dayNumber - 1);
  const index = zeroBased % SILHOUETTES.length;
  const cycle = Math.floor(zeroBased / SILHOUETTES.length);
  const silhouette = SILHOUETTES[index]!;
  return { dayNumber, cycle, silhouette };
}
