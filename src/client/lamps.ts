/**
 * Five lamp SVG definitions. Each has a meaningfully different silhouette.
 * Palette family: ink outlines, 2 px strokes, vermilion accent, paper and amber fills.
 */

import {
  CORD_FIXTURE_Y,
  previewCordRect,
  previewCordTopUnits,
  previewViewBoxHUnits,
  suspensionCordRect,
} from '../shared/cord';
import { LAMPS, type LampId } from '../shared/lamps';

/** Room lamps hang from the ceiling; previews show a clipped stub instead. */
export type LampRenderMode = 'room' | 'preview';

function open(): string {
  return '<svg viewBox="0 0 60 116" aria-hidden="true" focusable="false" overflow="visible">';
}

/** Cropped to the fixture knot plus the stub: the cord never leaves the box. */
function openPreview(fixtureY: number): string {
  const top = previewCordTopUnits(fixtureY);
  return `<svg viewBox="0 ${top} 60 ${previewViewBoxHUnits(fixtureY)}" aria-hidden="true" focusable="false" overflow="visible">`;
}

function openFor(mode: LampRenderMode, fixtureY: number): string {
  return mode === 'preview' ? openPreview(fixtureY) : open();
}

function cordRectFor(mode: LampRenderMode, braidId: string, fixtureY: number): string {
  return mode === 'preview'
    ? previewCordRect(braidId, fixtureY)
    : suspensionCordRect(braidId, fixtureY);
}

/** Brass eyelet over the pull-cord anchor: the knot the cord hangs from. */
function cordEyelet(anchor: { x: number; y: number }): string {
  return `<circle cx="${anchor.x}" cy="${anchor.y}" r="2.8" fill="#f2b441" stroke="#1c1a17" stroke-width="1.6"/><circle cx="${anchor.x}" cy="${anchor.y}" r="1" fill="#1c1a17"/>`;
}

/** No bead in previews: the eyelet belongs to the room's pull cord. */
function eyeletFor(mode: LampRenderMode, anchor: { x: number; y: number }): string {
  return mode === 'preview' ? '' : cordEyelet(anchor);
}

