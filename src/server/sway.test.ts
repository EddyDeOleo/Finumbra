import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeAngularDistanceDeg } from '../shared/focus';
import { BASE_SPLASH_PITCH_DEG, PARALLAX_DEG, parallaxTarget, splashPitch } from '../shared/parallax';
import { pickInitialOrientation } from '../shared/projection';
import { generateSculpture } from '../shared/sculpture';
import { SILHOUETTES } from '../shared/silhouette';
import {
  applySway,
  canAttemptLock,
  SWAY_MIN_DISTANCE_DEG,
  SWAY_PITCH_AMPLITUDE_DEG,
  SWAY_YAW_AMPLITUDE_DEG,
  swayOffset,
} from '../shared/sway';

const SEEDS = 30;
/** Sway periods are 5.2s/7.1s; 60s at 4Hz covers the path several times over. */
const PATH_SECONDS = 60;
const PATH_STEP_S = 0.25;

void describe('intro sway', () => {
  void it('stays at least 35 degrees from the solution on every puzzle', () => {
    let globalMin = Infinity;
    let globalMinAt = '';
    for (const sil of SILHOUETTES) {
      for (let cycle = 0; cycle < SEEDS; cycle += 1) {
        const sculpture = generateSculpture(sil, cycle);
        const init = pickInitialOrientation(sculpture.cubes, sil, cycle);
        for (let t = 0; t <= PATH_SECONDS; t += PATH_STEP_S) {
          const sway = swayOffset(t * 1000);
          const ori = applySway(init.yaw, init.pitch, sway.dYaw, sway.dPitch);
          const dist = computeAngularDistanceDeg(ori.yaw, ori.pitch);
          if (dist < globalMin) {
            globalMin = dist;
            globalMinAt = `${sil.id} cycle=${cycle} t=${t.toFixed(2)}s`;
          }
          assert.ok(
            dist >= SWAY_MIN_DISTANCE_DEG,
            `${sil.id} cycle=${cycle} t=${t.toFixed(2)}s: sway distance ${dist.toFixed(2)} < ${SWAY_MIN_DISTANCE_DEG}`
          );
        }
      }
    }
    console.log(`sway min angular distance: ${globalMin.toFixed(2)}deg at ${globalMinAt}`);
  });

  void it('never spins: it stays within its amplitude of the start', () => {
    for (const sil of SILHOUETTES) {
      for (let cycle = 0; cycle < SEEDS; cycle += 1) {
        const sculpture = generateSculpture(sil, cycle);
        const init = pickInitialOrientation(sculpture.cubes, sil, cycle);
        for (let t = 0; t <= PATH_SECONDS; t += PATH_STEP_S) {
          const sway = swayOffset(t * 1000);
          const ori = applySway(init.yaw, init.pitch, sway.dYaw, sway.dPitch);
          assert.ok(
            Math.abs(sway.dYaw) <= SWAY_YAW_AMPLITUDE_DEG + 1e-9 &&
              Math.abs(sway.dPitch) <= SWAY_PITCH_AMPLITUDE_DEG + 1e-9,
            `${sil.id} cycle=${cycle}: sway offset exceeds amplitude`
          );
          // applySway only ever scales the offset down toward the start.
          assert.ok(
            Math.abs(ori.yaw - init.yaw) <= SWAY_YAW_AMPLITUDE_DEG + 1e-9 ||
              Math.abs(ori.yaw - init.yaw) >= 360 - SWAY_YAW_AMPLITUDE_DEG - 1e-9,
            `${sil.id} cycle=${cycle}: sway yaw left its amplitude`
          );
        }
      }
    }
  });

  void it('keeps splash sway plus parallax at least 35 degrees out, on every puzzle', () => {
    // The eased parallax offsets always stay within [-8, 8]; corners cover the hull.
    const corners: ReadonlyArray<readonly [number, number]> = [
      [-PARALLAX_DEG, -PARALLAX_DEG],
      [-PARALLAX_DEG, PARALLAX_DEG],
      [PARALLAX_DEG, -PARALLAX_DEG],
      [PARALLAX_DEG, PARALLAX_DEG],
    ];
    let globalMin = Infinity;
    let globalMinAt = '';
    for (const sil of SILHOUETTES) {
      for (let cycle = 0; cycle < SEEDS; cycle += 1) {
        const sculpture = generateSculpture(sil, cycle);
        const init = pickInitialOrientation(sculpture.cubes, sil, cycle);
        for (let t = 0; t <= PATH_SECONDS; t += PATH_STEP_S) {
          const sway = swayOffset(t * 1000);
          const drift = parallaxTarget({
            reduced: false,
            hoverMouse: false,
            cursorSeen: false,
            cursorX: 0,
            cursorY: 0,
            timeMs: t * 1000,
          });
          const offsets: ReadonlyArray<readonly [number, number]> = [...corners, drift];
          for (const [offYaw, offPitch] of offsets) {
            // Exact splash pipeline: sway + parallax through applySway, then the pitch floor.
            const ori = applySway(
              init.yaw,
              BASE_SPLASH_PITCH_DEG,
              sway.dYaw + offYaw,
              sway.dPitch + offPitch
            );
            const pitchEff = splashPitch(ori.pitch - BASE_SPLASH_PITCH_DEG);
            const dist = computeAngularDistanceDeg(ori.yaw, pitchEff);
            if (dist < globalMin) {
              globalMin = dist;
              globalMinAt = `${sil.id} cycle=${cycle} t=${t.toFixed(2)}s`;
            }
            assert.ok(
              dist >= SWAY_MIN_DISTANCE_DEG,
              `${sil.id} cycle=${cycle} t=${t.toFixed(2)}s: splash distance ${dist.toFixed(2)} < ${SWAY_MIN_DISTANCE_DEG}`
            );
          }
        }
      }
    }
    console.log(`splash min angular distance: ${globalMin.toFixed(2)}deg at ${globalMinAt}`);
  });

  void it('holds for any start orientation in the initial range (covers practice seeds)', () => {
    // Practice mode draws random cycles, so check the whole initial-orientation
    // rectangle: yaw in +/-[70, 150], pitch in +/-[20, 45].
    const yaws: number[] = [];
    for (let y = 70; y <= 150; y += 5) yaws.push(y, -y);
    const pitches: number[] = [];
    for (let p = 20; p <= 45; p += 5) pitches.push(p, -p);
    const gameCorners: ReadonlyArray<readonly [number, number]> = [
      [-SWAY_YAW_AMPLITUDE_DEG, -SWAY_PITCH_AMPLITUDE_DEG],
      [-SWAY_YAW_AMPLITUDE_DEG, SWAY_PITCH_AMPLITUDE_DEG],
      [SWAY_YAW_AMPLITUDE_DEG, -SWAY_PITCH_AMPLITUDE_DEG],
      [SWAY_YAW_AMPLITUDE_DEG, SWAY_PITCH_AMPLITUDE_DEG],
    ];
    for (const baseYaw of yaws) {
      for (const basePitch of pitches) {
        for (const [dYaw, dPitch] of gameCorners) {
          const ori = applySway(baseYaw, basePitch, dYaw, dPitch);
          const dist = computeAngularDistanceDeg(ori.yaw, ori.pitch);
          assert.ok(
            dist >= SWAY_MIN_DISTANCE_DEG,
            `base (${baseYaw}, ${basePitch}): sway distance ${dist.toFixed(2)} < ${SWAY_MIN_DISTANCE_DEG}`
          );
        }
      }
    }
  });
});

void describe('lock gating', () => {
  void it('requires real player input and refuses to fire while swaying', () => {
    assert.equal(canAttemptLock(false, true, false), true);
    assert.equal(canAttemptLock(false, false, true), false);
    assert.equal(canAttemptLock(false, false, false), false);
    assert.equal(canAttemptLock(false, true, true), false);
    assert.equal(canAttemptLock(true, true, false), false);
  });
});
