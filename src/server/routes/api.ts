import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  EquipRequest,
  EquipResponse,
  LampEntry,
  LampsResponse,
  ArchiveDayEntry,
  BoardResponse,
  ArchiveResponse,
  CommunityNameEntry,
  InitResponse,
  NameRequest,
  NameResponse,
  PuzzleStats,
  SolveRequest,
  SolveResponse,
  StartResponse,
  StreakInfo,
  UserSolveRecord,
} from '../../shared/api';
import {
  buildBoardLists,
  decideNewSolve,
  encodeTurnsScore,
  parseSolveRecord,
} from '../../shared/board';
import { evaluateUnlocks, isLampId, LAMP_IDS, LAMPS, parseLampId, progressFor, validateEquip, type LampId } from '../../shared/lamps';
import { getDifficultyForDayOfWeek } from '../../shared/difficulty';
import { verifyLock } from '../../shared/lock';
import { generateSculpture } from '../../shared/sculpture';
import { getDayNumberForDate, getPuzzleForDayNumber } from '../../shared/silhouette';
import { applyStreakWin } from '../../shared/streak';

type ErrorResponse = {
  status: 'error';
  message: string;
};

const MIN_SOLVE_MS = 3000;

// Basic bundled blocklist for user-submitted object names (FR-08)
const BLOCKED_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'cunt',
  'dick',
  'cock',
  'pussy',
  'slut',
  'whore',
  'fag',
  'faggot',
  'nigger',
  'nigga',
  'retard',
  'kike',
  'chink',
  'spic',
  'nazi',
  'hitler',
  'rape',
  'porn',
];

export const api = new Hono();

function puzRedisId(dayNumber: number, puzzleId: string): string {
  return `${dayNumber}:${puzzleId}`;
}

function isBlockedName(name: string): boolean {
  const lower = name.toLowerCase();
  return BLOCKED_WORDS.some((w) => lower.includes(w));
}

async function resolveDayNumber(postId: string, explicitDay?: number): Promise<number> {
  const today = getDayNumberForDate();
  if (explicitDay !== undefined && Number.isFinite(explicitDay)) {
    return Math.max(1, Math.min(today, Math.floor(explicitDay)));
  }
  const bound = await redis.get(`post:${postId}:puz`);
  if (bound) {
    const parsed = parseInt(bound, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      return parsed;
    }
  }
  await redis.set(`post:${postId}:puz`, String(today));
  return today;
}

async function getStreak(uid: string): Promise<StreakInfo> {
  const raw = await redis.hGetAll(`user:${uid}:streak`);
  return {
    count: parseInt(raw['count'] ?? '0', 10) || 0,
    best: parseInt(raw['best'] ?? '0', 10) || 0,
    lastDay: parseInt(raw['lastDay'] ?? '0', 10) || 0,
  };
}