/** Enamel: the original red dome (kept identical). */
function svgEnamel(mode: LampRenderMode): string {
  return `${openFor(mode, CORD_FIXTURE_Y.enamel)}
  <defs>
    <radialGradient id="lp-bloom-enamel" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#fff4d6" stop-opacity="0.95"/>
      <stop offset="0.22" stop-color="#f6c765" stop-opacity="0.6"/>
      <stop offset="1" stop-color="#f2b441" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="lp-bulb" cx="50%" cy="38%" r="62%">
      <stop offset="0" stop-color="#fffbea"/>
      <stop offset="0.55" stop-color="#ffe28f"/>
      <stop offset="1" stop-color="#f2b441"/>
    </radialGradient>
    <linearGradient id="lp-shade-enamel" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ee7458"/>
      <stop offset="0.42" stop-color="#d8472a"/>
      <stop offset="1" stop-color="#8f2a17"/>
    </linearGradient>
    <linearGradient id="lp-rim-enamel" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#b9371e"/>
      <stop offset="0.5" stop-color="#8f2a17"/>
      <stop offset="1" stop-color="#5d1b0f"/>
    </linearGradient>
    <pattern id="lp-braid" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="4" fill="#3a3027"/>
      <path d="M-1 3 L3 -1 M1 5 L5 1" stroke="#cdb88e" stroke-width="1.5"/>
      <path d="M-1 1 L1 -1 M3 5 L5 3" stroke="#7d6a4a" stroke-width="1"/>
    </pattern>
  </defs>
  <circle cx="30" cy="106" r="48" fill="url(#lp-bloom-enamel)"/>
  ${cordRectFor(mode, 'lp-braid', CORD_FIXTURE_Y.enamel)}
  <g class="lamp-body">
  <rect x="24.5" y="44" width="11" height="11" rx="1.5" fill="#2a2420" stroke="#1c1a17" stroke-width="1.6"/>
  <path d="M25 47.5h10M25 50.5h10" stroke="#5a4b3a" stroke-width="1"/>
  <path d="M3 94 C3 68 15 54 30 54 C45 54 57 68 57 94 Z" fill="url(#lp-shade-enamel)" stroke="#1c1a17" stroke-width="2" stroke-linejoin="round"/>
  <path d="M10 87 C10 72 17 62 27 58.5" fill="none" stroke="#ffe9d6" stroke-opacity="0.5" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M14.5 85 C14.5 77 17 70 21 66" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.2" stroke-linecap="round"/>
  <path d="M4.4 82 C20 86.5 40 86.5 55.6 82" fill="none" stroke="#f1e7d3" stroke-width="2.2"/>
  <path d="M4.4 82 C20 86.5 40 86.5 55.6 82" fill="none" stroke="#1c1a17" stroke-opacity="0.35" stroke-width="0.6" transform="translate(0 1.6)"/>
  <path d="M6 99 Q30 108 54 99 Q30 113 6 99 Z" fill="#ffe08a" fill-opacity="0.9"/>
  <circle cx="30" cy="106" r="7.5" fill="url(#lp-bulb)" stroke="#1c1a17" stroke-opacity="0.5" stroke-width="1"/>
  <path d="M26.2 105 l1.6 3.2 l2.2 -3.2 l2.2 3.2 l1.6 -3.2" fill="none" stroke="#b86a14" stroke-width="0.9" stroke-linejoin="round"/>
  <path d="M26 102.5 q1.6 -2 4 -2.2" fill="none" stroke="#ffffff" stroke-opacity="0.8" stroke-width="1" stroke-linecap="round"/>
  <path d="M1.5 94 H58.5 V98.4 Q30 105.5 1.5 98.4 Z" fill="url(#lp-rim-enamel)" stroke="#1c1a17" stroke-width="2" stroke-linejoin="round"/>
  <path d="M4 95.6 H56" stroke="#ffd2bd" stroke-opacity="0.55" stroke-width="1"/>
  ${eyeletFor(mode, LAMPS.enamel.cordAnchor)}
  </g>
</svg>`;
}

/** Opal: milky glass globe. Distinctly round, no shade flare. */
function svgOpal(mode: LampRenderMode): string {
  return `${openFor(mode, CORD_FIXTURE_Y.opal)}
  <defs>
    <radialGradient id="opal-globe" cx="38%" cy="30%" r="68%">
      <stop offset="0" stop-color="#f7f4ff"/>
      <stop offset="0.45" stop-color="#c8d8f0"/>
      <stop offset="1" stop-color="#7ba4c8"/>
    </radialGradient>
    <radialGradient id="opal-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#d6ebff" stop-opacity="0.9"/>
      <stop offset="0.3" stop-color="#a9c8e8" stop-opacity="0.5"/>
      <stop offset="1" stop-color="#a9c8e8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="opal-bulb" cx="50%" cy="42%" r="60%">
      <stop offset="0" stop-color="#fafcff"/>
      <stop offset="0.6" stop-color="#c8ddf5"/>
      <stop offset="1" stop-color="#8ab2d8"/>
    </radialGradient>
    <pattern id="opal-braid" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="4" fill="#3a3c47"/>
      <path d="M-1 3 L3 -1 M1 5 L5 1" stroke="#8898b8" stroke-width="1.5"/>
      <path d="M-1 1 L1 -1 M3 5 L5 3" stroke="#5b6a8a" stroke-width="1"/>
    </pattern>
  </defs>
  <circle cx="30" cy="106" r="52" fill="url(#opal-glow)"/>
  ${cordRectFor(mode, 'opal-braid', CORD_FIXTURE_Y.opal)}
  <g class="lamp-body">
  <rect x="24" y="56" width="12" height="8" rx="2" fill="#2a2c38" stroke="#1c1a17" stroke-width="1.6"/>
  <circle cx="30" cy="88" r="21" fill="url(#opal-globe)" stroke="#1c1a17" stroke-width="2.2"/>
  <ellipse cx="22" cy="76" rx="5" ry="8" fill="#ffffff" fill-opacity="0.38" transform="rotate(-22 22 76)"/>
  <circle cx="30" cy="88" r="21" fill="none" stroke="#1c1a17" stroke-width="2"/>
  <circle cx="30" cy="106" r="6.5" fill="url(#opal-bulb)" stroke="#1c1a17" stroke-opacity="0.5" stroke-width="1"/>
  <path d="M10 68 Q14 64 30 64 Q46 64 50 68" fill="none" stroke="#1c1a17" stroke-width="2"/>
  <path d="M9 108 Q30 116 51 108" fill="none" stroke="#1c1a17" stroke-width="2"/>
  <path d="M9 108 Q30 103 51 108" fill="#b8cceb" stroke="#1c1a17" stroke-width="1.6"/>
  ${eyeletFor(mode, LAMPS.opal.cordAnchor)}
  </g>
</svg>`;
}

