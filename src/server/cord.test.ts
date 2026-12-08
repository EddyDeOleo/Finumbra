import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CORD_ABOVE_UNITS,
  CORD_FIXTURE_Y,
  cordAbovePx,
  LAMP_VIEWBOX_H,
  suspensionCordRect,
} from '../shared/cord';
import { LAMP_IDS } from '../shared/lamps';

const here = dirname(fileURLToPath(import.meta.url));

void describe('suspension cord', () => {
  void it('starts above the viewport and ends exactly at each fixture', () => {
    for (const id of LAMP_IDS) {
      const fixtureY = CORD_FIXTURE_Y[id];
      assert.ok(fixtureY > 40 && fixtureY < 70, `${id} fixture ${fixtureY} inside the lamp body`);
      const rect = suspensionCordRect('braid', fixtureY);
      assert.ok(rect.includes(`y="${-CORD_ABOVE_UNITS}"`), `${id} reaches above the room top`);
      assert.ok(
        rect.includes(`height="${fixtureY + CORD_ABOVE_UNITS}"`),
        `${id} ends at its fixture`
      );
    }
  });

  void it('covers the splash padding and the game border at every lamp height', () => {
    // Lamp height is clamp(60px, 22cqh, 112px): 60px is the shortest cord.
    const minAbove = cordAbovePx(60);
    const maxAbove = cordAbovePx(112);
    assert.ok(
      minAbove >= 10,
      `shortest cord reaches ${minAbove.toFixed(1)}px past the top (needs 8px pad + 2px border)`
    );
    assert.ok(maxAbove <= 40, `longest cord stays modest at ${maxAbove.toFixed(1)}px`);
    assert.equal(LAMP_VIEWBOX_H, 116);
    console.log(`cord min reach past room top: ${minAbove.toFixed(1)}px at 60px lamp height`);
  });

  void it('matches the static first-paint lamp in splash.html', () => {
    const html = readFileSync(join(here, '..', 'client', 'splash.html'), 'utf8');
    const expected = suspensionCordRect('lp-braid', CORD_FIXTURE_Y.enamel);
    assert.ok(html.includes(expected), 'static enamel cord matches shared/cord.ts');
  });
});
