import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lampBodyBoxPx } from '../shared/brackets';
import {
  CORD_BOB_PX,
  CORD_PULL_MIN,
  CORD_SCULPT_GAP,
  cordAnchorRoom,
  resolveCordClearance,
  sculptureWorstBounds,
  type Box,
  type CordResolution,
} from '../shared/cordClearance';
import { LAMPS, LAMP_IDS } from '../shared/lamps';
import { generateSculpture } from '../shared/sculpture';
import { SILHOUETTES } from '../shared/silhouette';

const STEP_ORDER: Record<CordResolution, number> = {
  none: 0,
  a: 1,
  b: 2,
  c: 3,
  failed: 4,
};

/** Splash camera distance (scene.ts splash call site). */
const SPLASH_DISTANCE = 32;

void describe('cord clearance', () => {
  void it('maps the lamp anchor onto the room', () => {
    // 340x290 room, enamel anchor (57, 96): lampH = 63.8, lampW = 33.
    const lampBox: Box = { x: 85.5, y: 0, w: 33, h: 63.8 };
    const anchor = cordAnchorRoom(lampBox, LAMPS.enamel.cordAnchor);
    assert.ok(Math.abs(anchor.x - 116.85) < 0.01, `anchor.x ${anchor.x}`);
    assert.ok(Math.abs(anchor.y - 52.8) < 0.01, `anchor.y ${anchor.y}`);
  });

  void it('keeps 12px bead clearance on every room, lamp and silhouette', () => {
    assert.equal(SILHOUETTES.length, 14);
    assert.equal(LAMP_IDS.length, 5);
    // Narrow landscape (360x320 viewport): padding L8 R16, gap 16, 0.68/1fr
    // columns -> room (360-40)*0.68/1.68 wide, 320-8-12 tall.
    const walls: Array<[string, number, number]> = [
      ['340x290', 340, 290],
      ['360x300', 360, 300],
      ['390x330', 390, 330],
      ['430x640', 430, 640],
      ['landscape130x300', (360 - 40) * (0.68 / 1.68), 300],
    ];
    const stats = new Map<string, { step: CordResolution; clear: number }>();
    for (const [wallName, wallW, wallH] of walls) {
      const wall: Box = { x: 0, y: 0, w: wallW, h: wallH };
      // Mirror the room CSS: lamp-h clamp, 30cqw anchor, canvas box, plinth base.
      const lampH = Math.max(60, Math.min(112, 0.22 * wallH));
      const lampW = (lampH * 60) / 116;
      const lampX = 0.3 * wallW;
      const lampLeft = lampX - lampW / 2;
      const canvas: Box = { x: 0, y: 0.44 * wallH, w: 0.64 * wallW, h: 0.54 * wallH };
      const floorBase = { x: 0.32 * wallW, y: 0.98 * wallH };
      for (const lampId of LAMP_IDS) {
        const def = LAMPS[lampId];
        const lampBox: Box = { x: lampLeft, y: 0, w: lampW, h: lampH };
        const anchor = cordAnchorRoom(lampBox, def.cordAnchor);
        const lampBody = lampBodyBoxPx(def.bodyBox, lampLeft, 0, lampW, lampH);
        for (const sil of SILHOUETTES) {
          for (const cycle of [0, 1]) {
            const cubes = generateSculpture(sil, cycle).cubes;
            const sculpt = sculptureWorstBounds({
              cubes,
              canvas,
              distance: SPLASH_DISTANCE,
              bobPx: CORD_BOB_PX,
            });
            const res = resolveCordClearance({
              room: wall,
              anchor,
              pullLen: 47,
              travel: 11,
              sculpt,
              lampBody,
              floorBase,
            });
            const key = `${sil.id} c${cycle} ${lampId} ${wallName}`;
            assert.notEqual(res.resolution, 'failed', `${key}: resolution succeeds`);
            assert.ok(
              res.clearance >= CORD_SCULPT_GAP - 1e-6,
              `${key}: clearance ${res.clearance}`
            );
            assert.ok(res.pullLen >= CORD_PULL_MIN, `${key}: pull length ${res.pullLen}`);
            assert.ok(res.dy <= 0.12 * wallH + 1e-9, `${key}: shift ${res.dy}`);
            assert.ok(res.scale >= 0.9 - 1e-9, `${key}: scale ${res.scale}`);
            assert.ok(
              res.beadLow.x >= 0 && res.beadLow.x <= wallW && res.beadLow.y <= wallH,
              `${key}: bead inside the room`
            );
            const statKey = `${lampId} ${wallName}`;
            const prev = stats.get(statKey);
            if (!prev || STEP_ORDER[res.resolution] > STEP_ORDER[prev.step]) {
              stats.set(statKey, { step: res.resolution, clear: res.clearance });
            } else {
              prev.clear = Math.min(prev.clear, res.clearance);
            }
          }
        }
      }
    }
    for (const [key, s] of [...stats.entries()].sort()) {
      console.log(`cord [${key}]: step=${s.step} minClear=${s.clear.toFixed(2)}px`);
    }
  });
});
