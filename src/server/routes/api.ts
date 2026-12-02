import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  ArchiveDayEntry,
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
import { getDifficultyForDayOfWeek } from '../../shared/difficulty';
import { getDayNumberForDate, getPuzzleForDayNumber } from '../../shared/silhouette';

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
  const timeStr = raw['time'];
  if (!timeStr) return null;
  const timeMs = parseInt(timeStr, 10);
  if (!Number.isFinite(timeMs)) return null;
  return {
    timeMs,
    turns: parseInt(raw['turns'] ?? '0', 10) || 0,
    usedPeek: raw['peeks'] === '1',
    submittedName: raw['name'] ?? null,
  };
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
        timeMs: existing.timeMs,
        turns: existing.turns,
        usedPeek: existing.usedPeek,
        streak,
        silhouetteName: silhouette.name,
        stats,
        topNames,
      });
    }

    // The start time is stored once (hSetNX in /start), so a reload or time away from
    // the page keeps counting. The end-card time is therefore wall-clock since the first
    // open of this puzzle. Intentional: it stops a reload from resetting the timer.
    const startStr = await redis.hGet(userKey, 'startAtMs');
    const nowMs = Date.now();
    const startAtMs = startStr ? parseInt(startStr, 10) : nowMs - MIN_SOLVE_MS;
    const timeMs = nowMs - startAtMs;

    if (timeMs < MIN_SOLVE_MS) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Solve rejected: under minimum duration' },
        400
      );
    }

    const turns = Math.max(0, Math.floor(body.turns));
    if (turns < 1) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Solve rejected: no interaction' }, 400);
    }
    const usedPeek = Boolean(body.usedPeek);

    await Promise.all([
      redis.hSet(userKey, {
        time: String(timeMs),
        turns: String(turns),
        peeks: usedPeek ? '1' : '0',
      }),
      redis.zAdd(`puz:${puzKey}:solves`, { member: uid, score: timeMs }),
      redis.hSetNX(`puz:${puzKey}:meta`, 'firstSolver', username),
    ]);

    // Update streak only when solving the current UTC day's puzzle (FR-09)
    const currentUtcDay = getDayNumberForDate();
    const streak = await getStreak(uid);
    if (dayNumber === currentUtcDay && streak.lastDay !== currentUtcDay) {
      const nextCount = streak.lastDay === currentUtcDay - 1 ? streak.count + 1 : 1;
      const nextBest = Math.max(streak.best, nextCount);
      streak.count = nextCount;
      streak.best = nextBest;
      streak.lastDay = currentUtcDay;
      await redis.hSet(`user:${uid}:streak`, {
        count: String(nextCount),
        best: String(nextBest),
        lastDay: String(currentUtcDay),
      });
    }

    const [stats, topNames] = await Promise.all([
      getPuzzleStats(puzKey),
      getTopNames(puzKey),
    ]);

    return c.json<SolveResponse>({
      timeMs,
      turns,
      usedPeek,
      streak,
      silhouetteName: silhouette.name,
      stats,
      topNames,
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
