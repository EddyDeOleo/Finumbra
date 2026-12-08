/**
 * Leaderboard rules shared by the server and the tests.
 *
 * Every first non-practice solve of a puzzle is ranked, on any day. Practice
 * never reaches the server, and the server writes a solve record only once,
 * so any stored record is a ranked first solve.
 *
 * Two boards per puzzle:
 *  - fastest: Redis zset puz:{id}:solves, score = time in ms.
 *  - fewest:  Redis zset puz:{id}:turns,  score = turns * 100000000 + min(timeMs, 99999999),
 *             so equal turns are ordered by time.
 * Both boards read the same set of ranked solves: a zset member counts only
 * when its solve record exists and is ranked. Legacy ranked members missing
 * from the turns zset are rebuilt on read; records with 0 turns never appear
 * on the Fewest board.
 */

import type { BoardEntry } from './api';
import { computeStars } from './difficulty';

export const TURNS_SCORE_MULTIPLIER = 100_000_000;
export const MAX_TIME_IN_SCORE_MS = 99_999_999;
/** Keeps turns * multiplier below Number.MAX_SAFE_INTEGER with a wide margin. */
export const MAX_TURNS_IN_SCORE = 99_999;

export function encodeTurnsScore(turns: number, timeMs: number): number {
  const t = Math.max(0, Math.min(MAX_TURNS_IN_SCORE, Math.floor(turns)));
  const ms = Math.max(0, Math.min(MAX_TIME_IN_SCORE_MS, Math.floor(timeMs)));
  return t * TURNS_SCORE_MULTIPLIER + ms;
}

export function decodeTurnsScore(score: number): { turns: number; timeMs: number } {
  const turns = Math.floor(score / TURNS_SCORE_MULTIPLIER);
  return { turns, timeMs: score - turns * TURNS_SCORE_MULTIPLIER };
}

export type NewSolveDecision = {
  /** Always true: the server calls this only for a first non-practice solve. */
  ranked: boolean;
  /** The first-solver record stays own-day only, even though late solves rank. */
  claimFirstSolver: boolean;
};

/**
 * Ranking decision for a freshly validated first solve. Ranked-ness no
 * longer depends on the day; only the first-solver claim still does.
 */
export function decideNewSolve(args: {
  puzzleDayNumber: number;
  currentUtcDayNumber: number;
}): NewSolveDecision {
  return {
    ranked: true,
    claimFirstSolver: args.puzzleDayNumber === args.currentUtcDayNumber,
  };
}

export type ParsedSolveRecord = {
  ranked: boolean;
  timeMs: number;
  turns: number;
  usedPeek: boolean;
  username: string;
  submittedName: string | null;
};

/**
 * Parses a puz:{id}:u:{uid} hash. Null when there is no solve record. A
 * record exists only for a first non-practice solve (the server writes once
 * and practice never posts), so every parsed record is ranked, on any day.
 * The stored day and ranked flag stay as an audit trail and are no longer read.
 */
export function parseSolveRecord(raw: Record<string, string>): ParsedSolveRecord | null {
  const timeStr = raw['time'];
  if (!timeStr) return null;
  const timeMs = parseInt(timeStr, 10);
  if (!Number.isFinite(timeMs)) return null;
  return {
    ranked: true,
    timeMs,
    turns: parseInt(raw['turns'] ?? '0', 10) || 0,
    usedPeek: raw['peeks'] === '1',
    username: raw['user'] ?? 'anonymous',
    submittedName: raw['name'] ?? null,
  };
}

export type BoardZRow = {
  member: string;
  score: number;
};

export type BuiltBoards = {
  fastest: BoardEntry[];
  fewest: BoardEntry[];
  /** Ranked solvers on this puzzle. */
  total: number;
  fastestRank: number | null;
  fewestRank: number | null;
  /** Legacy ranked members missing from the turns zset; the server persists these on read. */
  backfillTurns: BoardZRow[];
  /** Stale zset members with no ranked record; the server removes these on read. */
  staleSolves: string[];
  staleTurns: string[];
};

/**
 * Builds both boards from full-range zset reads plus the members' solve
 * records. Pure: the server fetches, this decides, the server persists the
 * backfill and the stale-member cleanup.
 */
export function buildBoardLists(args: {
  solvesRows: readonly BoardZRow[];
  turnsRows: readonly BoardZRow[];
  records: ReadonlyMap<string, ParsedSolveRecord | null>;
  uid: string;
  parSeconds: number;
}): BuiltBoards {
  const isRankedMember = (member: string): ParsedSolveRecord | null => {
    const rec = args.records.get(member) ?? null;
    return rec !== null && rec.ranked ? rec : null;
  };

  const fastestAll: BoardEntry[] = [];
  const staleSolves: string[] = [];
  for (const row of args.solvesRows) {
    const rec = isRankedMember(row.member);
    if (rec === null) {
      staleSolves.push(row.member);
      continue;
    }
    fastestAll.push({
      rank: fastestAll.length + 1,
      username: rec.username,
      timeMs: rec.timeMs,
      turns: rec.turns,
      stars: computeStars(rec.timeMs, args.parSeconds, rec.usedPeek),
      peeked: rec.usedPeek,
      me: row.member === args.uid,
    });
  }

  const turnsMembers = new Set(args.turnsRows.map((row) => row.member));
  const backfillTurns: BoardZRow[] = [];
  for (const row of args.solvesRows) {
    if (turnsMembers.has(row.member)) continue;
    const rec = isRankedMember(row.member);
    if (rec === null || rec.turns < 1) continue;
    backfillTurns.push({ member: row.member, score: encodeTurnsScore(rec.turns, rec.timeMs) });
  }

  type FewestCandidate = { member: string; score: number; turns: number; timeMs: number };
  const candidates: FewestCandidate[] = [];
  const staleTurns: string[] = [];
  const considerTurnsRow = (row: BoardZRow): void => {
    const rec = isRankedMember(row.member);
    if (rec === null) {
      staleTurns.push(row.member);
      return;
    }
    const decoded = decodeTurnsScore(row.score);
    if (decoded.turns < 1 || rec.turns < 1) {
      staleTurns.push(row.member);
      return;
    }
    candidates.push({ member: row.member, score: row.score, turns: decoded.turns, timeMs: decoded.timeMs });
  };
  for (const row of args.turnsRows) considerTurnsRow(row);
  for (const row of backfillTurns) {
    const decoded = decodeTurnsScore(row.score);
    candidates.push({ member: row.member, score: row.score, turns: decoded.turns, timeMs: decoded.timeMs });
  }
  candidates.sort((a, b) => a.score - b.score);

  const fewestAll: BoardEntry[] = candidates.map((cand, index) => {
    const rec = args.records.get(cand.member);
    const peeked = rec?.usedPeek ?? false;
    return {
      rank: index + 1,
      username: rec?.username ?? 'anonymous',
      timeMs: cand.timeMs,
      turns: cand.turns,
      stars: computeStars(cand.timeMs, args.parSeconds, peeked),
      peeked,
      me: cand.member === args.uid,
    };
  });

  const meRanked = isRankedMember(args.uid) !== null;
  const rankOf = (rows: readonly BoardEntry[]): number | null => {
    if (!meRanked) return null;
    const index = rows.findIndex((row) => row.me);
    return index === -1 ? null : index + 1;
  };

  return {
    fastest: fastestAll.slice(0, 10),
    fewest: fewestAll.slice(0, 10),
    total: fastestAll.length,
    fastestRank: rankOf(fastestAll),
    fewestRank: rankOf(fewestAll),
    backfillTurns,
    staleSolves,
    staleTurns,
  };
}