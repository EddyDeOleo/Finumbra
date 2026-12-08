import type { LampId } from './lamps';
import type { DifficultyConfig } from './difficulty';
import type { ThemeName } from './silhouette';

export type StreakInfo = {
  count: number;
  best: number;
  lastDay: number;
};

export type CommunityNameEntry = {
  name: string;
  count: number;
};

export type PuzzleStats = {
  solvedCount: number;
  medianTimeMs: number | null;
  firstSolver: string | null;
};

export type UserSolveRecord = {
  /** True for every first non-practice solve, on any day. */
  ranked: boolean;
  timeMs: number;
  turns: number;
  usedPeek: boolean;
  submittedName: string | null;
};

export type InitResponse = {
  postId: string;
  username: string;
  dayNumber: number;
  cycle: number;
  puzzleId: string;
  theme: ThemeName;
  difficulty: DifficultyConfig;
  streak: StreakInfo;
  stats: PuzzleStats;
  solved: UserSolveRecord | null;
  silhouetteName: string | null;
  topNames: CommunityNameEntry[];
  /** Equipped lamp id, so the splash can render the right lamp immediately. */
  equippedLamp: LampId;
};

export type StartResponse = {
  startedAtMs: number;
};

export type SolveRequest = {
  turns: number;
  usedPeek: boolean;
  /** Elapsed milliseconds at the instant of the lock, frozen by the client. */
  timeMs: number;
  /** Final orientation at the moment of lock. The server recomputes the lock check from it. */
  yawDeg: number;
  pitchDeg: number;
  dayNumber?: number;
};

export type SolveResponse = {
  ranked: boolean;
  timeMs: number;
  turns: number;
  usedPeek: boolean;
  streak: StreakInfo;
  silhouetteName: string;
  stats: PuzzleStats;
  topNames: CommunityNameEntry[];
  /** Ids of lamps newly awarded by this solve. Empty when none. */
  newlyUnlocked: LampId[];
};

export type NameRequest = {
  name: string;
  dayNumber?: number;
};

export type NameResponse = {
  submittedName: string;
  topNames: CommunityNameEntry[];
};

export type ArchiveDayEntry = {
  dayNumber: number;
  puzzleId: string;
  theme: ThemeName;
  solved: boolean;
  timeMs: number | null;
  topName: string | null;
};

export type ArchiveResponse = {
  currentDayNumber: number;
  days: ArchiveDayEntry[];
};

export type BoardEntry = {
  rank: number;
  username: string;
  timeMs: number;
  turns: number;
  stars: number;
  peeked: boolean;
  /** True for the requesting player's own row. */
  me: boolean;
};

export type BoardResponse = {
  dayNumber: number;
  /** Ranked solvers on this puzzle. */
  total: number;
  fastest: BoardEntry[];
  fewest: BoardEntry[];
  me: {
    solved: boolean;
    ranked: boolean;
    fastestRank: number | null;
    fewestRank: number | null;
  };
};

export type LampProgress = {
  current: number;
  target: number;
};

export type LampEntry = {
  id: LampId;
  name: string;
  owned: boolean;
  conditionText: string;
  progress: LampProgress | null;
};

export type LampsResponse = {
  equipped: LampId;
  lamps: LampEntry[];
};

export type EquipRequest = { id: LampId };
export type EquipResponse = { equipped: LampId };