import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateUnlocks,
  isLampId,
  LAMPS,
  LAMP_IDS,
  parseLampId,
  progressFor,
  validateEquip,
  type LampId,
  type LampStats,
} from '../shared/lamps';

const ZERO: LampStats = { totalRankedSolves: 0, bestStreak: 0, firstSolverPuzzles: 0 };

function ownedIds(stats: LampStats): LampId[] {
  return [...evaluateUnlocks(stats)].sort();
}

void describe('lamp unlocks', () => {
  void it('enamel is owned by everyone, even with zero stats', () => {
    assert.deepEqual(ownedIds(ZERO), ['enamel']);
  });

  void it('opal unlocks at exactly one ranked solve', () => {
    assert.ok(!evaluateUnlocks(ZERO).has('opal'));
    assert.ok(evaluateUnlocks({ ...ZERO, totalRankedSolves: 1 }).has('opal'));
    assert.deepEqual(ownedIds({ ...ZERO, totalRankedSolves: 1 }), ['enamel', 'opal']);
  });

  void it('verdigris unlocks at a best streak of 3, not 2', () => {
    assert.ok(!evaluateUnlocks({ ...ZERO, bestStreak: 2 }).has('verdigris'));
    assert.ok(evaluateUnlocks({ ...ZERO, bestStreak: 3 }).has('verdigris'));
  });

  void it('lantern unlocks at a best streak of 7, not 6', () => {
    assert.ok(!evaluateUnlocks({ ...ZERO, bestStreak: 6 }).has('lantern'));
    assert.ok(evaluateUnlocks({ ...ZERO, bestStreak: 7 }).has('lantern'));
  });

  void it('streak lamps use the best streak ever, not the current one', () => {
    // A lapsed player (one solve long ago, best streak 7 from back then) keeps Lantern.
    const lapsed: LampStats = { totalRankedSolves: 8, bestStreak: 7, firstSolverPuzzles: 0 };
    assert.deepEqual(ownedIds(lapsed), ['enamel', 'lantern', 'opal', 'verdigris']);
  });

  void it('filament unlocks from the first-solver counter, never from the streak', () => {
    // A long streak alone must not grant Filament (the streak.best proxy bug).
    assert.ok(!evaluateUnlocks({ ...ZERO, bestStreak: 30 }).has('filament'));
    assert.ok(!evaluateUnlocks({ ...ZERO, firstSolverPuzzles: 0 }).has('filament'));
    assert.ok(evaluateUnlocks({ ...ZERO, firstSolverPuzzles: 1 }).has('filament'));
    assert.ok(evaluateUnlocks({ ...ZERO, firstSolverPuzzles: 2 }).has('filament'));
  });

  void it('practice never counts: zero ranked solves unlocks nothing new', () => {
    // Practice solves never reach the counters: the client never POSTs /solve in
    // practice mode, and the server increments solves/firstLamps only for ranked
    // solves. So a player with only practice rounds still has zero stats.
    assert.deepEqual(ownedIds(ZERO), ['enamel']);
  });

  void it('evaluation is pure and idempotent: same stats, same set, every time', () => {
    const stats: LampStats = { totalRankedSolves: 4, bestStreak: 5, firstSolverPuzzles: 1 };
    const first = evaluateUnlocks(stats);
    const second = evaluateUnlocks({ ...stats });
    assert.deepEqual([...first].sort(), [...second].sort());
    // Re-evaluating cannot lose lamps either.
    assert.ok(first.has('opal') && first.has('verdigris') && first.has('filament'));
  });

  void it('ownership only grows with stats: bigger stats are a superset', () => {
    const small: LampStats = { totalRankedSolves: 1, bestStreak: 2, firstSolverPuzzles: 0 };
    const big: LampStats = { totalRankedSolves: 9, bestStreak: 9, firstSolverPuzzles: 3 };
    const smallSet = evaluateUnlocks(small);
    const bigSet = evaluateUnlocks(big);
    for (const id of smallSet) assert.ok(bigSet.has(id), `lost ${id}`);
    assert.deepEqual(ownedIds(big), ['enamel', 'filament', 'lantern', 'opal', 'verdigris']);
  });
});