async function getTopNames(puzKey: string): Promise<CommunityNameEntry[]> {
  const raw = await redis.hGetAll(`puz:${puzKey}:names`);
  return Object.entries(raw)
    .map(([name, countStr]) => ({ name, count: parseInt(countStr, 10) || 0 }))
    .filter((e) => e.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

async function getPuzzleStats(puzKey: string): Promise<PuzzleStats> {
  const [solves, firstSolver] = await Promise.all([
    redis.zRange(`puz:${puzKey}:solves`, 0, -1),
    redis.hGet(`puz:${puzKey}:meta`, 'firstSolver'),
  ]);
  const solvedCount = solves.length;
  let medianTimeMs: number | null = null;
  if (solvedCount > 0) {
    const mid = Math.floor(solvedCount / 2);
    const midEntry = solves[mid];
    if (midEntry) {
      medianTimeMs = midEntry.score;
    }
  }
  return {
    solvedCount,
    medianTimeMs,
    firstSolver: firstSolver ?? null,
  };
}

async function getUserSolveRecord(puzKey: string, uid: string): Promise<UserSolveRecord | null> {
  const raw = await redis.hGetAll(`puz:${puzKey}:u:${uid}`);
  const parsed = parseSolveRecord(raw);
  if (!parsed) return null;
  return {
    ranked: parsed.ranked,
    timeMs: parsed.timeMs,
    turns: parsed.turns,
    usedPeek: parsed.usedPeek,
    submittedName: parsed.submittedName,
  };
}

// ---------------------------------------------------------------------------
// Lamp helpers
// ---------------------------------------------------------------------------

const LAMPS_KEY = (uid: string): string => `user:${uid}:lamps`;
const LAMP_KEY = (uid: string): string => `user:${uid}:lamp`;
const STATS_KEY = (uid: string): string => `user:${uid}:stats`;

type LampCounters = {
  totalSolves: number;
  firstSolverPuzzles: number;
};

/**
 * One-time backfill for players who solved before the lamp collection existed.
 * Counts their ranked solve records and their recorded first-solver puzzles across all
 * days, then stores the totals so later reads are a single hGetAll. Uses max() against
 * any live counters so a concurrent solve is never lost.
 */
async function backfillLampStats(uid: string, username: string, raw: Record<string, string>): Promise<LampCounters> {
  const today = getDayNumberForDate();
  const days: number[] = [];
  for (let day = 1; day <= today; day += 1) days.push(day);
  const perDay = await Promise.all(
    days.map(async (day) => {
      const { silhouette } = getPuzzleForDayNumber(day);
      const puzKey = puzRedisId(day, silhouette.id);
      const [record, firstSolver] = await Promise.all([
        getUserSolveRecord(puzKey, uid),
        redis.hGet(`puz:${puzKey}:meta`, 'firstSolver'),
      ]);
      // A first-solver credit needs the ranked solve record too, so a dev reset
      // (which deletes solve records but keeps the community firstSolver mark)
      // does not grant Filament back on the next read.
      const rankedSolve = record?.ranked === true;
      return {
        ranked: rankedSolve ? 1 : 0,
        first: rankedSolve && firstSolver === username ? 1 : 0,
      };
    })
  );
  const scannedSolves = perDay.reduce((sum, d) => sum + d.ranked, 0);
  const scannedFirst = perDay.reduce((sum, d) => sum + d.first, 0);
  // 'first' is a legacy flag from an earlier revision; fold it in and stop writing it.
  const legacyFirst = raw['first'] === '1' ? 1 : 0;
  const totalSolves = Math.max(scannedSolves, parseInt(raw['solves'] ?? '0', 10) || 0);
  const firstSolverPuzzles = Math.max(
    scannedFirst,
    parseInt(raw['firstLamps'] ?? '0', 10) || 0,
    legacyFirst
  );
  await redis.hSet(STATS_KEY(uid), {
    solves: String(totalSolves),
    firstLamps: String(firstSolverPuzzles),
    backfilled: '1',
  });
  return { totalSolves, firstSolverPuzzles };
}

async function getLampStats(uid: string, username: string): Promise<LampCounters> {
  const raw = await redis.hGetAll(STATS_KEY(uid));
  if (raw['backfilled'] !== '1') {
    return backfillLampStats(uid, username, raw);
  }
  return {
    totalSolves: parseInt(raw['solves'] ?? '0', 10) || 0,
    firstSolverPuzzles: parseInt(raw['firstLamps'] ?? '0', 10) || 0,
  };
}

async function getOwnedLamps(uid: string, totalSolves: number, bestStreak: number, firstSolverPuzzles: number): Promise<Set<LampId>> {
  // Lazy evaluation: compute from stats so old players get credit.
  const computed = evaluateUnlocks({ totalRankedSolves: totalSolves, bestStreak, firstSolverPuzzles });
  // Merge with anything persisted (future-proof; currently this is the same set).
  const stored = await redis.hGetAll(LAMPS_KEY(uid));
  for (const id of Object.keys(stored)) {
    if (isLampId(id)) computed.add(id);
  }
  return computed;
}

async function persistLamps(uid: string, owned: Set<LampId>): Promise<void> {
  const fields: Record<string, string> = {};
  for (const id of owned) fields[id] = '1';
  if (Object.keys(fields).length > 0) await redis.hSet(LAMPS_KEY(uid), fields);
}

async function getEquippedLamp(uid: string, owned: Set<LampId>): Promise<LampId> {
  const raw = await redis.hGet(LAMP_KEY(uid), 'id');
  const id = parseLampId(raw);
  return owned.has(id) ? id : 'enamel';
}

api.get('/init', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId is required' }, 400);
  }

  try {
    const dayParamRaw = c.req.query('day');
    const explicitDay = dayParamRaw ? parseInt(dayParamRaw, 10) : undefined;
    const dayNumber = await resolveDayNumber(postId, explicitDay);
    const { cycle, silhouette } = getPuzzleForDayNumber(dayNumber);
    const puzKey = puzRedisId(dayNumber, silhouette.id);

    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;

    const [streak, stats, solved, topNames] = await Promise.all([
      getStreak(uid),
      getPuzzleStats(puzKey),
      getUserSolveRecord(puzKey, uid),
      getTopNames(puzKey),
    ]);

    // Self-heal legacy solve records that predate the stored username (NX: never overwrites).
    if (solved && username !== 'anonymous') {
      await redis.hSetNX(`puz:${puzKey}:u:${uid}`, 'user', username);
    }

    const lampStats = await getLampStats(uid, username);
    const ownedForInit = await getOwnedLamps(uid, lampStats.totalSolves, streak.best, lampStats.firstSolverPuzzles);
    const equipped = await getEquippedLamp(uid, ownedForInit);
    await persistLamps(uid, ownedForInit);
    return c.json<InitResponse>({
      postId,
      username,
      dayNumber,
      cycle,
      puzzleId: silhouette.id,
      theme: silhouette.theme,
      difficulty: getDifficultyForDayOfWeek(silhouette.dayOfWeek),
      streak,
      stats,
      solved,
      silhouetteName: solved ? silhouette.name : null,
      topNames,
      equippedLamp: equipped,
    });
  } catch (error) {
    console.error('API /init error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to initialize' }, 500);
  }
});