/** Verdigris: conical metal shade, square profile, no curves. */
function svgVerdigris(mode: LampRenderMode): string {
  return `${openFor(mode, CORD_FIXTURE_Y.verdigris)}
  <defs>
    <linearGradient id="vg-shade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#6aad8c"/>
      <stop offset="0.44" stop-color="#4a8e70"/>
      <stop offset="1" stop-color="#2d5e48"/>
    </linearGradient>
    <linearGradient id="vg-band" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#8dc4a8"/>
      <stop offset="0.5" stop-color="#5a9e7c"/>
      <stop offset="1" stop-color="#2d5e48"/>
    </linearGradient>
    <radialGradient id="vg-bulb" cx="50%" cy="38%" r="62%">
      <stop offset="0" stop-color="#fffbea"/>
      <stop offset="0.5" stop-color="#c8f0d8"/>
      <stop offset="1" stop-color="#7bbfa0"/>
    </radialGradient>
    <radialGradient id="vg-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#b8eed8" stop-opacity="0.85"/>
      <stop offset="1" stop-color="#7bbfa0" stop-opacity="0"/>
    </radialGradient>
    <pattern id="vg-braid" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="4" fill="#2a3028"/>
      <path d="M-1 3 L3 -1 M1 5 L5 1" stroke="#8ab8a0" stroke-width="1.5"/>
      <path d="M-1 1 L1 -1 M3 5 L5 3" stroke="#4a7858" stroke-width="1"/>
    </pattern>
  </defs>
  <circle cx="30" cy="106" r="46" fill="url(#vg-glow)"/>
  ${cordRectFor(mode, 'vg-braid', CORD_FIXTURE_Y.verdigris)}
  <g class="lamp-body">
  <rect x="24" y="42" width="12" height="10" rx="0" fill="#2a3028" stroke="#1c1a17" stroke-width="1.6"/>
  <path d="M6 98 L18 52 H42 L54 98 Z" fill="url(#vg-shade)" stroke="#1c1a17" stroke-width="2" stroke-linejoin="miter"/>
  <path d="M6 98 H54" stroke="#1c1a17" stroke-width="2"/>
  <rect x="4" y="94" width="52" height="8" fill="url(#vg-band)" stroke="#1c1a17" stroke-width="2"/>
  <path d="M18 52 H42" stroke="#1c1a17" stroke-width="1.6"/>
  <path d="M9.5 73 L17 54" stroke="#aadac0" stroke-opacity="0.5" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M6 99 Q30 108 54 99 Q30 113 6 99 Z" fill="#c8f0d8" fill-opacity="0.75"/>
  <circle cx="30" cy="106" r="7" fill="url(#vg-bulb)" stroke="#1c1a17" stroke-opacity="0.5" stroke-width="1"/>
  <path d="M26.5 105 l1.5 3 l2 -3 l2 3 l1.5 -3" fill="none" stroke="#3a7a58" stroke-width="0.9" stroke-linejoin="round"/>
  ${eyeletFor(mode, LAMPS.verdigris.cordAnchor)}
  </g>
</svg>`;
}

