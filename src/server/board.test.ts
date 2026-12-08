import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBoardLists,
  decideNewSolve,
  decodeTurnsScore,
  encodeTurnsScore,
  MAX_TIME_IN_SCORE_MS,
  MAX_TURNS_IN_SCORE,
  parseSolveRecord,
  TURNS_SCORE_MULTIPLIER,
  type ParsedSolveRecord,
} from '../shared/board';
import { applyStreakWin } from '../shared/streak';
import { formatHms, msUntilNextUtcDay } from '../shared/clock';
import { computeAngularDistanceDeg } from '../shared/focus';
import { verifyLock } from '../shared/lock';
import { MIN_SPLASH_PITCH_DEG, PARALLAX_DEG, parallaxTarget, splashPitch } from '../shared/parallax';
import { pickInitialOrientation } from '../shared/projection';
import { generateSculpture } from '../shared/sculpture';
import { getPuzzleForDayNumber, SILHOUETTES } from '../shared/silhouette';

void describe('turns score encoding', () => {
  void it('round trips turns and time', () => {
    const score = encodeTurnsScore(7, 23_456);
    assert.equal(score, 7 * TURNS_SCORE_MULTIPLIER + 23_456);
    assert.deepEqual(decodeTurnsScore(score), { turns: 7, timeMs: 23_456 });
  });

  void it('orders by turns first, then by time', () => {
    const fewSlow = encodeTurnsScore(3, 90_000);
    const manyFast = encodeTurnsScore(4, 5_000);
    assert.ok(fewSlow < manyFast, 'fewer turns wins even when slower');
    assert.ok(encodeTurnsScore(5, 10_000) < encodeTurnsScore(5, 10_001), 'ties on turns break by time');
  });

  void it('caps time so it never bleeds into the turns digits', () => {
    const capped = encodeTurnsScore(2, 10 ** 12);
    assert.deepEqual(decodeTurnsScore(capped), { turns: 2, timeMs: MAX_TIME_IN_SCORE_MS });
    assert.ok(encodeTurnsScore(2, 10 ** 12) < encodeTurnsScore(3, 0));
  });

  void it('caps turns and ignores negatives and fractions', () => {
    assert.equal(decodeTurnsScore(encodeTurnsScore(10 ** 9, 1)).turns, MAX_TURNS_IN_SCORE);
    assert.deepEqual(decodeTurnsScore(encodeTurnsScore(-4, -9)), { turns: 0, timeMs: 0 });
    assert.deepEqual(decodeTurnsScore(encodeTurnsScore(3.9, 1500.7)), { turns: 3, timeMs: 1500 });
    assert.ok(Number.isSafeInteger(encodeTurnsScore(MAX_TURNS_IN_SCORE, MAX_TIME_IN_SCORE_MS)));
  });

  void it('ranks a late first solve, on any day', () => {
    assert.deepEqual(decideNewSolve({ puzzleDayNumber: 2, currentUtcDayNumber: 9 }), {
      ranked: true,
      claimFirstSolver: false,
    });
    assert.deepEqual(decideNewSolve({ puzzleDayNumber: 5, currentUtcDayNumber: 5 }), {
      ranked: true,
      claimFirstSolver: true,
    });
  });

  void it('keeps the first-solver claim own-day only', () => {
    assert.equal(
      decideNewSolve({ puzzleDayNumber: 4, currentUtcDayNumber: 5 }).claimFirstSolver,
      false
    );
    assert.equal(
      decideNewSolve({ puzzleDayNumber: 5, currentUtcDayNumber: 5 }).claimFirstSolver,
      true
    );
  });
});

void describe('ranked record resolution', () => {
  void it('ranks every stored first solve, whenever it was made', () => {
    // Day 2 solved on day 9, and legacy records whose stored flag says
    // unranked: all are first solves, so all rank.
    const late = { time: '5700', turns: '3', peeks: '0', ranked: '1', user: '1yade', day: '9' };
    assert.equal(parseSolveRecord(late)?.ranked, true);
    const legacy = { time: '5700', turns: '3', peeks: '0', ranked: '0', user: '1yade', day: '9' };
    assert.equal(parseSolveRecord(legacy)?.ranked, true);
    assert.equal(parseSolveRecord({ time: '5700', ranked: '0' })?.ranked, true);
    assert.equal(parseSolveRecord({ time: '5700' })?.ranked, true);
  });

  void it('re-reads a stored solve identically: a second solve changes nothing', () => {
    const raw = { time: '5700', turns: '3', peeks: '1', ranked: '1', user: '1yade', day: '9' };
    assert.deepEqual(parseSolveRecord(raw), parseSolveRecord(raw));
    assert.deepEqual(parseSolveRecord(raw), {
      ranked: true,
      timeMs: 5700,
      turns: 3,
      usedPeek: true,
      username: '1yade',
      submittedName: null,
    });
  });

  void it('ranks nothing without a stored solve', () => {
    // Practice posts nothing and a bare start or name is not a solve.
    assert.equal(parseSolveRecord({}), null);
    assert.equal(parseSolveRecord({ startAtMs: '123' }), null);
    assert.equal(parseSolveRecord({ name: 'teapot' }), null);
  });
});

