import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CORD_FIXTURE_Y, previewCordTopUnits, previewViewBoxHUnits } from '../shared/cord';
import { LAMP_IDS } from '../shared/lamps';
import { lampMiniSvg, lampSvg } from './lamps';

void describe('lamp render modes', () => {
  void it('room art keeps the long cord and the bead eyelet', () => {
    for (const id of LAMP_IDS) {
      const art = lampSvg(id);
      assert.ok(art.includes('viewBox="0 0 60 116"'), `${id}: room keeps the full viewBox`);
      assert.ok(art.includes('y="-30"'), `${id}: room keeps the ceiling cord`);
      assert.ok(art.includes('r="2.8"'), `${id}: room keeps the bead eyelet`);
    }
  });

  void it('minis crop to a stub and draw no bead', () => {
    for (const id of LAMP_IDS) {
      const fixtureY = CORD_FIXTURE_Y[id];
      const top = previewCordTopUnits(fixtureY);
      const h = previewViewBoxHUnits(fixtureY);
      const mini = lampMiniSvg(id);
      assert.ok(mini.includes(`viewBox="0 ${top} 60 ${h}"`), `${id}: mini crops to the stub`);
      assert.ok(
        mini.includes(`y="${top}" width="4" height="16"`),
        `${id}: mini draws the stub from the box top`
      );
      assert.ok(!mini.includes('y="-30"'), `${id}: mini draws no room cord`);
      assert.ok(!mini.includes('r="2.8"'), `${id}: mini draws no bead`);
    }
  });
});