void describe('lamp progress', () => {
  void it('enamel has no progress (always owned)', () => {
    assert.equal(progressFor('enamel', ZERO), null);
  });

  void it('opal tracks the first ranked solve', () => {
    assert.deepEqual(progressFor('opal', ZERO), { current: 0, target: 1 });
    assert.deepEqual(progressFor('opal', { ...ZERO, totalRankedSolves: 1 }), { current: 1, target: 1 });
  });

  void it('streak lamps track days and cap at the target', () => {
    assert.deepEqual(progressFor('verdigris', { ...ZERO, bestStreak: 2 }), { current: 2, target: 3 });
    assert.deepEqual(progressFor('verdigris', { ...ZERO, bestStreak: 9 }), { current: 3, target: 3 });
    assert.deepEqual(progressFor('lantern', { ...ZERO, bestStreak: 5 }), { current: 5, target: 7 });
    assert.deepEqual(progressFor('lantern', { ...ZERO, bestStreak: 30 }), { current: 7, target: 7 });
  });

  void it('filament tracks the first-solver counter', () => {
    assert.deepEqual(progressFor('filament', ZERO), { current: 0, target: 1 });
    assert.deepEqual(progressFor('filament', { ...ZERO, firstSolverPuzzles: 1 }), { current: 1, target: 1 });
    assert.deepEqual(progressFor('filament', { ...ZERO, firstSolverPuzzles: 4 }), { current: 1, target: 1 });
  });
});

void describe('lamp ids and equip validation', () => {
  void it('accepts the five known ids', () => {
    for (const id of LAMP_IDS) assert.equal(isLampId(id), true);
  });

  void it('rejects unknown, empty and wrong-case ids', () => {
    assert.equal(isLampId('brass'), false);
    assert.equal(isLampId(''), false);
    assert.equal(isLampId(undefined), false);
    assert.equal(isLampId('Opal'), false);
    assert.equal(isLampId(' OPAL '), false);
  });

  void it('parseLampId falls back to enamel', () => {
    assert.equal(parseLampId('opal'), 'opal');
    assert.equal(parseLampId('brass'), 'enamel');
    assert.equal(parseLampId(undefined), 'enamel');
  });

  void it('validateEquip rejects unknown ids before ownership', () => {
    const owned = new Set<LampId>(['enamel', 'opal']);
    assert.equal(validateEquip('brass', owned), 'unknown');
    assert.equal(validateEquip(undefined, owned), 'unknown');
    assert.equal(validateEquip('', owned), 'unknown');
  });

  void it('validateEquip rejects valid ids the player does not own', () => {
    const owned = new Set<LampId>(['enamel', 'opal']);
    assert.equal(validateEquip('lantern', owned), 'unowned');
    assert.equal(validateEquip('filament', owned), 'unowned');
    assert.equal(validateEquip('verdigris', owned), 'unowned');
  });

  void it('validateEquip accepts owned ids', () => {
    const owned = new Set<LampId>(['enamel', 'opal']);
    assert.equal(validateEquip('enamel', owned), 'ok');
    assert.equal(validateEquip('opal', owned), 'ok');
  });
});

void describe('lamp definitions', () => {
  void it('has five lamps with unique names and sane light values', () => {
    assert.equal(LAMP_IDS.length, 5);
    const names = new Set(LAMP_IDS.map((id) => LAMPS[id].name));
    assert.equal(names.size, 5);
    for (const id of LAMP_IDS) {
      const def = LAMPS[id];
      assert.ok(def.tintStrength >= 0 && def.tintStrength <= 1, `${id} tintStrength`);
      assert.ok(def.poolScale > 0, `${id} poolScale`);
      assert.ok(def.poolEdge > 0, `${id} poolEdge`);
      assert.ok(def.humPitch > 0, `${id} humPitch`);
      assert.ok(def.conditionText.length > 0, `${id} conditionText`);
      assert.match(def.tintColor, /^#[0-9a-f]{6}$/i, `${id} tintColor`);
    }
    // Enamel is the untinted default.
    assert.equal(LAMPS.enamel.tintStrength, 0);
    assert.equal(LAMPS.enamel.poolScale, 1);
    assert.equal(LAMPS.enamel.poolEdge, 1);
  });

  void it('gives every lamp a sane body box containing its cord anchor', () => {
    for (const id of LAMP_IDS) {
      const def = LAMPS[id];
      const b = def.bodyBox;
      assert.ok(Number.isFinite(b.x + b.y + b.w + b.h), `${id} bodyBox finite`);
      assert.ok(b.w > 10 && b.h > 20, `${id} bodyBox non-degenerate`);
      assert.ok(b.x >= -2 && b.y >= -2, `${id} bodyBox near the viewport`);
      assert.ok(b.x + b.w <= 62 && b.y + b.h <= 118, `${id} bodyBox near the viewport`);
      const a = def.cordAnchor;
      assert.ok(
        a.x >= b.x && a.x <= b.x + b.w && a.y >= b.y && a.y <= b.y + b.h,
        `${id} anchor on the body`
      );
    }
  });

  void it('wraps every lamp body in a measurable group', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const builders = readFileSync(join(here, '..', 'client', 'lamps.ts'), 'utf8');
    const groups = builders.match(/<g class="lamp-body">/g) ?? [];
    assert.equal(groups.length, 5, 'one .lamp-body group per lamp builder');
    const splash = readFileSync(join(here, '..', 'client', 'splash.html'), 'utf8');
    assert.ok(splash.includes('<g class="lamp-body">'), 'static enamel keeps its group');
  });
});
