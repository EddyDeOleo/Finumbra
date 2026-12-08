/**
 * Suspension cord geometry, shared by all five lamps on the splash and game screens.
 *
 * The braid rect in each lamp SVG starts above the viewport (negative y) so the
 * cord always reaches past the top edge of the room and is clipped by the room
 * container. Lengths are in SVG units (viewBox 0 0 60 116) and scale with the
 * lamp height, which itself derives from the room height
 * (clamp(60px, 22cqh, 112px)), never fixed px.
 */
import type { LampId } from './lamps';

/** Cord extension above the SVG viewport top, in SVG units. */
export const CORD_ABOVE_UNITS = 30;

/** SVG viewBox height every lamp drawing shares. */
export const LAMP_VIEWBOX_H = 116;

/**
 * Fixture Y per lamp: where its braid meets the shade, socket or cap, in SVG
 * units. These are the historical cord ends; only the top was extended.
 */
export const CORD_FIXTURE_Y: Record<LampId, number> = {
  enamel: 50,
  opal: 62,
  verdigris: 48,
  lantern: 52,
  filament: 58,
};

/** Braid rect reaching from above the viewport down to the fixture. */
export function suspensionCordRect(braidId: string, fixtureY: number): string {
  return `<rect x="28" y="${-CORD_ABOVE_UNITS}" width="4" height="${fixtureY + CORD_ABOVE_UNITS}" fill="url(#${braidId})" stroke="#1c1a17" stroke-width="1"/>`;
}

/**
 * Preview stub length in SVG units. At every preview scale in the app (picker
 * 40x77, unlock row height 34, 56px box) this renders at most 14px.
 */
export const PREVIEW_STUB_UNITS = 16;

/** Preview viewBox top: the stub starts exactly at the box's top edge. */
export function previewCordTopUnits(fixtureY: number): number {
  return fixtureY - PREVIEW_STUB_UNITS;
}

/** Preview viewBox height: from the stub top down to the art bottom. */
export function previewViewBoxHUnits(fixtureY: number): number {
  return LAMP_VIEWBOX_H - previewCordTopUnits(fixtureY);
}

/** Braid stub from the preview box's top edge down to the fixture knot. */
export function previewCordRect(braidId: string, fixtureY: number): string {
  return `<rect x="28" y="${previewCordTopUnits(fixtureY)}" width="4" height="${PREVIEW_STUB_UNITS}" fill="url(#${braidId})" stroke="#1c1a17" stroke-width="1"/>`;
}

/** Rendered stub length in px for a meet-fit preview box of boxW by boxH. */
export function previewStubPx(boxW: number, boxH: number, fixtureY: number): number {
  const scale = Math.min(boxW / 60, boxH / previewViewBoxHUnits(fixtureY));
  return PREVIEW_STUB_UNITS * scale;
}

/** How far above the room top the cord reaches when the lamp renders at lampHPx. */
export function cordAbovePx(lampHPx: number): number {
  return (CORD_ABOVE_UNITS / LAMP_VIEWBOX_H) * lampHPx;
}
