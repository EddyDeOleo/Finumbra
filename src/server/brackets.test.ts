import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  boxesOverlap,
  boxInside,
  BRACKET_FIT_STANDOFF,
  computeShadowBox,
  ENDED_LAMP_X_FRAC,
  figureBoxPx,
  figureCellBox,
  figureMaskBox,
  frameBoxAtT,
  LAMP_FRAME_GAP,
  lampBodyBoxPx,
  lampCordBoxPx,
  MAX_SHADOW_SHIFT_FRAC,
  MIN_BRACKET_GAP,
  MIN_SHADOW_SCALE,
  PLAYING_LAMP_X_FRAC,
  PREF_BRACKET_GAP,
  resolveFrame,
  type Box,
  type FrameResolution,
  type RoomMode,
} from '../shared/brackets';
import { CORD_FIXTURE_Y } from '../shared/cord';
import { LAMPS, LAMP_IDS } from '../shared/lamps';
import { parseSilhouetteGrid, SILHOUETTES } from '../shared/silhouette';

const STEP_ORDER: Record<FrameResolution, number> = {
  none: 0,
  a: 1,
  b: 2,
  c: 3,
  d: 4,
  failed: 5,
};

void describe('bracket frame', () => {
  void it('pins the frame contract constants', () => {
    assert.equal(MIN_BRACKET_GAP, 16);
    assert.equal(PREF_BRACKET_GAP, 28);
    assert.equal(LAMP_FRAME_GAP, 10);
    assert.equal(MAX_SHADOW_SHIFT_FRAC, 0.12);
    assert.equal(MIN_SHADOW_SCALE, 0.9);
    assert.equal(BRACKET_FIT_STANDOFF, 26);
  });

  void it('maps live masks exactly like target grids', () => {
    for (const sil of SILHOUETTES) {
      assert.deepEqual(figureMaskBox(parseSilhouetteGrid(sil.grid)), figureCellBox(sil.grid));
    }
  });

  void it('resolves the frame clear of the lamp on every wall, lamp and silhouette', () => {
    assert.equal(SILHOUETTES.length, 14);
    assert.equal(LAMP_IDS.length, 5);
    const walls: Array<[number, number]> = [
      [328, 300],
      [360, 420],
      [640, 420],
    ];
    const modes: RoomMode[] = ['playing', 'ended'];
    const stats = new Map<string, { step: FrameResolution; clear: number; gap: number }>();
    for (const [wallW, wallH] of walls) {
      const wall: Box = { x: 0, y: 0, w: wallW, h: wallH };
      for (const lampId of LAMP_IDS) {
        const def = LAMPS[lampId];
        for (const mode of modes) {
          const fitted = computeShadowBox({ wallW, wallH, mode });
          const lampX = (mode === 'ended' ? ENDED_LAMP_X_FRAC : PLAYING_LAMP_X_FRAC) * wallW;
          const lampW = (fitted.lampH * 60) / 116;
          const lampLeft = lampX - lampW / 2;
          const lampBody = lampBodyBoxPx(def.bodyBox, lampLeft, 0, lampW, fitted.lampH);
          const cord = lampCordBoxPx(lampLeft, 0, lampW, fitted.lampH, CORD_FIXTURE_Y[lampId], 0);
          for (const sil of SILHOUETTES) {
            const figure = figureBoxPx(sil.grid, fitted.box);
            const res = resolveFrame({ wall, lampBody, cord, shadow: fitted.box, figure });
            const key = `${sil.id} ${lampId} ${wallW}x${wallH} ${mode}`;
            assert.notEqual(res.resolution, 'failed', `${key}: resolution succeeds`);
            assert.ok(
              res.p.top <= 28 + 1e-9 &&
                res.p.right <= 28 + 1e-9 &&
                res.p.bottom <= 28 + 1e-9 &&
                res.p.left <= 28 + 1e-9,
              `${key}: padding never above 28`
            );
            assert.ok(res.gap >= MIN_BRACKET_GAP - 1e-6, `${key}: shadow gap ${res.gap}`);
            assert.ok(
              res.lampClearance >= LAMP_FRAME_GAP - 1e-6,
              `${key}: lamp clearance ${res.lampClearance}`
            );
            assert.ok(boxInside(res.frame, wall), `${key}: frame inside the wall`);
            assert.ok(res.scale >= MIN_SHADOW_SCALE - 1e-9, `${key}: scale ${res.scale}`);
            assert.ok(res.dy <= MAX_SHADOW_SHIFT_FRAC * wallH + 1e-9, `${key}: dy ${res.dy}`);
            assert.ok(boxInside(res.lampMoved, wall), `${key}: moved lamp inside the wall`);
            for (const t of [0, 0.5, 1]) {
              const box = frameBoxAtT(res.frame, res.rest, t);
              assert.ok(boxInside(box, wall), `${key} t=${t}: brackets inside the wall`);
              assert.equal(boxesOverlap(box, res.lampMoved), false, `${key} t=${t}: no lamp overlap`);
            }
            const statKey = `${lampId} ${wallW}x${wallH}`;
            const prev = stats.get(statKey);
            if (!prev || STEP_ORDER[res.resolution] > STEP_ORDER[prev.step]) {
              stats.set(statKey, { step: res.resolution, clear: res.lampClearance, gap: res.gap });
            } else if (STEP_ORDER[res.resolution] === STEP_ORDER[prev.step]) {
              prev.clear = Math.min(prev.clear, res.lampClearance);
              prev.gap = Math.min(prev.gap, res.gap);
            } else {
              prev.clear = Math.min(prev.clear, res.lampClearance);
              prev.gap = Math.min(prev.gap, res.gap);
            }
          }
        }
      }
    }
    for (const [key, s] of [...stats.entries()].sort()) {
      console.log(
        `frame [${key}]: step=${s.step} minClear=${s.clear.toFixed(2)}px minGap=${s.gap.toFixed(2)}px`
      );
    }
  });

  void it('scales the shadow when translation cannot clear', () => {
    // Right-heavy figure poking past the wall: padding is already at minimum,
    // no lamp conflict exists for a downward shift to fix, so scaling wins.
    const wall: Box = { x: 0, y: 0, w: 500, h: 500 };
    const lampBody: Box = { x: 20, y: 20, w: 40, h: 40 };
    const cord: Box = { x: 30, y: 0, w: 4, h: 30 };
    const shadow: Box = { x: 360, y: 190, w: 120, h: 120 };
    const figure: Box = { x: 380, y: 200, w: 110, h: 100 };
    const res = resolveFrame({ wall, lampBody, cord, shadow, figure });
    assert.equal(res.resolution, 'c');
    assert.ok(res.scale >= MIN_SHADOW_SCALE - 1e-9 && res.scale < 1);
    assert.ok(res.gap >= MIN_BRACKET_GAP - 1e-6);
    assert.ok(boxInside(res.frame, wall));
    console.log(`frame [synthetic scale]: step=c scale=${res.scale.toFixed(3)}`);
  });

  void it('moves the lamp when geometry alone cannot clear', () => {
    // Lamp below the figure overlapping it: padding bottoms out, shifting down
    // needs 156px of a 48px budget, scaling cannot move edges far enough.
    const wall: Box = { x: 0, y: 0, w: 400, h: 400 };
    const lampBody: Box = { x: 100, y: 330, w: 80, h: 50 };
    const cord: Box = { x: 135, y: 0, w: 5, h: 335 };
    const shadow: Box = { x: 140, y: 240, w: 100, h: 100 };
    const figure: Box = { x: 150, y: 250, w: 80, h: 80 };
    const res = resolveFrame({ wall, lampBody, cord, shadow, figure });
    assert.equal(res.resolution, 'd');
    assert.equal(res.lampDx, -56);
    assert.ok(res.gap >= MIN_BRACKET_GAP - 1e-6);
    assert.ok(res.lampClearance >= LAMP_FRAME_GAP - 1e-6);
    assert.ok(boxInside(res.frame, wall));
    assert.ok(boxInside(res.lampMoved, wall));
    assert.equal(boxesOverlap(res.frame, res.cordMoved), false);
    console.log(`frame [synthetic lamp move]: step=d lampDx=${res.lampDx}`);
  });

  void it('documents the pale-square mechanism and its fix', () => {
    // Desktop ended, enamel: the old canvas-anchored TL bracket (canvas
    // corner minus 16px) overlaps the bulb disc, painted under the lamp glow
    // (z3 under z4) — the pale square. The resolved frame clears the body.
    const wallW = 430;
    const wallH = 640;
    const fitted = computeShadowBox({ wallW, wallH, mode: 'ended' });
    const lampX = ENDED_LAMP_X_FRAC * wallW;
    const lampW = (fitted.lampH * 60) / 116;
    const oldTL = { x: fitted.box.x - 16, y: fitted.box.y - 16, w: 22, h: 22 };
    const bulbR = (7.5 / 116) * fitted.lampH;
    const closestX = Math.min(Math.max(lampX, oldTL.x), oldTL.x + oldTL.w);
    const closestY = Math.min(Math.max(fitted.bulbY, oldTL.y), oldTL.y + oldTL.h);
    const dist = Math.hypot(lampX - closestX, fitted.bulbY - closestY);
    assert.ok(dist < bulbR, `old TL bracket overlaps the bulb (gap ${dist.toFixed(2)} < r ${bulbR.toFixed(2)})`);
    const sil = SILHOUETTES[0];
    assert.ok(sil);
    const lampLeft = lampX - lampW / 2;
    const res = resolveFrame({
      wall: { x: 0, y: 0, w: wallW, h: wallH },
      lampBody: lampBodyBoxPx(LAMPS.enamel.bodyBox, lampLeft, 0, lampW, fitted.lampH),
      cord: lampCordBoxPx(lampLeft, 0, lampW, fitted.lampH, CORD_FIXTURE_Y.enamel, 0),
      shadow: fitted.box,
      figure: figureBoxPx(sil.grid, fitted.box),
    });
    assert.notEqual(res.resolution, 'failed');
    assert.ok(res.lampClearance >= LAMP_FRAME_GAP - 1e-6);
    console.log(
      `frame [pale square]: old TL overlapped bulb by ${(bulbR - dist).toFixed(2)}px, ` +
        `new clearance ${res.lampClearance.toFixed(2)}px above the glow`
    );
  });

  void it('resolves the reported desktop geometry', () => {
    // Observed snapshot: wall 430x640, lamp box x55-125 y130-290, shadow
    // figure x125-305 y295-480, cord at lamp center from the wall top.
    const wall: Box = { x: 0, y: 0, w: 430, h: 640 };
    const lampBody: Box = { x: 55, y: 130, w: 70, h: 160 };
    const cord: Box = { x: 87.65, y: 0, w: 4.7, h: 150 };
    const shadow: Box = { x: 113, y: 283, w: 205, h: 205 };
    const figure: Box = { x: 125, y: 295, w: 180, h: 185 };
    const res = resolveFrame({ wall, lampBody, cord, shadow, figure });
    assert.notEqual(res.resolution, 'failed');
    assert.ok(res.gap >= MIN_BRACKET_GAP - 1e-6);
    assert.ok(res.lampClearance >= LAMP_FRAME_GAP - 1e-6);
    assert.ok(boxInside(res.frame, wall));
    for (const t of [0, 0.5, 1]) {
      const box = frameBoxAtT(res.frame, res.rest, t);
      assert.ok(boxInside(box, wall));
      assert.equal(boxesOverlap(box, res.lampMoved), false);
    }
    // Padding never exceeds the 28px preferred value on any side.
    assert.ok(res.p.top <= 28 + 1e-9);
    assert.ok(res.p.right <= 28 + 1e-9);
    assert.ok(res.p.bottom <= 28 + 1e-9);
    assert.ok(res.p.left <= 28 + 1e-9);
    console.log(
      `frame [desktop 430x640 observed]: step=${res.resolution} ` +
        `clear=${res.lampClearance.toFixed(2)}px gap=${res.gap.toFixed(2)}px ` +
        `dy=${res.dy.toFixed(1)} scale=${res.scale.toFixed(3)} lampDx=${res.lampDx.toFixed(1)}`
    );
  });
});