void describe('streak rules', () => {
  void it('extends only on the current day puzzle', () => {
    assert.deepEqual(applyStreakWin({ count: 2, best: 5, lastDay: 4 }, 5, 5), {
      count: 3,
      best: 5,
      lastDay: 5,
    });
  });

  void it('resets after a gap and records a new best', () => {
    assert.deepEqual(applyStreakWin({ count: 4, best: 4, lastDay: 3 }, 5, 5), {
      count: 1,
      best: 4,
      lastDay: 5,
    });
    assert.deepEqual(applyStreakWin({ count: 4, best: 4, lastDay: 4 }, 5, 5), {
      count: 5,
      best: 5,
      lastDay: 5,
    });
  });

  void it('ignores late solves and same-day repeats', () => {
    assert.equal(applyStreakWin({ count: 2, best: 5, lastDay: 4 }, 2, 5), null);
    assert.equal(applyStreakWin({ count: 3, best: 5, lastDay: 5 }, 5, 5), null);
  });
});

void describe('board lists', () => {
  const rec = (over: Partial<ParsedSolveRecord>): ParsedSolveRecord => ({
    ranked: true,
    timeMs: 5700,
    turns: 3,
    usedPeek: false,
    username: '1yade',
    submittedName: null,
    ...over,
  });

  void it('rebuilds legacy turns rows on read and excludes 0-turn records from Fewest', () => {
    // u1: legacy ranked record (0 turns, from before validation), in solves only.
    // u2: legacy ranked record with turns, in solves only.
    // u3: current record, in both zsets.
    const records = new Map<string, ParsedSolveRecord | null>([
      ['u1', rec({ username: 'oldtimer', turns: 0 })],
      ['u2', rec({ username: '1yade', turns: 3, timeMs: 8000 })],
      ['u3', rec({ username: 'friend', turns: 5, timeMs: 6000 })],
    ]);
    const built = buildBoardLists({
      solvesRows: [
        { member: 'u1', score: 5700 },
        { member: 'u3', score: 6000 },
        { member: 'u2', score: 8000 },
      ],
      turnsRows: [{ member: 'u3', score: encodeTurnsScore(5, 6000) }],
      records,
      uid: 'u2',
      parSeconds: 25,
    });
    // Both boards read the same ranked set...
    assert.equal(built.total, 3);
    assert.deepEqual(
      built.fastest.map((e) => e.username),
      ['oldtimer', 'friend', '1yade']
    );
    // ...except 0-turn records, which never appear on Fewest.
    assert.deepEqual(
      built.fewest.map((e) => e.username),
      ['1yade', 'friend']
    );
    // The legacy turns row is rebuilt from the record...
    assert.deepEqual(built.backfillTurns, [
      { member: 'u2', score: encodeTurnsScore(3, 8000) },
    ]);
    assert.deepEqual(built.staleSolves, []);
    assert.deepEqual(built.staleTurns, []);
    assert.equal(built.fastestRank, 3);
    assert.equal(built.fewestRank, 1);
  });

  void it('drops zset members with no ranked record instead of listing them', () => {
    const records = new Map<string, ParsedSolveRecord | null>([
      ['ghost', null],
      ['late', rec({ ranked: false, username: 'late' })],
      ['u1', rec({ username: '1yade' })],
    ]);
    const built = buildBoardLists({
      solvesRows: [
        { member: 'ghost', score: 1000 },
        { member: 'late', score: 2000 },
        { member: 'u1', score: 5700 },
      ],
      turnsRows: [
        { member: 'ghost', score: encodeTurnsScore(1, 1000) },
        { member: 'u1', score: encodeTurnsScore(0, 5700) },
      ],
      records,
      uid: 'u1',
      parSeconds: 25,
    });
    assert.deepEqual(
      built.fastest.map((e) => e.username),
      ['1yade']
    );
    assert.equal(built.total, 1);
    // The 0-turn score row is excluded from Fewest even though the member is ranked.
    assert.deepEqual(built.fewest, []);
    assert.deepEqual(built.staleSolves, ['ghost', 'late']);
    assert.deepEqual(built.staleTurns, ['ghost', 'u1']);
    assert.equal(built.fastestRank, 1);
    assert.equal(built.fewestRank, null);
  });

  void it('counts each solver once with their original values on both boards', () => {
    // One member in both zsets is one ranking, never two.
    const records = new Map<string, ParsedSolveRecord | null>([
      ['u1', rec({ username: '1yade', turns: 3, timeMs: 5700 })],
    ]);
    const built = buildBoardLists({
      solvesRows: [{ member: 'u1', score: 5700 }],
      turnsRows: [{ member: 'u1', score: encodeTurnsScore(3, 5700) }],
      records,
      uid: 'u1',
      parSeconds: 25,
    });
    assert.equal(built.total, 1);
    assert.equal(built.fastest.length, 1);
    assert.equal(built.fewest.length, 1);
    assert.equal(built.fastest[0]?.timeMs, 5700);
    assert.equal(built.fewest[0]?.turns, 3);
    assert.equal(built.fastestRank, 1);
    assert.equal(built.fewestRank, 1);
    assert.deepEqual(built.backfillTurns, []);
  });
});

