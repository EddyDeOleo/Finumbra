import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeShadowBox,
  ENDED_LAMP_X_FRAC,
  figureBoxPx,
  lampBodyBoxPx,
  lampCordBoxPx,
  resolveFrame,
} from '../shared/brackets';
import { CORD_FIXTURE_Y } from '../shared/cord';
import { getDifficultyForDayOfWeek } from '../shared/difficulty';
import { LAMPS } from '../shared/lamps';
import { SILHOUETTES } from '../shared/silhouette';
import {
  checkSlipPlacement,
  estimateSlipWidth,
  fallbackMode,
  intersectionArea,
  planSlipLayout,
  rectGap,
  SLIP_MIN_GAP,
  slipWidthCap,
  type Rect,
} from '../shared/slips';

const CASES: ReadonlyArray<{ name: string; w: number; h: number }> = [
  { name: 'desktop', w: 430, h: 640 },
  { name: 'tall phone', w: 330, h: 330 },
  { name: 'short phone', w: 330, h: 150 },
  { name: 'landscape', w: 640, h: 300 },
];

/** Sample community answers; the last name is over-long to stress the cap. */
const NAMES: ReadonlyArray<readonly [string, number]> = [
  ['boat', 3],
  ['ship', 2],
  ['rock', 2],
  ['tree', 1],
  ['fish', 1],
  ['bird', 1],
  ['antidisestablishmentarianism', 1],
];

/** Ended-state lamp box: shade width, bulb bottom (bulbs share one height). */
function lampBox(wallW: number, wallH: number): Rect {
  const fitted = computeShadowBox({ wallW, wallH, mode: 'ended' });
  const lampW = (fitted.lampH * 60) / 116;
  const bulbR = (fitted.lampH * 7.5) / 116;
  const lampX = ENDED_LAMP_X_FRAC * wallW;
  return { x: lampX - lampW / 2, y: 0, w: lampW, h: fitted.bulbY + bulbR };
}

/** Resolved bracket frame for an enamel lamp, mirroring the game renderer. */
function testFrame(
  wallW: number,
  wallH: number,
  grid: readonly string[]
): { frame: Rect; figure: Rect; shadow: Rect } {
  const wall = { x: 0, y: 0, w: wallW, h: wallH };
  const fitted = computeShadowBox({ wallW, wallH, mode: 'ended' });
  const lampX = ENDED_LAMP_X_FRAC * wallW;
  const lampW = (fitted.lampH * 60) / 116;
  const lampLeft = lampX - lampW / 2;
  const lampBody = lampBodyBoxPx(LAMPS.enamel.bodyBox, lampLeft, 0, lampW, fitted.lampH);
  const cord = lampCordBoxPx(lampLeft, 0, lampW, fitted.lampH, CORD_FIXTURE_Y.enamel, 0);
  const figure = figureBoxPx(grid, fitted.box);
  const res = resolveFrame({ wall, lampBody, cord, shadow: fitted.box, figure });
  assert.notEqual(res.resolution, 'failed');
  return { frame: res.frame, figure: res.figureMoved, shadow: res.shadowMoved };
}

