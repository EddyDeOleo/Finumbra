import { clamp, computeFocusState, isSolvedOrientation, normalizeAngleDeg } from '../src/shared/focus';
import { computeSculptureIoU, pickInitialOrientation } from '../src/shared/projection';
import { createRng, getPuzzleSeed } from '../src/shared/rng';
import { generateSculpture } from '../src/shared/sculpture';
import { SILHOUETTES, type SilhouetteDef } from '../src/shared/silhouette';

// NOTE: this is a rough model of a hill-climbing player. Real playtest times take
// priority over these numbers when tuning R and par.
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TRIALS_PER_SILHOUETTE = 60;

function simulateOne(sil: SilhouetteDef, trial: number): number {
  const sculpture = generateSculpture(sil, trial);
  const init = pickInitialOrientation(sculpture.cubes, sil, trial);
  const rng = createRng(getPuzzleSeed(sil.id, trial) ^ 0x517cc1b7);

  let yaw = init.yaw;
  let pitch = init.pitch;
  const R = sculpture.difficulty.focusRadiusDeg;

  // Human-like search: ~0.9s per exploratory drag/probe when focus==0,
  // ~0.65s per hill-climbing adjustment once focus > 0.
  let elapsedSec = 2.0; // initial orientation glance
  const stepDeg = 15;

  for (let iter = 0; iter < 250; iter += 1) {
    const curFocus = computeFocusState(yaw, pitch, R);
    const iou = computeSculptureIoU(sculpture.cubes, sil, yaw, pitch);
    if (isSolvedOrientation(curFocus.distanceDeg, iou)) {
      return elapsedSec;
    }

    if (curFocus.focus === 0) {
      // Outside focus radius R: human explores with coarse sweeps
      // One sweep = one drag gesture. The player sees the blur change along the
      // sweep, so it stops at the first sample where the shadow starts to sharpen.
      const dYaw = (rng() < 0.5 ? -1 : 1) * (30 + rng() * 60);
      const dPitch = (rng() < 0.5 ? -1 : 1) * (5 + rng() * 25);
      const SAMPLES = 6;
      for (let s = 1; s <= SAMPLES; s += 1) {
        yaw = normalizeAngleDeg(yaw + dYaw / SAMPLES);
        pitch = clamp(pitch + dPitch / SAMPLES, -80, 80);
        if (computeFocusState(yaw, pitch, R).focus > 0) break;
      }
      elapsedSec += 0.9;
    } else {
      // Inside focus radius R: hill-climb on 4-neighborhood with slight noise
      const candidates: [number, number][] = [
        [normalizeAngleDeg(yaw + stepDeg), pitch],
        [normalizeAngleDeg(yaw - stepDeg), pitch],
        [yaw, clamp(pitch + stepDeg, -80, 80)],
        [yaw, clamp(pitch - stepDeg, -80, 80)],
        [normalizeAngleDeg(yaw + 5), pitch],
        [normalizeAngleDeg(yaw - 5), pitch],
        [yaw, clamp(pitch + 5, -80, 80)],
        [yaw, clamp(pitch - 5, -80, 80)],
      ];
      let bestYaw = yaw;
      let bestPitch = pitch;
      let bestFocus = curFocus.focus;
      for (const [cy, cp] of candidates) {
        const f = computeFocusState(cy, cp, R).focus;
        if (f > bestFocus) {
          bestFocus = f;
          bestYaw = cy;
          bestPitch = cp;
        }
      }
      yaw = bestYaw;
      pitch = bestPitch;
      elapsedSec += 0.65;
    }
  }

  return elapsedSec;
}

function main(): void {
  const byDay = new Map<number, number[]>();
  for (const sil of SILHOUETTES) {
    const times: number[] = [];
    for (let t = 0; t < TRIALS_PER_SILHOUETTE; t += 1) {
      times.push(simulateOne(sil, t));
    }
    const existing = byDay.get(sil.dayOfWeek) ?? [];
    byDay.set(sil.dayOfWeek, existing.concat(times));
  }

  console.log('Simulated hill-climbing solve times (median):');
  for (const day of [1, 2, 3, 4, 5, 6, 0]) {
    const arr = (byDay.get(day) ?? []).sort((a, b) => a - b);
    const mid = arr[Math.floor(arr.length / 2)] ?? 0;
    console.log(`  ${DAY_NAMES[day]}: ${mid.toFixed(1)}s`);
  }
}

main();