api.post('/start', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId is required' }, 400);
  }

  try {
    const body: { dayNumber?: number } = await c.req.json().catch(() => ({}));
    const dayNumber = await resolveDayNumber(postId, body.dayNumber);
    const { silhouette } = getPuzzleForDayNumber(dayNumber);
    const puzKey = puzRedisId(dayNumber, silhouette.id);

    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;

    const nowMs = Date.now();
    const userKey = `puz:${puzKey}:u:${uid}`;
    await redis.hSetNX(userKey, 'startAtMs', String(nowMs));
    const stored = await redis.hGet(userKey, 'startAtMs');
    const startedAtMs = stored ? parseInt(stored, 10) || nowMs : nowMs;

    return c.json<StartResponse>({ startedAtMs });
  } catch (error) {
    console.error('API /start error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to start puzzle' }, 500);
  }
});

api.post('/solve', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId is required' }, 400);
  }

  try {
    const body: SolveRequest = await c.req.json();
    const dayNumber = await resolveDayNumber(postId, body.dayNumber);
    const { silhouette } = getPuzzleForDayNumber(dayNumber);
    const puzKey = puzRedisId(dayNumber, silhouette.id);

    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;
    const userKey = `puz:${puzKey}:u:${uid}`;

    const existing = await getUserSolveRecord(puzKey, uid);
    if (existing) {
      const [streak, stats, topNames] = await Promise.all([
        getStreak(uid),
        getPuzzleStats(puzKey),
        getTopNames(puzKey),
      ]);
      return c.json<SolveResponse>({
        ranked: existing.ranked,
        timeMs: existing.timeMs,
        turns: existing.turns,
        usedPeek: existing.usedPeek,
        streak,
        silhouetteName: silhouette.name,
        stats,
        topNames,
        newlyUnlocked: [],
      });
    }

    // The client sends the lock time frozen at the instant of the lock, so the
    // end card matches the HUD instead of including the solve ceremony. The
    // server still enforces the minimum duration, and rejects a lock time far
    // beyond the server-measured elapsed time as a corrupt client. (Claiming a
    // slower time never helps a cheater, so the upper slack is generous: the
    // two elapsed times come from different machine clocks.)
    const startStr = await redis.hGet(userKey, 'startAtMs');
    const nowMs = Date.now();
    const timeMs = Math.floor(body.timeMs);
    if (!Number.isFinite(timeMs) || timeMs < MIN_SOLVE_MS) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Solve rejected: under minimum duration' },
        400
      );
    }
    if (startStr) {
      const serverElapsed = nowMs - parseInt(startStr, 10);
      if (timeMs > serverElapsed + 30_000) {
        return c.json<ErrorResponse>({ status: 'error', message: 'Solve rejected: bad time' }, 400);
      }
    }

    const turns = Math.max(0, Math.floor(body.turns));
    if (turns < 1) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Solve rejected: no interaction' }, 400);
    }
    const usedPeek = Boolean(body.usedPeek);

    // Recompute the lock with the shared code. A claimed solve must really lock the shadow.
    const { cycle, silhouette: lockSilhouette } = getPuzzleForDayNumber(dayNumber);
    const lockCubes = generateSculpture(lockSilhouette, cycle).cubes;
    if (!verifyLock(lockSilhouette, lockCubes, body.yawDeg, body.pitchDeg)) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Solve rejected: shadow not locked' }, 400);
    }

    // Every first non-practice solve is ranked, on any day: practice never
    // posts, and an existing record returned early above, so this is a first.
    const currentUtcDay = getDayNumberForDate();
    const { ranked, claimFirstSolver } = decideNewSolve({
      puzzleDayNumber: dayNumber,
      currentUtcDayNumber: currentUtcDay,
    });

    // Snapshot lamp ownership before this solve writes anything, so newlyUnlocked is
    // exact and the backfill never counts the solve that is being recorded.
    const streakBeforeSolve = await getStreak(uid);
    const preStats = await getLampStats(uid, username);
    const preOwned = await getOwnedLamps(
      uid,
      preStats.totalSolves,
      streakBeforeSolve.best,
      preStats.firstSolverPuzzles
    );
    await redis.hSet(userKey, {
      time: String(timeMs),
      turns: String(turns),
      peeks: usedPeek ? '1' : '0',
      ranked: ranked ? '1' : '0',
      user: username,
      // The UTC day of the first solve, kept as an audit trail.
      day: String(currentUtcDay),
    });
    await Promise.all([
      redis.zAdd(`puz:${puzKey}:solves`, { member: uid, score: timeMs }),
      redis.zAdd(`puz:${puzKey}:turns`, { member: uid, score: encodeTurnsScore(turns, timeMs) }),
    ]);
    // hSetNX returns 1 only for the call that creates the field. The
    // first-solver record stays own-day only, even though late solves rank.
    let claimedFirst = false;
    if (claimFirstSolver) {
      claimedFirst = (await redis.hSetNX(`puz:${puzKey}:meta`, 'firstSolver', username)) === 1;
    }
    // Streak stays own-day only (FR-09): late solves never touch it.
    let streak = await getStreak(uid);
    const advanced = applyStreakWin(streak, dayNumber, currentUtcDay);
    if (advanced) {
      streak = advanced;
      await redis.hSet(`user:${uid}:streak`, {
        count: String(advanced.count),
        best: String(advanced.best),
        lastDay: String(advanced.lastDay),
      });
    }

    // ----- Lamp unlock evaluation -----
    await redis.hIncrBy(STATS_KEY(uid), 'solves', 1);
    if (claimedFirst) {
      // One increment per puzzle: the marker makes a retried solve idempotent.
      const marked = await redis.hSetNX(userKey, 'firstLamp', '1');
      if (marked === 1) await redis.hIncrBy(STATS_KEY(uid), 'firstLamps', 1);
    }
    const updatedStreak = await getStreak(uid);
    const updatedStats = await getLampStats(uid, username);
    const postOwned = await getOwnedLamps(uid, updatedStats.totalSolves, updatedStreak.best, updatedStats.firstSolverPuzzles);
    const newlyUnlocked: LampId[] = [];
    for (const id of postOwned) {
      if (!preOwned.has(id)) newlyUnlocked.push(id);
    }
    if (postOwned.size > preOwned.size) await persistLamps(uid, postOwned);
    // ----- end lamp unlock -----
    const [stats, topNames] = await Promise.all([
      getPuzzleStats(puzKey),
      getTopNames(puzKey),
    ]);

    return c.json<SolveResponse>({
      ranked,
      timeMs,
      turns,
      usedPeek,
      streak,
      silhouetteName: silhouette.name,
      stats,
      topNames,
      newlyUnlocked,
    });
  } catch (error) {
    console.error('API /solve error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to record solve' }, 500);
  }
});

