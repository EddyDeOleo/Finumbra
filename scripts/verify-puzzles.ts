import { computeAngularDistanceDeg, computeFocusState } from '../src/shared/focus.ts';
import {
  BASE_SPLASH_PITCH_DEG,
  PARALLAX_DEG,
  parallaxTarget,
  splashPitch,
} from '../src/shared/parallax.ts';
import { computeSculptureIoU, pickInitialOrientation } from '../src/shared/projection.ts';
import { generateSculpture, MAX_SCULPTURE_CUBES } from '../src/shared/sculpture.ts';
import { SILHOUETTES, validateSilhouette } from '../src/shared/silhouette.ts';
import { applySway, SWAY_MIN_DISTANCE_DEG, swayOffset } from '../src/shared/sway.ts';

const SEEDS_PER_SILHOUETTE = 30;

function main(): void {
  const failures: string[] = [];

  for (const sil of SILHOUETTES) {
    const val = validateSilhouette(sil);
    if (!val.valid) {
      failures.push(`[${sil.id}] invalid silhouette: ${val.errors.join('; ')}`);
      continue;
    }

    for (let cycle = 0; cycle < SEEDS_PER_SILHOUETTE; cycle += 1) {
      const sculpture = generateSculpture(sil, cycle);

      if (sculpture.cubes.length > MAX_SCULPTURE_CUBES) {
        failures.push(
          `[${sil.id} cycle=${cycle}] cube count ${sculpture.cubes.length} > ${MAX_SCULPTURE_CUBES}`
        );
      }

      const solutionIoU = computeSculptureIoU(sculpture.cubes, sil, 0, 0);
      if (solutionIoU < 0.98) {
        failures.push(`[${sil.id} cycle=${cycle}] solution IoU ${solutionIoU.toFixed(3)} < 0.98`);
      }

      const init = pickInitialOrientation(sculpture.cubes, sil, cycle);
      const initIoU = computeSculptureIoU(sculpture.cubes, sil, init.yaw, init.pitch);
      if (initIoU > 0.5) {
        failures.push(`[${sil.id} cycle=${cycle}] initial IoU ${initIoU.toFixed(3)} > 0.5`);
      }

      // Check monotonic focus along the direct path from initial orientation to (0, 0)
      let prevFocus = -1;
      for (let step = 0; step <= 20; step += 1) {
        const t = step / 20;
        const yaw = init.yaw * (1 - t);
        const pitch = init.pitch * (1 - t);
        const { focus } = computeFocusState(yaw, pitch, sculpture.difficulty.focusRadiusDeg);
        if (focus + 1e-9 < prevFocus) {
          failures.push(
            `[${sil.id} cycle=${cycle}] non-monotonic focus at t=${t}: ${focus} < ${prevFocus}`
          );
          break;
        }
        prevFocus = focus;
      }

      // The intro sway (game and splash) must never come within 35 degrees of
      // the solution: simulate the sway path plus worst-case parallax corners.
      let minSwayDist = Infinity;
      const corners: ReadonlyArray<readonly [number, number]> = [
        [-PARALLAX_DEG, -PARALLAX_DEG],
        [-PARALLAX_DEG, PARALLAX_DEG],
        [PARALLAX_DEG, -PARALLAX_DEG],
        [PARALLAX_DEG, PARALLAX_DEG],
      ];
      for (let t = 0; t <= 60; t += 0.25) {
        const sway = swayOffset(t * 1000);
        const gameOri = applySway(init.yaw, init.pitch, sway.dYaw, sway.dPitch);
        minSwayDist = Math.min(
          minSwayDist,
          computeAngularDistanceDeg(gameOri.yaw, gameOri.pitch)
        );
        const drift = parallaxTarget({
          reduced: false,
          hoverMouse: false,
          cursorSeen: false,
          cursorX: 0,
          cursorY: 0,
          timeMs: t * 1000,
        });
        for (const [offYaw, offPitch] of [...corners, drift]) {
          const splashOri = applySway(
            init.yaw,
            BASE_SPLASH_PITCH_DEG,
            sway.dYaw + offYaw,
            sway.dPitch + offPitch
          );
          const pitchEff = splashPitch(splashOri.pitch - BASE_SPLASH_PITCH_DEG);
          minSwayDist = Math.min(
            minSwayDist,
            computeAngularDistanceDeg(splashOri.yaw, pitchEff)
          );
        }
      }
      if (minSwayDist < SWAY_MIN_DISTANCE_DEG) {
        failures.push(
          `[${sil.id} cycle=${cycle}] sway min distance ${minSwayDist.toFixed(2)} < ${SWAY_MIN_DISTANCE_DEG}`
        );
      }
    }

    console.log(
      `OK  ${sil.id.padEnd(16)} (${sil.theme.padEnd(9)}) cells=${val.cellCount} components=${val.components}`
    );
  }

  if (failures.length > 0) {
    console.error('\nVerification FAILED:');
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  console.log(
    `\nAll ${SILHOUETTES.length} silhouettes x ${SEEDS_PER_SILHOUETTE} seeds passed verification.`
  );
}

main();