/** Lantern: ribbed paper sphere, clearly wider, rounder and taller than the globe. */
function svgLantern(mode: LampRenderMode): string {
  return `${openFor(mode, CORD_FIXTURE_Y.lantern)}
  <defs>
    <radialGradient id="ln-body" cx="38%" cy="32%" r="72%">
      <stop offset="0" stop-color="#fce8c8"/>
      <stop offset="0.5" stop-color="#f0bb7a"/>
      <stop offset="1" stop-color="#c07840"/>
    </radialGradient>
    <radialGradient id="ln-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#ffe5b8" stop-opacity="1"/>
      <stop offset="0.28" stop-color="#f0bb7a" stop-opacity="0.65"/>
      <stop offset="1" stop-color="#e8936a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="ln-bulb" cx="50%" cy="40%" r="60%">
      <stop offset="0" stop-color="#fff8ea"/>
      <stop offset="0.55" stop-color="#f8d898"/>
      <stop offset="1" stop-color="#e8936a"/>
    </radialGradient>
    <pattern id="ln-braid" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="4" fill="#3a2a1a"/>
      <path d="M-1 3 L3 -1 M1 5 L5 1" stroke="#c89858" stroke-width="1.5"/>
      <path d="M-1 1 L1 -1 M3 5 L5 3" stroke="#8a6030" stroke-width="1"/>
    </pattern>
  </defs>
  <circle cx="30" cy="98" r="58" fill="url(#ln-glow)"/>
  ${cordRectFor(mode, 'ln-braid', CORD_FIXTURE_Y.lantern)}
  <g class="lamp-body">
  <!-- top cap -->
  <ellipse cx="30" cy="52" rx="10" ry="4" fill="#c07840" stroke="#1c1a17" stroke-width="2"/>
  <!-- lantern body — wider ellipse (rx26) -->
  <ellipse cx="30" cy="82" rx="26" ry="30" fill="url(#ln-body)" stroke="#1c1a17" stroke-width="2"/>
  <!-- ribs -->
  <ellipse cx="30" cy="82" rx="26" ry="30" fill="none" stroke="#1c1a17" stroke-opacity="0.18" stroke-width="1"/>
  <path d="M4 82 Q6 56 30 54 Q54 56 56 82" fill="none" stroke="#1c1a17" stroke-opacity="0.14" stroke-width="1.2"/>
  <path d="M4 82 Q6 108 30 110 Q54 108 56 82" fill="none" stroke="#1c1a17" stroke-opacity="0.14" stroke-width="1.2"/>
  <!-- vertical wire ribs -->
  <path d="M14 55 Q6 68 6 82 Q6 97 16 108" fill="none" stroke="#1c1a17" stroke-opacity="0.22" stroke-width="1"/>
  <path d="M46 55 Q54 68 54 82 Q54 97 44 108" fill="none" stroke="#1c1a17" stroke-opacity="0.22" stroke-width="1"/>
  <path d="M30 52 V54" stroke="#1c1a17" stroke-width="1.5"/>
  <!-- highlight -->
  <ellipse cx="21" cy="68" rx="5" ry="10" fill="#ffffff" fill-opacity="0.3" transform="rotate(-18 21 68)"/>
  <!-- bottom cap and bulb -->
  <ellipse cx="30" cy="112" rx="10" ry="4" fill="#c07840" stroke="#1c1a17" stroke-width="2"/>
  <circle cx="30" cy="106" r="6" fill="url(#ln-bulb)" stroke="#1c1a17" stroke-opacity="0.5" stroke-width="1"/>
  <path d="M26.5 105 l1.5 3 l2 -3 l2 3 l1.5 -3" fill="none" stroke="#b86a14" stroke-width="0.9" stroke-linejoin="round"/>
  ${eyeletFor(mode, LAMPS.lantern.cordAnchor)}
  </g>
</svg>`;
}

