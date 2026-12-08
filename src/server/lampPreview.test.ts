import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CORD_ABOVE_UNITS,
  CORD_FIXTURE_Y,
  cordAbovePx,
  LAMP_VIEWBOX_H,
  PREVIEW_STUB_UNITS,
  previewCordRect,
  previewCordTopUnits,
  previewStubPx,
  previewViewBoxHUnits,
  suspensionCordRect,
} from '../shared/cord';
import { LAMP_IDS } from '../shared/lamps';

void describe('lamp preview cord', () => {
  void it('room mode reaches past the top of the room', () => {
    for (const id of LAMP_IDS) {
      const rect = suspensionCordRect('braid', CORD_FIXTURE_Y[id]);
      assert.ok(
        rect.includes(`y="${-CORD_ABOVE_UNITS}"`),
        `${id}: cord starts above the viewport`
      );
      for (const lampH of [60, 76, 112]) {
        assert.ok(cordAbovePx(lampH) > 0, `${id}: cord clears the room top at lampH ${lampH}`);
      }
    }
  });

  void it('preview mode fits a short stub inside every preview box', () => {
    for (const id of LAMP_IDS) {
      const fixtureY = CORD_FIXTURE_Y[id];
      const top = previewCordTopUnits(fixtureY);
      const h = previewViewBoxHUnits(fixtureY);
      assert.ok(top >= 0, `${id}: stub starts inside the viewBox`);
      assert.ok(top + PREVIEW_STUB_UNITS <= LAMP_VIEWBOX_H, `${id}: stub ends inside the art`);
      // The boxes that render a mini: the 56px box, the picker card, the
      // unlock row (height 34, width from the cropped aspect).
      const boxes: Array<[string, number, number]> = [
        ['56px', 56, 56],
        ['picker', 40, 77],
        ['unlock', (34 * 60) / h, 34],
      ];
      for (const [name, w, boxH] of boxes) {
        const px = previewStubPx(w, boxH, fixtureY);
        assert.ok(px <= 14, `${id} ${name}: stub ${px.toFixed(2)}px is at most 14px`);
      }
      const stub = previewCordRect('braid', fixtureY);
      assert.ok(
        stub.includes(`y="${top}" width="4" height="${PREVIEW_STUB_UNITS}"`),
        `${id}: stub runs from the box top to the knot`
      );
      console.log(
        `lamp [${id}]: stub=${previewStubPx(56, 56, fixtureY).toFixed(2)}px in 56px box, ` +
          `${previewStubPx(40, 77, fixtureY).toFixed(2)}px picker, ` +
          `${previewStubPx((34 * 60) / h, 34, fixtureY).toFixed(2)}px unlock`
      );
    }
  });
});