api.post('/name', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId is required' }, 400);
  }

  try {
    const body: NameRequest = await c.req.json();
    const cleaned = body.name.trim().replace(/\s+/g, ' ');
    if (!/^[a-zA-Z ]{1,16}$/.test(cleaned)) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Name must be 1-16 letters and spaces only' },
        400
      );
    }
    if (isBlockedName(cleaned)) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'That name is not allowed' },
        400
      );
    }

    const dayNumber = await resolveDayNumber(postId, body.dayNumber);
    const { silhouette } = getPuzzleForDayNumber(dayNumber);
    const puzKey = puzRedisId(dayNumber, silhouette.id);

    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;
    const userKey = `puz:${puzKey}:u:${uid}`;

    const prevName = await redis.hGet(userKey, 'name');
    if (prevName) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'You already named this shadow' },
        400
      );
    }

    const normalized = cleaned.toLowerCase();
    await Promise.all([
      redis.hSet(userKey, { name: normalized }),
      redis.hIncrBy(`puz:${puzKey}:names`, normalized, 1),
    ]);

    const topNames = await getTopNames(puzKey);
    return c.json<NameResponse>({ submittedName: normalized, topNames });
  } catch (error) {
    console.error('API /name error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to save name' }, 500);
  }
});

api.get('/board', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId is required' }, 400);
  }

  try {
    const dayParamRaw = c.req.query('day');
    const explicitDay = dayParamRaw ? parseInt(dayParamRaw, 10) : undefined;
    const dayNumber = await resolveDayNumber(postId, explicitDay);
    const { silhouette } = getPuzzleForDayNumber(dayNumber);
    const puzKey = puzRedisId(dayNumber, silhouette.id);
    const parSeconds = getDifficultyForDayOfWeek(silhouette.dayOfWeek).parSeconds;

    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;
    const solvesKey = `puz:${puzKey}:solves`;
    const turnsKey = `puz:${puzKey}:turns`;

    // Full-range reads: both boards are built from the same ranked set, so a
    // legacy member missing from the turns zset can be rebuilt from its record.
    const [solvesRows, turnsRows] = await Promise.all([
      redis.zRange(solvesKey, 0, -1),
      redis.zRange(turnsKey, 0, -1),
    ]);
    const members = new Set<string>([uid]);
    for (const row of solvesRows) members.add(row.member);
    for (const row of turnsRows) members.add(row.member);
    const raws = await Promise.all(
      [...members].map(async (member) => {
        const raw = await redis.hGetAll(`puz:${puzKey}:u:${member}`);
        return { member, raw };
      })
    );
    const records = new Map(
      raws.map(({ member, raw }) => [member, parseSolveRecord(raw)] as const)
    );
    const me = records.get(uid) ?? null;
    // Late first solves recorded before ranking opened beyond the puzzle's own
    // day have a ranked record but no zset rows. Backfill the reader's own rows
    // so both boards, the ranks and the podium include them; every other reader
    // backfills on their own read. 0-turn records stay off Fewest, as ever.
    const ownSolvesBackfill =
      me?.ranked && !solvesRows.some((row) => row.member === uid)
        ? { member: uid, score: me.timeMs }
        : null;
    const ownTurnsBackfill =
      me?.ranked && me.turns >= 1 && !turnsRows.some((row) => row.member === uid)
        ? { member: uid, score: encodeTurnsScore(me.turns, me.timeMs) }
        : null;
    if (ownSolvesBackfill) {
      solvesRows.push(ownSolvesBackfill);
      solvesRows.sort((a, b) => a.score - b.score);
    }
    if (ownTurnsBackfill) {
      turnsRows.push(ownTurnsBackfill);
      turnsRows.sort((a, b) => a.score - b.score);
    }
    const built = buildBoardLists({ solvesRows, turnsRows, records, uid, parSeconds });

    // Lazy migration on read: persist the backfills and drop stale members.
    const writes: Promise<unknown>[] = [];
    if (ownSolvesBackfill) writes.push(redis.zAdd(solvesKey, ownSolvesBackfill));
    if (ownTurnsBackfill) writes.push(redis.zAdd(turnsKey, ownTurnsBackfill));
    for (const row of built.backfillTurns) {
      writes.push(redis.zAdd(turnsKey, { member: row.member, score: row.score }));
    }
    if (built.staleSolves.length > 0) writes.push(redis.zRem(solvesKey, built.staleSolves));
    if (built.staleTurns.length > 0) writes.push(redis.zRem(turnsKey, built.staleTurns));
    if (writes.length > 0) await Promise.all(writes);

    return c.json<BoardResponse>({
      dayNumber,
      total: built.total,
      fastest: built.fastest,
      fewest: built.fewest,
      me: {
        solved: me !== null,
        ranked: me?.ranked ?? false,
        fastestRank: built.fastestRank,
        fewestRank: built.fewestRank,
      },
    });
  } catch (error) {
    console.error('API /board error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load board' }, 500);
  }
});
api.get('/lamps', async (c) => {
  const { postId } = context;
  if (!postId) return c.json<{ status: string; message: string }>({ status: 'error', message: 'postId required' }, 400);
  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;
    const streak = await getStreak(uid);
    const ls = await getLampStats(uid, username);
    const owned = await getOwnedLamps(uid, ls.totalSolves, streak.best, ls.firstSolverPuzzles);
    const equipped = await getEquippedLamp(uid, owned);
    const lamps: LampEntry[] = LAMP_IDS.map((id) => ({
      id,
      name: LAMPS[id].name,
      owned: owned.has(id),
      conditionText: LAMPS[id].conditionText,
      progress: progressFor(id, { totalRankedSolves: ls.totalSolves, bestStreak: streak.best, firstSolverPuzzles: ls.firstSolverPuzzles }),
    }));
    return c.json<LampsResponse>({ equipped, lamps });
  } catch (err) {
    console.error('API /lamps error:', err);
    return c.json<{ status: string; message: string }>({ status: 'error', message: 'Failed to load lamps' }, 500);
  }
});