void describe('slip layout', () => {
  void it('caps widths at 140px or 40% of the visible wall', () => {
    assert.equal(slipWidthCap(430), 140);
    assert.equal(slipWidthCap(330), 132);
    assert.equal(slipWidthCap(200), 80);
    const cap = slipWidthCap(430);
    assert.ok(estimateSlipWidth('boat', 3, cap) <= cap);
    assert.equal(estimateSlipWidth('antidisestablishmentarianism', 1, cap), cap);
  });

  void it('places slips inside the visible rect with zero intersections', () => {
    assert.equal(SILHOUETTES.length, 14);
    let minGap = Number.POSITIVE_INFINITY;
    let minKey = '';
    for (const c of CASES) {
      const visible: Rect = { x: 0, y: 0, w: c.w, h: c.h };
      const lamp = lampBox(c.w, c.h);
      const cap = slipWidthCap(c.w);
      const widths = NAMES.map(([name, count]) => estimateSlipWidth(name, count, cap));
      let placed = 0;
      for (const sil of SILHOUETTES) {
        const layout = testFrame(c.w, c.h, sil.grid);
        const frame = layout.frame;
        for (let dow = 1; dow <= 5; dow += 1) {
          const diff = getDifficultyForDayOfWeek(dow);
          assert.ok(diff.label.length > 0);
          const plan = planSlipLayout({ visible, lamp, frame, shadow: layout.shadow, widths });
          const key = `${sil.id} dow${dow} ${c.w}x${c.h}`;
          assert.equal(plan.slots.length + plan.more, NAMES.length, `${key}: shown plus +N more`);
          for (const slot of plan.slots) {
            assert.ok(slot.rect.w <= cap + 1e-9, `${key}: slip within the width cap`);
            const r = slot.rect;
            assert.ok(
              r.x >= visible.x &&
                r.y >= visible.y &&
                r.x + r.w <= visible.x + visible.w &&
                r.y + r.h <= visible.y + visible.h,
              `${key}: slip inside the visible rect`
            );
            const zones = [
              { name: 'frame', zone: frame, min: SLIP_MIN_GAP },
              { name: 'lamp', zone: lamp, min: SLIP_MIN_GAP },
              { name: 'shadow', zone: layout.shadow, min: SLIP_MIN_GAP },
              { name: 'figure', zone: layout.figure, min: 16 },
            ] as const;
            for (const { name, zone, min } of zones) {
              assert.equal(intersectionArea(r, zone), 0, `${key}: slip clears the ${name}`);
              const gap = rectGap(r, zone);
              assert.ok(gap >= min - 1e-6, `${key}: slip ${gap.toFixed(2)}px from the ${name}`);
              if (gap < minGap) {
                minGap = gap;
                minKey = `${key} to ${name}`;
              }
            }
          }
          placed = Math.max(placed, plan.slots.length);
        }
      }
      console.log(`slips placed (${c.name} ${c.w}x${c.h}): ${placed} of ${NAMES.length}`);
      if (c.name === 'short phone') {
        assert.equal(placed, 0, 'walls under 280x200 show no slips');
      }
      if (c.name === 'desktop' || c.name === 'landscape') {
        assert.ok(placed > 0, `${c.name}: room for slips`);
      }
    }
    console.log(`slips min gap: ${minGap.toFixed(2)}px (${minKey})`);
  });

  void it('alternates sides and counts the rest as +N more', () => {
    const sil = SILHOUETTES[0];
    assert.ok(sil);
    const visible: Rect = { x: 0, y: 0, w: 430, h: 640 };
    const layout = testFrame(430, 640, sil.grid);
    const frame = layout.frame;
    const cap = slipWidthCap(visible.w);
    const widths = NAMES.slice(0, 6).map(([name, count]) => estimateSlipWidth(name, count, cap));
    const plan = planSlipLayout({ visible, lamp: lampBox(430, 640), frame, shadow: layout.shadow, widths });
    assert.deepEqual(
      plan.slots.map((slot) => slot.zone),
      ['left', 'right', 'left']
    );
    assert.equal(plan.more, 3);
    const tight = planSlipLayout({
      visible: { x: 0, y: 0, w: 330, h: 150 },
      lamp: lampBox(330, 150),
      frame,
      shadow: layout.shadow,
      widths,
    });
    assert.equal(tight.slots.length, 0);
    assert.equal(tight.more, widths.length);
  });

  void it('places slips in the reported desktop geometry', () => {
    // Observed snapshot: visible 430x640, lamp box x55-125 y130-290, shadow
    // canvas x113-318 y283-488, figure x125-305 y295-480. The old side-only
    // planner fit nothing here; the resolved frame plus bands must place 2+.
    const visible: Rect = { x: 0, y: 0, w: 430, h: 640 };
    const lamp: Rect = { x: 55, y: 130, w: 70, h: 160 };
    const cord: Rect = { x: 87.65, y: 0, w: 4.7, h: 150 };
    const shadow: Rect = { x: 113, y: 283, w: 205, h: 205 };
    const figure: Rect = { x: 125, y: 295, w: 180, h: 185 };
    const res = resolveFrame({ wall: visible, lampBody: lamp, cord, shadow, figure });
    assert.notEqual(res.resolution, 'failed');
    const cap = slipWidthCap(visible.w);
    const widths = NAMES.map(([name, count]) => estimateSlipWidth(name, count, cap));
    const plan = planSlipLayout({ visible, lamp, frame: res.frame, shadow: res.shadowMoved, widths });
    assert.ok(plan.slots.length >= 2, `places 2+ slips, got ${plan.slots.length}`);
    assert.equal(plan.slots.length + plan.more, NAMES.length);
    for (const slot of plan.slots) {
      const r = slot.rect;
      assert.ok(
        r.x >= visible.x &&
          r.y >= visible.y &&
          r.x + r.w <= visible.x + visible.w &&
          r.y + r.h <= visible.y + visible.h,
        'slip inside the visible rect'
      );
      assert.equal(intersectionArea(r, res.frame), 0);
      assert.equal(intersectionArea(r, lamp), 0);
      assert.equal(intersectionArea(r, res.shadowMoved), 0);
      assert.ok(rectGap(r, res.frame) >= SLIP_MIN_GAP - 1e-6);
      assert.ok(rectGap(r, lamp) >= SLIP_MIN_GAP - 1e-6);
      assert.ok(rectGap(r, res.shadowMoved) >= SLIP_MIN_GAP - 1e-6);
    }
    console.log(
      `slips placed (desktop observed): ${plan.slots.length} of ${NAMES.length} ` +
        `in ${plan.slots.map((s) => s.zone).join(',')}`
    );
  });

  void it('honors an offset visible rect inside a bigger room', () => {
    const sil = SILHOUETTES[4];
    assert.ok(sil);
    // Room 430x640, but only the middle band is visible (card/content overlap).
    const visible: Rect = { x: 10, y: 30, w: 410, h: 580 };
    const layout = testFrame(430, 640, sil.grid);
    const frame = layout.frame;
    const lamp = lampBox(430, 640);
    const cap = slipWidthCap(visible.w);
    const widths = [
      estimateSlipWidth('ox', 9, cap),
      estimateSlipWidth('ax', 1, cap),
    ];
    const plan = planSlipLayout({ visible, lamp, frame, shadow: layout.shadow, widths });
    assert.equal(plan.slots.length, 2, 'short names fit the offset margins');
    for (const slot of plan.slots) {
      const r = slot.rect;
      assert.ok(
        r.x >= visible.x &&
          r.y >= visible.y &&
          r.x + r.w <= visible.x + visible.w &&
          r.y + r.h <= visible.y + visible.h,
        'slip inside the offset visible rect'
      );
      assert.equal(intersectionArea(r, frame), 0);
      assert.equal(intersectionArea(r, lamp), 0);
      assert.equal(intersectionArea(r, layout.shadow), 0);
    }
    console.log(`slips placed (offset 410x580): ${plan.slots.length} of ${widths.length}`);
  });

  void it('drops slips that would cover the +N more corner', () => {
    // Right column has one row reaching into the mark corner; with names left
    // over the mark shows, so that slot yields and folds into the +N count.
    const visible: Rect = { x: 0, y: 0, w: 300, h: 300 };
    const lamp: Rect = { x: 60, y: 0, w: 40, h: 230 };
    const frame: Rect = { x: 10, y: 200, w: 200, h: 60 };
    const shadow: Rect = { x: 20, y: 210, w: 180, h: 40 };
    const cap = slipWidthCap(visible.w);
    const one = estimateSlipWidth('boat', 3, cap);
    const widths = [one, one, one, one, one];
    const plan = planSlipLayout({ visible, lamp, frame, shadow, widths });
    assert.ok(plan.rightCol !== null, 'right column has capacity');
    assert.deepEqual(
      plan.slots.map((slot) => slot.zone),
      ['top', 'top'],
      'right-corner slot is dropped, top band keeps two'
    );
    assert.equal(plan.more, 3);
  });

  void it('decides the end-card fallback without duplicating answers', () => {
    assert.equal(fallbackMode(0, 0, false, false), 'hidden');
    assert.equal(fallbackMode(5, 0, false, false), 'row');
    assert.equal(fallbackMode(5, 0, false, true), 'plainFull');
    assert.equal(fallbackMode(5, 2, true, false), 'hidden');
    assert.equal(fallbackMode(5, 2, false, false), 'plainBare');
    assert.equal(fallbackMode(2, 2, false, false), 'hidden');
  });

  void it('checks measured rects fail-closed', () => {
    const visible: Rect = { x: 0, y: 0, w: 400, h: 400 };
    const lamp: Rect = { x: 60, y: 0, w: 40, h: 110 };
    assert.equal(
      checkSlipPlacement({ x: 8, y: 140, w: 100, h: 42 }, visible, [lamp]),
      'ok'
    );
    assert.equal(
      checkSlipPlacement({ x: -4, y: 140, w: 100, h: 42 }, visible, [lamp]),
      'hide-outside'
    );
    assert.equal(
      checkSlipPlacement({ x: 350, y: 140, w: 100, h: 42 }, visible, [lamp]),
      'hide-outside'
    );
    assert.equal(
      checkSlipPlacement({ x: 8, y: 80, w: 100, h: 42 }, visible, [lamp]),
      'hide-overlap'
    );
  });
});
