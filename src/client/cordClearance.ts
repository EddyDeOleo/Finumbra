/**
 * Pull-cord clearance, applied to a room. Measures the lamp, its body, the
 * scene canvas and the plinth in room px, resolves the bead-vs-sculpture
 * clearance with the shared pure function, then applies the result: a shorter
 * pull length redrawn inside #cord-moving, and a translate/scale on the
 * .sculpt-group wrapper (the hint line lives outside it and never moves).
 *
 * The cord button, its hit area and cord.ts are untouched: the spring only
 * transforms #cord-moving, never its contents. Screens without a pull cord
 * (the game screen) early-return with no DOM writes.
 */
import {
  CORD_PULL_DEFAULT,
  CORD_PULL_TRAVEL,
  CORD_BOB_PX,
  cordAnchorRoom,
  resolveCordClearance,
  sculptureWorstBounds,
  type Box,
  type CordClearanceResult,
} from '../shared/cordClearance';
import { LAMPS, type LampId } from '../shared/lamps';
import type { CubeCoord } from '../shared/sculpture';

export type CordClearanceApplyInput = {
  room: HTMLElement;
  /** Null on screens without a pull cord: the call becomes a no-op. */
  cordButton: HTMLElement | null;
  moving: SVGElement | null;
  sculptGroup: HTMLElement | null;
  lampId: LampId;
  cubes: readonly CubeCoord[] | null;
  /** Camera distance used for this screen's scene view. */
  distance: number;
};

/** Measure an element box in room-content px, or null when degenerate. */
function measureRoomBox(room: HTMLElement, el: Element): Box | null {
  const host = room.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  return {
    x: r.left - host.left - room.clientLeft,
    y: r.top - host.top - room.clientTop,
    w: r.width,
    h: r.height,
  };
}

/**
 * The pull art with the bead center at y = pullLen (SVG units are px here).
 * At the default length this reproduces the static markup exactly.
 */
function cordMovingInner(pullLen: number): string {
  // The cord tucks under the bead's r7 edge: bottom at pullLen - 7, top at -3.
  const cordH = pullLen - 4;
  const beadY = pullLen;
  const shineY = pullLen - 2.5;
  return (
    `<rect x="20" y="-3" width="4" height="${cordH}" fill="url(#cord-braid)" stroke="#1c1a17" stroke-width="1" />` +
    `<circle cx="22" cy="${beadY}" r="7" fill="#f2b441" stroke="#1c1a17" stroke-width="2" />` +
    `<path d="M18.5 ${shineY} q2 -2.4 4.6 -2.4" fill="none" stroke="#fff6d8" stroke-width="1.4" stroke-linecap="round" />`
  );
}

/** Last applied transform signature, to skip redundant DOM writes. */
let lastSig = '';

export function applyCordClearance(input: CordClearanceApplyInput): CordClearanceResult | null {
  const { room, cordButton, moving, sculptGroup, lampId, cubes, distance } = input;
  if (!cordButton || !moving || !sculptGroup || !cubes || cubes.length === 0) return null;
  // Measure pristine: clear any previous resolution first.
  sculptGroup.style.removeProperty('transform');
  sculptGroup.style.removeProperty('transform-origin');
  const roomW = room.clientWidth;
  const roomH = room.clientHeight;
  if (roomW < 50 || roomH < 50) return null;
  const lampEl = room.querySelector('.lamp');
  const canvasEl = room.querySelector('#scene-canvas');
  const plinthEl = room.querySelector('.plinth');
  if (!lampEl || !canvasEl || !plinthEl) return null;
  const lampBox = measureRoomBox(room, lampEl);
  const canvasBox = measureRoomBox(room, canvasEl);
  const plinthBox = measureRoomBox(room, plinthEl);
  if (!lampBox || !canvasBox || !plinthBox) return null;
  const bodyEl = room.querySelector('.lamp-body');
  const lampBody = (bodyEl ? measureRoomBox(room, bodyEl) : null) ?? lampBox;
  const floorBase = { x: plinthBox.x + plinthBox.w / 2, y: plinthBox.y + plinthBox.h };
  const anchor = cordAnchorRoom(lampBox, LAMPS[lampId].cordAnchor);
  const sculpt = sculptureWorstBounds({ cubes, canvas: canvasBox, distance, bobPx: CORD_BOB_PX });
  const res = resolveCordClearance({
    room: { x: 0, y: 0, w: roomW, h: roomH },
    anchor,
    pullLen: CORD_PULL_DEFAULT,
    travel: CORD_PULL_TRAVEL,
    sculpt,
    lampBody,
    floorBase,
  });
  const sig = `${res.pullLen}|${res.dy}|${res.scale}|${floorBase.x.toFixed(1)}|${floorBase.y.toFixed(1)}`;
  if (sig !== lastSig) {
    lastSig = sig;
    if (res.dy !== 0 || res.scale !== 1) {
      sculptGroup.style.transformOrigin = `${floorBase.x.toFixed(1)}px ${floorBase.y.toFixed(1)}px`;
      sculptGroup.style.transform = `translateY(${res.dy}px) scale(${res.scale.toFixed(2)})`;
    }
    if (moving.dataset['pullLen'] !== String(res.pullLen)) {
      moving.dataset['pullLen'] = String(res.pullLen);
      moving.innerHTML = cordMovingInner(res.pullLen);
    }
  }
  return res;
}
