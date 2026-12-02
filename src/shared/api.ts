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
};

export type StartResponse = {
  startedAtMs: number;
};

export type SolveRequest = {
  turns: number;
  usedPeek: boolean;
  dayNumber?: number;
};

export type SolveResponse = {
  timeMs: number;
  turns: number;
  usedPeek: boolean;
  streak: StreakInfo;
  silhouetteName: string;
  stats: PuzzleStats;
  topNames: CommunityNameEntry[];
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