/** Filament: bare bulb on a brass socket. No shade at all — the socket is the main shape. */
function svgFilament(mode: LampRenderMode): string {
  return `${openFor(mode, CORD_FIXTURE_Y.filament)}
  <defs>
    <radialGradient id="fi-bulb" cx="40%" cy="30%" r="72%">
      <stop offset="0" stop-color="#fffef0"/>
      <stop offset="0.4" stop-color="#fff8b8"/>
      <stop offset="0.75" stop-color="#ffe468"/>
      <stop offset="1" stop-color="#c8a020"/>
    </radialGradient>
    <radialGradient id="fi-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#fff9d0" stop-opacity="1"/>
      <stop offset="0.2" stop-color="#f9e08a" stop-opacity="0.75"/>
      <stop offset="1" stop-color="#f9e08a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="fi-socket" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#d4a84a"/>
      <stop offset="0.4" stop-color="#b88828"/>
      <stop offset="1" stop-color="#7a5c10"/>
    </linearGradient>
    <pattern id="fi-braid" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="4" fill="#2a2010"/>
      <path d="M-1 3 L3 -1 M1 5 L5 1" stroke="#c8a048" stroke-width="1.5"/>
      <path d="M-1 1 L1 -1 M3 5 L5 3" stroke="#8a6820" stroke-width="1"/>
    </pattern>
  </defs>
  <circle cx="30" cy="90" r="44" fill="url(#fi-glow)"/>
  ${cordRectFor(mode, 'fi-braid', CORD_FIXTURE_Y.filament)}
  <g class="lamp-body">
  <!-- socket: a simple cylinder -->
  <rect x="22" y="58" width="16" height="18" rx="1" fill="url(#fi-socket)" stroke="#1c1a17" stroke-width="2"/>
  <path d="M22 62 H38 M22 70 H38" stroke="#1c1a17" stroke-opacity="0.3" stroke-width="1"/>
  <path d="M23 59 V74" stroke="#d4a84a" stroke-opacity="0.55" stroke-width="1"/>
  <!-- thread lines (like a real socket) -->
  <path d="M22 73 Q30 76 38 73 Q30 79 22 73 Z" fill="#1c1a17" fill-opacity="0.18"/>
  <!-- bare bulb — large, clearly rounded -->
  <ellipse cx="30" cy="92" rx="14" ry="16" fill="url(#fi-bulb)" stroke="#1c1a17" stroke-width="2"/>
  <!-- filament spiral inside -->
  <path d="M24 93 Q26 86 30 85 Q34 86 36 93" fill="none" stroke="#b86a14" stroke-width="1.2" stroke-linecap="round"/>
  <path d="M24 93 Q26 100 30 101 Q34 100 36 93" fill="none" stroke="#b86a14" stroke-width="1" stroke-linecap="round" stroke-opacity="0.6"/>
  <!-- highlight -->
  <ellipse cx="22" cy="82" rx="4" ry="7" fill="#ffffff" fill-opacity="0.42" transform="rotate(-14 22 82)"/>
  <!-- tip of bulb and lead wires -->
  <ellipse cx="30" cy="108" rx="5" ry="2.5" fill="url(#fi-socket)" stroke="#1c1a17" stroke-width="1.5"/>
  <line x1="28" y1="101" x2="28" y2="106" stroke="#b86a14" stroke-width="1"/>
  <line x1="32" y1="101" x2="32" y2="106" stroke="#b86a14" stroke-width="1"/>
  ${eyeletFor(mode, LAMPS.filament.cordAnchor)}
  </g>
</svg>`;
}

const SVG_BUILDERS: Record<LampId, (mode: LampRenderMode) => string> = {
  enamel: svgEnamel,
  opal: svgOpal,
  verdigris: svgVerdigris,
  lantern: svgLantern,
  filament: svgFilament,
};

export function lampSvg(id: LampId, mode: LampRenderMode = 'room'): string {
  return (SVG_BUILDERS[id] ?? svgEnamel)(mode);
}

/**
 * Mini SVG for the picker card and the end-card unlock row: preview mode (short
 * stub, no bead) at 40×77. Gradient and pattern ids are suffixed so a mini
 * next to the room lamp never duplicates an id in the DOM.
 */
export function lampMiniSvg(id: LampId): string {
  const full = lampSvg(id, 'preview');
  return full
    .replace('<svg ', '<svg width="40" height="77" ')
    .replace(/id="/g, 'id="mini-')
    .replace(/url\(#/g, 'url(#mini-');
}