api.post('/lamps/equip', async (c) => {
  const { postId } = context;
  if (!postId) return c.json<{ status: string; message: string }>({ status: 'error', message: 'postId required' }, 400);
  try {
    const body: EquipRequest = await c.req.json();
    if (!isLampId(body.id)) {
      return c.json<{ status: string; message: string }>({ status: 'error', message: 'Unknown lamp id' }, 400);
    }
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;
    const streak = await getStreak(uid);
    const ls = await getLampStats(uid, username);
    const owned = await getOwnedLamps(uid, ls.totalSolves, streak.best, ls.firstSolverPuzzles);
    if (validateEquip(body.id, owned) !== 'ok') {
      return c.json<{ status: string; message: string }>({ status: 'error', message: 'Lamp not owned' }, 403);
    }
    await redis.hSet(LAMP_KEY(uid), { id: body.id });
    return c.json<EquipResponse>({ equipped: body.id });
  } catch (err) {
    console.error('API /lamps/equip error:', err);
    return c.json<{ status: string; message: string }>({ status: 'error', message: 'Failed to equip' }, 500);
  }
});

api.get('/archive', async (c) => {
  try {
    const currentDayNumber = getDayNumberForDate();
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const uid = context.userId ?? username;

    const days: ArchiveDayEntry[] = [];
    for (let day = currentDayNumber; day >= 1; day -= 1) {
      const { silhouette } = getPuzzleForDayNumber(day);
      const puzKey = puzRedisId(day, silhouette.id);
      const [record, names] = await Promise.all([
        getUserSolveRecord(puzKey, uid),
        getTopNames(puzKey),
      ]);
      days.push({
        dayNumber: day,
        puzzleId: silhouette.id,
        theme: silhouette.theme,
        solved: Boolean(record),
        timeMs: record ? record.timeMs : null,
        topName: names[0]?.name ?? null,
      });
    }

    return c.json<ArchiveResponse>({ currentDayNumber, days });
  } catch (error) {
    console.error('API /archive error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to load archive' }, 500);
  }
});
