import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeStars, getDifficultyForDayOfWeek, getEffectiveFocusRadius } from '../shared/difficulty';
import { computeFocusState, isSolvedOrientation, normalizeAngleDeg } from '../shared/focus';
import {
  computeGridIoU,
  computeSculptureIoU,
  pickInitialOrientation,
  projectSculptureToGrid,
} from '../shared/projection';
import { createRng, hashString } from '../shared/rng';
import { generateSculpture, MAX_SCULPTURE_CUBES } from '../shared/sculpture';
import {
  getDayNumberForDate,
  getPuzzleForDayNumber,
  parseSilhouetteGrid,
  SILHOUETTES,
  validateSilhouette,
} from '../shared/silhouette';

void describe('rng', () => {
  void it('produces deterministic sequences from the same seed', () => {
    const a = createRng(hashString('c1-cat:0'));
    const b = createRng(hashString('c1-cat:0'));
    for (let i = 0; i < 10; i += 1) {
      assert.equal(a(), b());
    }
  });
});

void describe('silhouettes', () => {
  void it('has 14 valid connected silhouettes', () => {
    assert.equal(SILHOUETTES.length, 14);
    for (const sil of SILHOUETTES) {
      const res = validateSilhouette(sil);
      assert.equal(res.valid, true, `${sil.id}: ${res.errors.join(', ')}`);
    }
  });

  void it('cycles daily puzzles without repeating until cycle exhausted', () => {
    const seen = new Set<string>();
    for (let day = 1; day <= SILHOUETTES.length; day += 1) {
      const p = getPuzzleForDayNumber(day);
      seen.add(p.silhouette.id);
    }
    assert.equal(seen.size, SILHOUETTES.length);
    assert.equal(getDayNumberForDate(new Date('2026-12-01T12:00:00Z')), 1);
  });
});

void describe('sculpture and projection', () => {
  void it('builds <= 400 cubes and recovers silhouette at (0,0)', () => {
    for (const sil of SILHOUETTES) {
      const sculpture = generateSculpture(sil, 0);
      assert.ok(sculpture.cubes.length <= MAX_SCULPTURE_CUBES);
      const solIoU = computeSculptureIoU(sculpture.cubes, sil, 0, 0);
      assert.ok(solIoU >= 0.98, `${sil.id} solution IoU ${solIoU}`);
      const init = pickInitialOrientation(sculpture.cubes, sil, 0);
      const initIoU = computeSculptureIoU(sculpture.cubes, sil, init.yaw, init.pitch);
      assert.ok(initIoU <= 0.5, `${sil.id} init IoU ${initIoU}`);
    }
  });

  void it('cached IoU equals uncached IoU at several orientations', () => {
    // Mirrors the frame loop: one shared projection plus the target grid
    // parsed once per puzzle, instead of computeSculptureIoU per frame.
    const orientations: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [45, 10],
      [-30, -20],
      [110, 30],
      [-170, 60],
    ];
    for (const day of [1, 5, 9]) {
      const puzzle = getPuzzleForDayNumber(day);
      const sculpture = generateSculpture(puzzle.silhouette, puzzle.cycle);
      const target = parseSilhouetteGrid(puzzle.silhouette.grid);
      for (const [yaw, pitch] of orientations) {
        const uncached = computeSculptureIoU(sculpture.cubes, puzzle.silhouette, yaw, pitch);
        const cached = computeGridIoU(
          projectSculptureToGrid(sculpture.cubes, yaw, pitch),
          target
        );
        assert.equal(cached, uncached, `day ${day} at (${yaw},${pitch})`);
      }
    }
  });
});

void describe('focus and difficulty', () => {
  void it('returns monotonic focus and locks within 5 degrees', () => {
    const mon = getDifficultyForDayOfWeek(1);
    assert.equal(mon.depthZ, 2);
    assert.equal(mon.peekDelaySeconds, 30);

    const sun = getDifficultyForDayOfWeek(0);
    assert.equal(sun.ambiguous, true);
    assert.equal(sun.focusRadiusDeg, 26);
    assert.ok(sun.focusRadiusDeg < mon.focusRadiusDeg);
    assert.equal(mon.focusRadiusDeg, 48);
    assert.equal(getDifficultyForDayOfWeek(3).focusRadiusDeg, 40);
    assert.equal(getDifficultyForDayOfWeek(5).focusRadiusDeg, 32);
    assert.equal(computeStars(20000, mon.parSeconds, false), 3);
    assert.equal(computeStars(45000, mon.parSeconds, false), 2);
    assert.equal(computeStars(90000, mon.parSeconds, false), 1);
    assert.equal(computeStars(20000, mon.parSeconds, true), 2);

    const fFar = computeFocusState(80, 30, 100);
    const fNear = computeFocusState(10, 5, 100);
    const fExact = computeFocusState(0, 0, 100);

    assert.ok(fExact.focus > fNear.focus);
    assert.ok(fNear.focus > fFar.focus);
    assert.equal(fExact.blurPx, 0);
    assert.equal(isSolvedOrientation(3, 0.5), true);
    assert.equal(normalizeAngleDeg(270), -90);
  });
});

void describe('focus assist', () => {
  void it('grows R by 25% per 30s after 2x par, capped at 2x', () => {
    const base = 48;
    const par = 30;
    assert.equal(getEffectiveFocusRadius(base, par, 0), base);
    assert.equal(getEffectiveFocusRadius(base, par, 89), base);
    assert.equal(getEffectiveFocusRadius(base, par, 60 + 29.9), base);
    assert.equal(getEffectiveFocusRadius(base, par, 60 + 30), base * 1.25);
    assert.equal(getEffectiveFocusRadius(base, par, 60 + 60), base * 1.5);
    assert.equal(getEffectiveFocusRadius(base, par, 60 + 120), base * 2);
    assert.equal(getEffectiveFocusRadius(base, par, 60 + 1000), base * 2);
  });
});