void describe('server lock verification', () => {
  const { cycle, silhouette } = getPuzzleForDayNumber(1);
  const cubes = generateSculpture(silhouette, cycle).cubes;

  void it('accepts the solution orientation for every silhouette', () => {
    for (const sil of SILHOUETTES) {
      const sculpture = generateSculpture(sil, 0);
      assert.equal(verifyLock(sil, sculpture.cubes, 0, 0), true, sil.id);
    }
  });

  void it('accepts small errors and wrapped yaw', () => {
    assert.equal(verifyLock(silhouette, cubes, 3, -2), true);
    assert.equal(verifyLock(silhouette, cubes, 360, 0), true);
    assert.equal(verifyLock(silhouette, cubes, -360, 0), true);
  });

  void it('rejects the starting orientation and far-off angles', () => {
    const start = pickInitialOrientation(cubes, silhouette, cycle);
    assert.equal(verifyLock(silhouette, cubes, start.yaw, start.pitch), false);
    assert.equal(verifyLock(silhouette, cubes, 90, 0), false);
    assert.equal(verifyLock(silhouette, cubes, 0, 60), false);
  });

  void it('rejects malformed input', () => {
    assert.equal(verifyLock(silhouette, cubes, undefined, 0), false);
    assert.equal(verifyLock(silhouette, cubes, '0', '0'), false);
    assert.equal(verifyLock(silhouette, cubes, Number.NaN, 0), false);
    assert.equal(verifyLock(silhouette, cubes, 0, Number.POSITIVE_INFINITY), false);
    assert.equal(verifyLock(silhouette, cubes, 0, 90), false);
  });
});

void describe('next shadow clock', () => {
  void it('counts down to 00:00 UTC', () => {
    assert.equal(msUntilNextUtcDay(new Date(Date.UTC(2026, 11, 3, 23, 59, 30))), 30_000);
    assert.equal(msUntilNextUtcDay(new Date(Date.UTC(2026, 11, 3, 0, 0, 0))), 86_400_000);
    assert.equal(msUntilNextUtcDay(new Date(Date.UTC(2026, 11, 31, 12, 0, 0))), 12 * 3_600_000);
  });

  void it('shows 11:53:00 at 12:07 UTC and 00:00:01 just before midnight', () => {
    assert.equal(formatHms(msUntilNextUtcDay(new Date('2026-12-03T12:07:00Z'))), '11:53:00');
    assert.equal(formatHms(msUntilNextUtcDay(new Date('2026-12-03T23:59:59Z'))), '00:00:01');
  });

  void it('formats hh:mm:ss and rounds up', () => {
    assert.equal(formatHms(3_661_000), '01:01:01');
    assert.equal(formatHms(1), '00:00:01');
    assert.equal(formatHms(0), '00:00:00');
    assert.equal(formatHms(86_399_001), '24:00:00');
  });
});
void describe('splash parallax', () => {
  void it('never gets closer to the solution than the splash allows', () => {
    for (const hoverMouse of [true, false]) {
      for (let cx = -1.5; cx <= 1.5; cx += 0.25) {
        for (let cy = -1.5; cy <= 1.5; cy += 0.25) {
          for (let tMs = 0; tMs < 60_000; tMs += 1_700) {
            const [oy, op] = parallaxTarget({
              reduced: false,
              hoverMouse,
              cursorSeen: true,
              cursorX: cx,
              cursorY: cy,
              timeMs: tMs,
            });
            assert.ok(Math.abs(oy) <= PARALLAX_DEG + 1e-9 && Math.abs(op) <= PARALLAX_DEG + 1e-9);
            const pitch = splashPitch(op);
            assert.ok(pitch >= MIN_SPLASH_PITCH_DEG);
            for (let yaw = -180; yaw <= 180; yaw += 15) {
              assert.ok(computeAngularDistanceDeg(yaw + oy, pitch) >= MIN_SPLASH_PITCH_DEG - 1e-6);
            }
          }
        }
      }
    }
    // Even a hostile offset is clamped.
    assert.ok(splashPitch(-1000) >= MIN_SPLASH_PITCH_DEG);
  });

  void it('is still under reduced motion, and a mouse that has not moved changes nothing', () => {
    const base = { hoverMouse: true, cursorSeen: true, cursorX: 1, cursorY: 1, timeMs: 5000 };
    assert.deepEqual(parallaxTarget({ ...base, reduced: true }), [0, 0]);
    assert.deepEqual(parallaxTarget({ ...base, reduced: false, cursorSeen: false }), [0, 0]);
  });
});