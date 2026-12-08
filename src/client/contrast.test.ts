import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getToneForDayOfWeek, INK } from './theme';

/** Relative luminance of a #rrggbb colour, per WCAG 2. */
function luminance(hex: string): number {
  const linear = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = linear;
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/** WCAG contrast ratio of two #rrggbb colours. */
function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

void describe('slips-more chip contrast', () => {
  void it('paper-hi ink text stays at 4.5:1 for every weekday tone', () => {
    for (let day = 0; day < 7; day += 1) {
      const tone = getToneForDayOfWeek(day);
      const ratio = contrastRatio(tone.paperHi, INK);
      assert.ok(ratio >= 4.5, `${tone.name}: ${ratio.toFixed(2)}:1 below 4.5:1`);
    }
  });
});
