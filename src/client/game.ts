import { navigateTo, showToast } from '@devvit/web/client';
import type {
  ArchiveResponse,
  BoardEntry,
  BoardResponse,
  CommunityNameEntry,
  InitResponse,
  NameResponse,
  PuzzleStats,
  SolveResponse,
} from '../shared/api';
import {
  BRACKET_FIT_STANDOFF,
  figureCellsPx,
  figureMaskBox,
  frameBoxAtT,
  inflateBox,
  lampCordBoxPx,
  resolveFrame,
  restBox,
  SHADOW_RENDER_PAD_FRACTION,
  type Box as BracketBox,
  type FrameResult,
} from '../shared/brackets';
import { CORD_FIXTURE_Y } from '../shared/cord';
import { computeStars, getEffectiveFocusRadius } from '../shared/difficulty';
import { formatHms, msUntilNextUtcDay } from '../shared/clock';
import { clamp, computeFocusState, isSolvedOrientation, normalizeAngleDeg } from '../shared/focus';
import { applySway, canAttemptLock, swayOffset } from '../shared/sway';
import {
  computeGridIoU,
  pickInitialOrientation,
  projectSculptureToGrid,
} from '../shared/projection';
import { generateSculpture, type CubeCoord, type Sculpture } from '../shared/sculpture';
import {
  getDayNumberForDate,
  getPuzzleForDayNumber,
  parseSilhouetteGrid,
  type SilhouetteDef,
} from '../shared/silhouette';
import { LAMPS, LAMP_IDS, parseLampId, type LampId } from '../shared/lamps';
import {
  checkSlipPlacement,
  estimateSlipWidth,
  fallbackMode,
  planSlipLayout,
  slipWidthCap,
  type Rect as SlipRect,
  type SlipPlan,
  type SlipZone,
} from '../shared/slips';
import { createAudio } from './audio';
import './common.css';
import { applyCordClearance } from './cordClearance';
import { hydrateIcons, iconSvg, starSvg } from './icons';
import { focusForModality } from './modality';
import { createModalController, type ModalController } from './modal';
import { createLampPicker } from './picker';
import { BASE_LAMP_INTENSITY, createSculptureView, LIT_LAMP_INTENSITY, type SculptureView } from './scene';
import { applyLampToRoom, createMotes, hydrateStage, lampMiniSvg, swayLamp, type Motes } from './stage';
import { applyTone, getToneForDayOfWeek, prefersReducedMotion } from './theme';
import { drawShadow, drawSilhouettePicture, paintPaperGrain } from './wall';

// DOM refs
const appShell = document.getElementById('app-shell');
const gameTitle = document.getElementById('game-title');
const hudDay = document.getElementById('hud-day');
const hudTheme = document.getElementById('hud-theme');
const peekBtn = document.getElementById('peek-btn');
const muteBtn = document.getElementById('mute-btn');
const hintLine = document.getElementById('hint-line');
const timerReadout = document.getElementById('timer-readout');
const turnsReadout = document.getElementById('turns-readout');

const room = document.getElementById('room');
const wallPanel = document.getElementById('wall-panel');
const ghostCanvas = document.getElementById('ghost-canvas');
const titleCard = document.getElementById('title-card');
const titleCardText = document.getElementById('title-card-text');
const slipsLeft = document.getElementById('slips-left');
const slipsRight = document.getElementById('slips-right');
const slipsBottom = document.getElementById('slips-bottom');
const slipsTop = document.getElementById('slips-top');
const slipsMore = document.getElementById('slips-more');
const wallGrain = document.getElementById('wall-grain');
const shadowCanvas = document.getElementById('shadow-canvas');
const sceneCanvas = document.getElementById('scene-canvas');

const statusModal = document.getElementById('status-modal');
const statusTitle = document.getElementById('status-title');
const statusMessage = document.getElementById('status-message');
const retryBtn = document.getElementById('retry-btn');

const endCard = document.getElementById('end-card');
const unlockLine = document.getElementById('unlock-line');
const unlockMinis = document.getElementById('unlock-minis');
const unlockText = document.getElementById('unlock-text');
const unlockEquip = document.getElementById('unlock-equip');
const unlockLit = document.getElementById('unlock-lit');
const endArt = document.getElementById('end-art');
const endName = document.getElementById('end-name');
const endTime = document.getElementById('end-time');
const endMeta = document.getElementById('end-meta');
const endStars = document.getElementById('end-stars');
const endCommunityStats = document.getElementById('end-community-stats');
const slipsFallback = document.getElementById('slips-fallback');
const slipsFallbackRow = document.getElementById('slips-fallback-row');
const slipsFallbackList = document.getElementById('slips-fallback-list');
const slipsFallbackMore = document.getElementById('slips-fallback-more');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const nameSkipBtn = document.getElementById('name-skip');
const reveal = document.getElementById('reveal');
const shareFallback = document.getElementById('share-fallback');
const bestLine = document.getElementById('best-line');
const endToast = document.getElementById('end-toast');
const endToastText = document.getElementById('end-toast-text');
const endGrain = document.getElementById('end-grain');
const boardGrain = document.getElementById('board-grain');
const archiveGrain = document.getElementById('archive-grain');
const toastGrain = document.getElementById('toast-grain');
const viewfinder = document.getElementById('viewfinder');
const shareBtn = document.getElementById('share-btn');
const playAgainBtn = document.getElementById('play-again-btn');
const commentsBtn = document.getElementById('comments-btn');
const endArchiveBtn = document.getElementById('end-archive-btn');
const endActions = document.getElementById('end-actions');

const archiveModal = document.getElementById('archive-modal');
const archiveCloseBtn = document.getElementById('archive-close-btn');
const archiveList = document.getElementById('archive-list');
const archiveNote = document.getElementById('archive-note');

const podium = document.getElementById('podium');
const plates = document.getElementById('plates');
const youLine = document.getElementById('you-line');
const nextLine = document.getElementById('next-line');
const endBoardBtn = document.getElementById('end-board-btn');
const boardModal = document.getElementById('board-modal');
const boardCloseBtn = document.getElementById('board-close-btn');
const tabFastest = document.getElementById('tab-fastest');
const tabFewest = document.getElementById('tab-fewest');
const ledger = document.getElementById('ledger');
const ledgerNote = document.getElementById('ledger-note');
const boardRetryBtn = document.getElementById('board-retry-btn');

type GameState = {
  postId: string;
  dayNumber: number;
  cycle: number;
  silhouette: SilhouetteDef;
  targetGrid: Uint8Array;
  sculpture: Sculpture;
  yawDeg: number;
  pitchDeg: number;
  velYaw: number;
  velPitch: number;
  /** True while the intro sway around the start orientation is still running. */
  swaying: boolean;
  swayBaseYaw: number;
  swayBasePitch: number;
  swayStartMs: number;
  hasInteracted: boolean;
  turns: number;
  usedPeek: boolean;
  peekActiveUntilMs: number;
  startAtMs: number;
  serverStarted: boolean;
  solved: boolean;
  settling: boolean;
  practice: boolean;
  /** True when the saved solve counts for the boards (own UTC day, first solve). */
  ranked: boolean;
  /** Orientation at the moment of lock, sent to the server for verification. */
  lockYawDeg: number;
  lockPitchDeg: number;
  /** Time and turns frozen at the instant of the lock. The end card shows these. */
  lockTimeMs: number;
  lockTurns: number;
  streakCount: number;
  lastShareText: string;
};

let state: GameState | null = null;
let view: SculptureView | null = null;
let isDragging = false;
let lastPointerX = 0;
let lastPointerY = 0;
let dragMoved = false;
/** FR-12: the one-line hint is shown once per session and never again after the first input. */
let hintConsumed = false;
let lastAudioFocus = -1;
let motes: Motes | null = null;

const audio = createAudio();

let equippedLamp: LampId = 'enamel';

/** Renders the equipped lamp, its light and its hum voice into the room. */
function applyEquippedLamp(): void {
  if (room instanceof HTMLElement) applyLampToRoom(room, equippedLamp);
  const def = LAMPS[equippedLamp];
  audio.setLampVoice(def.humType, def.humPitch);
}

function consumeHint(): void {
  hintConsumed = true;
  hintLine?.classList.add('hidden');
}

const boardController: ModalController | null = boardModal
  ? createModalController({
      element: boardModal,
      initialFocus: boardCloseBtn,
    })
  : null;

const archiveController: ModalController | null = archiveModal
  ? createModalController({
      element: archiveModal,
      initialFocus: archiveCloseBtn,
    })
  : null;

/** Loading and error overlay: trapped like the others, but never Escape-closable. */
const statusController: ModalController | null = statusModal
  ? createModalController({
      element: statusModal,
      initialFocus: retryBtn,
      escapeToClose: false,
    })
  : null;

function showStatus(title: string, message: string, allowRetry: boolean): void {
  wakeTick();
  if (statusTitle) statusTitle.textContent = title;
  if (statusMessage) statusMessage.textContent = message;
  retryBtn?.classList.toggle('hidden', !allowRetry);
  statusController?.open();
  if (allowRetry && retryBtn instanceof HTMLElement && statusModal) {
    focusForModality(retryBtn, statusModal);
  }
}

function hideStatus(): void {
  statusController?.close();
}

function setEnded(ended: boolean): void {
  appShell?.classList.toggle('is-ended', ended);
  endCard?.classList.toggle('hidden', !ended);
  if (ended) {
    titleCard?.classList.add('hidden');
    if (endCard instanceof HTMLElement) endCard.scrollTop = 0;
    endCardShownMs = Date.now();
  } else {
    appShell?.classList.remove('card-tight');
    clearSlips();
    endCardShownMs = 0;
  }
  motes?.refresh();
  resolveFrameRuntime();
}

/**
 * Card-first fit: the room keeps a 200px minimum only when the card fits
 * without internal scrolling, otherwise the card yields the room space back
 * (portrait `.card-tight` rows) and stays top-anchored. Idempotent per call;
 * runs on open, step switches and resizes, never from the card observer.
 */
function fitEndCard(): void {
  if (!(endCard instanceof HTMLElement) || !appShell) return;
  endCard.scrollTop = 0;
  if (endCard.classList.contains('hidden')) return;
  appShell.classList.remove('card-tight');
  const overflows = endCard.scrollHeight > endCard.clientHeight + 1;
  appShell.classList.toggle('card-tight', overflows);
}

function setLit(lit: boolean): void {
  room?.classList.toggle('is-lit', lit);
  view?.setLamp(lit ? LIT_LAMP_INTENSITY : BASE_LAMP_INTENSITY);
}

// ---------------------------------------------------------------------------
// Bracket frame: resolved once per layout from measured rects, positioned per
// frame from the live projection mask.
// ---------------------------------------------------------------------------

/** Latest frame resolution, or null before the first resolve. */
let frameRes: FrameResult | null = null;
/** Measured shadow canvas box in room px (post-override). */
let frameCanvasBox: BracketBox | null = null;
/** Room content box in room px. */
let frameWallBox: BracketBox | null = null;
/** Resolved lamp body box in room px (post-move). */
let frameLampBox: BracketBox | null = null;
/** Last driven viewfinder box, to skip subpixel DOM writes. */
let lastVFBox: BracketBox | null = null;
/** Last focus value, so slips/guard can refresh the box on demand. */
let lastFocusT = 0;

const SHADOW_GEOM_ELS = ['.shadow-stack', '.pool', '.room-wall'];
const LAMP_GEOM_ELS = ['.lamp', '.cone', '.flare'];

function clearFrameOverrides(): void {
  if (!(room instanceof HTMLElement)) return;
  for (const sel of SHADOW_GEOM_ELS) {
    const el = room.querySelector(sel);
    if (el instanceof HTMLElement) {
      el.style.removeProperty('--sh-top');
      el.style.removeProperty('--sh');
    }
  }
  for (const sel of LAMP_GEOM_ELS) {
    const el = room.querySelector(sel);
    if (el instanceof HTMLElement) el.style.removeProperty('--lamp-x');
  }
}

/** Measure an element box in room-content px, or null when degenerate. */
function measureRoomBox(el: Element): BracketBox | null {
  if (!(room instanceof HTMLElement)) return null;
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
 * Resolve the bracket frame from measured rects and apply any dy/scale/lampDx
 * as CSS overrides. The figure proxy (canvas inset by the render pad) covers
 * every live projection, so one resolution holds for all orientations.
 */
function resolveFrameRuntime(): void {
  frameRes = null;
  frameCanvasBox = null;
  frameWallBox = null;
  frameLampBox = null;
  if (!(room instanceof HTMLElement)) return;
  clearFrameOverrides();
  const wallW = room.clientWidth;
  const wallH = room.clientHeight;
  if (wallW < 50 || wallH < 50) return;
  const lampEl = room.querySelector('.lamp');
  const bodyEl = room.querySelector('.lamp-body');
  const stackEl = room.querySelector('.shadow-stack');
  if (!lampEl || !stackEl) return;
  const lampBox = measureRoomBox(lampEl);
  const shadowBox = measureRoomBox(stackEl);
  if (!lampBox || !shadowBox) return;
  const wall: BracketBox = { x: 0, y: 0, w: wallW, h: wallH };
  const pad = shadowBox.w * SHADOW_RENDER_PAD_FRACTION;
  const proxy: BracketBox = {
    x: shadowBox.x + pad,
    y: shadowBox.y + pad,
    w: shadowBox.w - pad * 2,
    h: shadowBox.h - pad * 2,
  };
  const cord = lampCordBoxPx(lampBox.x, lampBox.y, lampBox.w, lampBox.h, CORD_FIXTURE_Y[equippedLamp], 0);
  const body = (bodyEl ? measureRoomBox(bodyEl) : null) ?? lampBox;
  const res = resolveFrame({ wall, lampBody: body, cord, shadow: shadowBox, figure: proxy });
  frameRes = res;
  if (res.dy !== 0 || res.scale !== 1) {
    const top = shadowBox.y + res.dy + (shadowBox.h * (1 - res.scale)) / 2;
    const size = shadowBox.h * res.scale;
    for (const sel of SHADOW_GEOM_ELS) {
      const el = room.querySelector(sel);
      if (el instanceof HTMLElement) {
        el.style.setProperty('--sh-top', `${top}px`);
        el.style.setProperty('--sh', `${size}px`);
      }
    }
  }
  if (res.lampDx !== 0) {
    const lampX = lampBox.x + lampBox.w / 2 + res.lampDx;
    for (const sel of LAMP_GEOM_ELS) {
      const el = room.querySelector(sel);
      if (el instanceof HTMLElement) el.style.setProperty('--lamp-x', `${lampX}px`);
    }
  }
  frameCanvasBox = measureRoomBox(stackEl);
  frameWallBox = wall;
  frameLampBox = res.lampMoved;
  lastVFBox = null;
  // The game screen has no pull cord, so this early-returns with no writes.
  // It documents the clearance check next to the other room geometry.
  applyCordClearance({
    room,
    cordButton: null,
    moving: null,
    sculptGroup: room.querySelector<HTMLElement>('.sculpt-group'),
    lampId: equippedLamp,
    cubes: state?.sculpture.cubes ?? null,
    distance: 34,
  });
  scheduleSlipRelayout();
}

let frameRaf = 0;

/** Coalesced frame resolution for resize bursts. */
function scheduleFrameResolve(): void {
  if (frameRaf) return;
  frameRaf = window.requestAnimationFrame(() => {
    frameRaf = 0;
    resolveFrameRuntime();
  });
}

/**
 * Projection mask for the current orientation, computed once and shared by
 * the viewfinder and the lock check. The mask is a pure function of the cubes
 * and the exact float inputs, so reusing it is bit-identical to recomputing.
 */
let maskCubes: readonly CubeCoord[] | null = null;
let maskYaw = Number.NaN;
let maskPitch = Number.NaN;
let maskGrid: Uint8Array = new Uint8Array(0);

function frameMask(cubes: readonly CubeCoord[], yawDeg: number, pitchDeg: number): Uint8Array {
  if (
    maskGrid.length === 0 ||
    cubes !== maskCubes ||
    yawDeg !== maskYaw ||
    pitchDeg !== maskPitch
  ) {
    maskGrid = projectSculptureToGrid(cubes, yawDeg, pitchDeg);
    maskCubes = cubes;
    maskYaw = yawDeg;
    maskPitch = pitchDeg;
  }
  return maskGrid;
}

/**
 * Drive the viewfinder box from the live figure at focus t: the rest box at 0
 * closing onto the resolved frame at 1. Bracket corners glue to the box.
 */
function positionViewfinder(t: number): void {
  if (
    !(viewfinder instanceof HTMLElement) ||
    !state ||
    !frameRes ||
    !frameCanvasBox ||
    !frameWallBox ||
    !frameLampBox
  ) {
    return;
  }
  const mask = frameMask(state.sculpture.cubes, state.yawDeg, state.pitchDeg);
  const cells = figureMaskBox(mask);
  if (cells.w === 0 || cells.h === 0) return;
  const fig = figureCellsPx(cells, frameCanvasBox);
  const frame = inflateBox(fig, frameRes.p);
  const rest = restBox(frame, frameWallBox, frameLampBox);
  const box = frameBoxAtT(frame, rest, t);
  const last = lastVFBox;
  if (
    last &&
    Math.abs(last.x - box.x) < 0.5 &&
    Math.abs(last.y - box.y) < 0.5 &&
    Math.abs(last.w - box.w) < 0.5 &&
    Math.abs(last.h - box.h) < 0.5
  ) {
    return;
  }
  lastVFBox = box;
  viewfinder.style.left = `${box.x}px`;
  viewfinder.style.top = `${box.y}px`;
  viewfinder.style.width = `${box.w}px`;
  viewfinder.style.height = `${box.h}px`;
}

const MAX_SLIPS = 3;
let pendingNames: CommunityNameEntry[] = [];

function clearSlips(): void {
  if (slipsLeft) slipsLeft.innerHTML = '';
  if (slipsRight) slipsRight.innerHTML = '';
  if (slipsBottom) slipsBottom.innerHTML = '';
  if (slipsTop) slipsTop.innerHTML = '';
  slipsMore?.classList.add('hidden');
  slipsLeft?.classList.add('hidden');
  slipsRight?.classList.add('hidden');
  slipsBottom?.classList.add('hidden');
  slipsTop?.classList.add('hidden');
  slipsFallback?.classList.add('hidden');
  slipsFallbackRow?.classList.add('hidden');
  if (slipsFallbackList) slipsFallbackList.innerHTML = '';
  slipsFallbackMore?.classList.add('hidden');
  if (room instanceof HTMLElement) {
    room.style.removeProperty('--slip-top');
    room.style.removeProperty('--slip-left-x');
    room.style.removeProperty('--slip-left-w');
    room.style.removeProperty('--slip-right-x');
    room.style.removeProperty('--slip-right-w');
    room.style.removeProperty('--slip-bottom-x');
    room.style.removeProperty('--slip-bottom-y');
    room.style.removeProperty('--slip-top-x');
    room.style.removeProperty('--slip-top-y');
    room.style.removeProperty('--slip-max-w');
  }
  lastSlipPlanSig = '';
}

/**
 * Visible room rect in room-content px: the room area not covered by the end
 * card. Sizes come from clientWidth/Height (the same box absolute children
 * position in) and the card overlap from getBoundingClientRect. Never the
 * full wall when the card covers part of it.
 */
function getVisibleRoomRect(): SlipRect | null {
  if (!(room instanceof HTMLElement)) return null;
  const w = room.clientWidth;
  let h = room.clientHeight;
  if (w < 50 || h < 50) return null;
  if (endCard && !endCard.classList.contains('hidden')) {
    const roomR = room.getBoundingClientRect();
    const cardR = endCard.getBoundingClientRect();
    if (cardR.top < roomR.bottom && cardR.bottom > roomR.top) {
      h = Math.max(0, Math.min(h, cardR.top - roomR.top - room.clientTop));
    }
  }
  return { x: 0, y: 0, w, h };
}

/** Plan slip slots from the measured lamp, shadow and visible-room boxes. */
function measureSlipPlan(names: ReadonlyArray<CommunityNameEntry>): SlipPlan | null {
  if (!(room instanceof HTMLElement)) return null;
  const lampEl = room.querySelector('.lamp');
  const stackEl = room.querySelector('.shadow-stack');
  if (!lampEl || !stackEl || !viewfinder) return null;
  positionViewfinder(lastFocusT);
  const visible = getVisibleRoomRect();
  if (!visible) return null;
  const host = room.getBoundingClientRect();
  const rel = (el: Element): SlipRect => {
    const r = el.getBoundingClientRect();
    return {
      x: r.left - host.left - room.clientLeft,
      y: r.top - host.top - room.clientTop,
      w: r.width,
      h: r.height,
    };
  };
  const lamp = rel(lampEl);
  const shadow = rel(stackEl);
  const frame = rel(viewfinder);
  const cap = slipWidthCap(visible.w);
  const widths = names.map((entry) => estimateSlipWidth(entry.name, entry.count, cap));
  return planSlipLayout({ visible, lamp, frame, shadow, widths });
}

/** Signature of the last applied slip plan; relayouts rebuild only on change. */
let lastSlipPlanSig = '';

function slipPlanSig(plan: SlipPlan): string {
  const left = plan.leftCol ? `${Math.round(plan.leftCol.x)}:${Math.round(plan.leftCol.w)}` : '-';
  const right = plan.rightCol ? `${Math.round(plan.rightCol.x)}:${Math.round(plan.rightCol.w)}` : '-';
  return `${plan.slots.length}:${plan.more}:${Math.round(plan.colTop)}:${left}:${right}`;
}

/** Re-plan wall slips when the visible geometry changed since the last plan. */
function relayoutSlips(): void {
  if (!state || state.practice) return;
  if (endCard?.classList.contains('hidden')) return;
  if (reveal?.classList.contains('hidden')) return;
  const plan = measureSlipPlan(pendingNames);
  const sig = plan ? slipPlanSig(plan) : 'none';
  if (sig === lastSlipPlanSig) {
    finalizeSlips(pendingNames);
    return;
  }
  lastSlipPlanSig = sig;
  showSlips(pendingNames, false);
}

let slipRaf = 0;

/** Coalesced slip relayout for resize/orientation/observer bursts. */
function scheduleSlipRelayout(): void {
  if (slipRaf) return;
  slipRaf = window.requestAnimationFrame(() => {
    slipRaf = 0;
    relayoutSlips();
  });
}

/** Community answers as taped paper slips on the wall. Same data as before. */
function showSlips(names: CommunityNameEntry[], practice: boolean): void {
  clearSlips();
  if (practice) return;
  slipsLeft?.classList.remove('hidden');
  slipsRight?.classList.remove('hidden');
  const plan = measureSlipPlan(names);
  if (room instanceof HTMLElement) {
    if (plan) {
      lastSlipPlanSig = slipPlanSig(plan);
      room.style.setProperty('--slip-top', `${plan.colTop}px`);
      room.style.setProperty('--slip-max-w', `${plan.cap}px`);
      if (plan.leftCol) {
        room.style.setProperty('--slip-left-x', `${plan.leftCol.x}px`);
        room.style.setProperty('--slip-left-w', `${plan.leftCol.w}px`);
      }
      if (plan.rightCol) {
        room.style.setProperty('--slip-right-x', `${plan.rightCol.x}px`);
        room.style.setProperty('--slip-right-w', `${plan.rightCol.w}px`);
      }
      if (plan.bottomBand) {
        room.style.setProperty('--slip-bottom-x', `${plan.bottomBand.x}px`);
        room.style.setProperty('--slip-bottom-y', `${plan.bottomBand.y}px`);
      }
      if (plan.topBand) {
        room.style.setProperty('--slip-top-x', `${plan.topBand.x}px`);
        room.style.setProperty('--slip-top-y', `${plan.topBand.y}px`);
      }
    }
  }
  const zones: ReadonlyArray<SlipZone> = plan
    ? plan.slots.map((slot) => slot.zone)
    : Array.from({ length: Math.min(names.length, MAX_SLIPS) }, (_, i) =>
        i % 2 === 0 ? 'left' : 'right'
      );
  const hostFor = (zone: SlipZone): Element | null => {
    if (zone === 'left') return slipsLeft;
    if (zone === 'right') return slipsRight;
    if (zone === 'bottom') {
      slipsBottom?.classList.remove('hidden');
      return slipsBottom;
    }
    slipsTop?.classList.remove('hidden');
    return slipsTop;
  };
  if (names.length === 0) {
    let host: Element | null = null;
    if (!plan || plan.rightCol) host = slipsRight;
    else if (plan.leftCol) host = slipsLeft;
    else if (plan.bottomBand) host = slipsBottom;
    if (host === slipsBottom) slipsBottom?.classList.remove('hidden');
    if (!host) return;
    const li = document.createElement('li');
    li.className = 'slip slip-blank';
    li.style.setProperty('--rot', '-2deg');
    li.textContent = 'Be the first to say it.';
    host.appendChild(li);
    return;
  }
  const rotations = [-2.5, 2, 3, -1.5, -2, 2.5];
  names.slice(0, zones.length).forEach((entry, i) => {
    const li = document.createElement('li');
    li.className = 'slip';
    li.style.setProperty('--rot', `${rotations[i % rotations.length] ?? 0}deg`);
    li.style.setProperty('--i', String(i));
    const nameSpan = document.createElement('span');
    nameSpan.className = 'slip-name';
    nameSpan.textContent = entry.name;
    const countSpan = document.createElement('span');
    countSpan.className = 'slip-count';
    countSpan.textContent = String(entry.count);
    li.appendChild(nameSpan);
    li.appendChild(countSpan);
    hostFor(zones[i] ?? 'right')?.appendChild(li);
  });
  finalizeSlips(names);
}

/**
 * Fail-closed runtime guard: measure every rendered slip and hide whatever is
 * not fully inside the visible wall or touches the bracket frame, lamp or
 * shadow. Hiding wins over overlap, always. Returns how many slips stay.
 */
function guardSlips(): number {
  if (!(room instanceof HTMLElement)) return 0;
  positionViewfinder(lastFocusT);
  const roomR = room.getBoundingClientRect();
  let bottom = roomR.bottom;
  if (endCard && !endCard.classList.contains('hidden')) {
    const cardR = endCard.getBoundingClientRect();
    if (cardR.top < bottom && cardR.bottom > roomR.top) bottom = Math.min(bottom, cardR.top);
  }
  const visible: SlipRect = { x: roomR.left, y: roomR.top, w: roomR.width, h: Math.max(0, bottom - roomR.top) };
  const lampEl = room.querySelector('.lamp');
  const stackEl = room.querySelector('.shadow-stack');
  const exclusions: SlipRect[] = [];
  if (lampEl) {
    const r = lampEl.getBoundingClientRect();
    exclusions.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  }
  if (stackEl) {
    const r = stackEl.getBoundingClientRect();
    exclusions.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  }
  if (viewfinder) {
    const r = viewfinder.getBoundingClientRect();
    exclusions.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  }
  let visibleCount = 0;
  for (const ul of [slipsLeft, slipsRight, slipsBottom, slipsTop]) {
    if (!ul) continue;
    for (const li of ul.querySelectorAll('.slip')) {
      const r = li.getBoundingClientRect();
      // A hidden slip has no box; leave hidden ones hidden (fail-closed).
      if (r.width === 0 && r.height === 0) continue;
      const check = checkSlipPlacement(
        { x: r.left, y: r.top, w: r.width, h: r.height },
        visible,
        exclusions
      );
      const hide = check !== 'ok';
      li.classList.toggle('hidden', hide);
      if (li instanceof HTMLElement) li.hidden = hide;
      if (!hide) visibleCount += 1;
    }
  }
  return visibleCount;
}

/**
 * Settle wall slips after any render or guard pass: the "+N more" mark shows
 * only when slips are actually visible (N counts answers not shown as slips),
 * the mark itself is verified clear, and the end-card fallback follows.
 */
function finalizeSlips(names: ReadonlyArray<CommunityNameEntry>): void {
  const shown = guardSlips();
  const extra = names.length - shown;
  if (slipsMore) {
    slipsMore.textContent = extra > 0 ? `+${extra} more` : '';
    slipsMore.classList.toggle('hidden', !(shown > 0 && extra > 0));
  }
  guardMark();
  updateSlipsFallback(names);
}

/**
 * Verify the "+N more" mark itself: hidden when it leaves the visible wall
 * or touches a slip, the brackets or the shadow. Its count survives in the
 * end-card fallback (item 4 bare mode), never silently lost.
 */
function guardMark(): void {
  if (!(room instanceof HTMLElement) || !slipsMore || slipsMore.classList.contains('hidden')) {
    return;
  }
  const roomR = room.getBoundingClientRect();
  let bottom = roomR.bottom;
  if (endCard && !endCard.classList.contains('hidden')) {
    const cardR = endCard.getBoundingClientRect();
    if (cardR.top < bottom && cardR.bottom > roomR.top) bottom = Math.min(bottom, cardR.top);
  }
  const visible: SlipRect = { x: roomR.left, y: roomR.top, w: roomR.width, h: Math.max(0, bottom - roomR.top) };
  const exclusions: SlipRect[] = [];
  const pushBox = (el: Element | null): void => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) exclusions.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  };
  pushBox(room.querySelector('.shadow-stack'));
  pushBox(viewfinder);
  for (const li of room.querySelectorAll('.slips .slip:not(.hidden)')) pushBox(li);
  const m = slipsMore.getBoundingClientRect();
  if (m.width === 0 && m.height === 0) return;
  const check = checkSlipPlacement(
    { x: m.left, y: m.top, w: m.width, h: m.height },
    visible,
    exclusions
  );
  if (check !== 'ok') slipsMore.classList.add('hidden');
}

/** Count of wall slips currently visible. */
function countVisibleSlips(): number {
  if (!(room instanceof HTMLElement)) return 0;
  return room.querySelectorAll('.slips .slip:not(.hidden)').length;
}

/** Mini-slip rotations for the fallback row: at most 1 degree. */
const FALLBACK_ROTS = [-1, 0.8, -0.5];

/**
 * Fallback community answers inside the end card, per fallbackMode: a mini
 * paper-slip row when no wall slip shows and the card fits with it, the plain
 * text line when the row would scroll the card, a bare "+N more" when slips
 * show but the wall mark had to hide — answers never appear twice.
 */
function updateSlipsFallback(names: ReadonlyArray<CommunityNameEntry>): void {
  if (
    !(slipsFallback instanceof HTMLElement) ||
    !(slipsFallbackRow instanceof HTMLElement) ||
    !slipsFallbackList ||
    !(slipsFallbackMore instanceof HTMLElement)
  ) {
    return;
  }
  const hideRow = (): void => {
    slipsFallbackRow.classList.add('hidden');
    slipsFallbackList.innerHTML = '';
    slipsFallbackMore.textContent = '';
    slipsFallbackMore.classList.add('hidden');
  };
  const hidePlain = (): void => {
    slipsFallback.textContent = '';
    slipsFallback.classList.add('hidden');
  };
  if (names.length === 0) {
    hideRow();
    hidePlain();
    return;
  }
  const shown = countVisibleSlips();
  const markShown = slipsMore instanceof HTMLElement && !slipsMore.classList.contains('hidden');
  if (shown > 0) {
    hideRow();
    if (fallbackMode(names.length, shown, markShown, false) === 'plainBare') {
      slipsFallback.textContent = `+${names.length - shown} more`;
      slipsFallback.classList.remove('hidden');
    } else {
      hidePlain();
    }
    return;
  }
  // No wall slips: build the row, keep it only if the card fits with it.
  slipsFallbackList.innerHTML = '';
  names.slice(0, 3).forEach((entry, i) => {
    const li = document.createElement('li');
    li.className = 'slip';
    li.style.setProperty('--rot', `${FALLBACK_ROTS[i % FALLBACK_ROTS.length] ?? 0}deg`);
    li.style.setProperty('--i', String(i));
    const nameSpan = document.createElement('span');
    nameSpan.className = 'slip-name';
    nameSpan.textContent = entry.name;
    const countSpan = document.createElement('span');
    countSpan.className = 'slip-count';
    countSpan.textContent = String(entry.count);
    li.append(nameSpan, countSpan);
    slipsFallbackList.appendChild(li);
  });
  const rest = names.length - Math.min(names.length, 3);
  slipsFallbackMore.textContent = rest > 0 ? `+${rest} more` : '';
  slipsFallbackMore.classList.toggle('hidden', rest <= 0);
  hidePlain();
  slipsFallbackRow.classList.remove('hidden');
  const scrolls =
    endCard instanceof HTMLElement && endCard.scrollHeight > endCard.clientHeight + 1;
  if (fallbackMode(names.length, 0, markShown, scrolls) !== 'row') {
    hideRow();
    const top = names
      .slice(0, 3)
      .map((entry) => `${entry.name} ${entry.count}`)
      .join(', ');
    slipsFallback.textContent = rest > 0 ? `${top}, +${rest} more` : top;
    slipsFallback.classList.remove('hidden');
  }
}

function renderNamesList(names: CommunityNameEntry[]): void {
  pendingNames = names;
}
function formatStatsLine(stats: PuzzleStats, names: CommunityNameEntry[]): string {
  if (stats.solvedCount === 0) {
    return 'No one else has lit this lamp yet.';
  }
  const med = stats.medianTimeMs !== null ? ` Median ${(stats.medianTimeMs / 1000).toFixed(1)}s.` : '';
  const first = stats.firstSolver ? ` First lamp: ${formatBoardName(stats.firstSolver)}.` : '';
  const said = names.length === 0 ? ' Nobody has said what they see.' : '';
  return `${stats.solvedCount} solved.${med}${first}${said}`;
}

function formatSilhouetteBlocks(grid: readonly string[]): string {
  return grid.map((row) => row.replaceAll('#', '█').replaceAll('.', '░')).join('\n');
}

function formatStars(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
}

/** Two words joined by a vertical rule instead of a middle dot. Keeps every word. */
function setSplitLine(el: HTMLElement | null, left: string, right: string): void {
  if (!el) return;
  el.textContent = '';
  const leftSpan = document.createElement('span');
  leftSpan.textContent = left;
  const rule = document.createElement('span');
  rule.className = 'v-rule';
  rule.setAttribute('aria-hidden', 'true');
  const rightSpan = document.createElement('span');
  rightSpan.textContent = right;
  el.append(leftSpan, rule, rightSpan);
}

function revealEndStepTwo(): void {
  nameForm?.classList.add('hidden');
  reveal?.classList.remove('hidden');
  showSlips(pendingNames, Boolean(state?.practice));
  endActions?.classList.remove('hidden');
  fitEndCard();
  if (shareBtn instanceof HTMLElement && endActions) focusForModality(shareBtn, endActions);
}

// ---------------------------------------------------------------------------
// Board: podium on the end card and the ledger overlay.
// ---------------------------------------------------------------------------

let boardData: BoardResponse | null = null;
let boardTab: 'fastest' | 'fewest' = 'fastest';
/** True after a failed or timed-out board load with nothing to show. */
let boardError = false;

function secondsText(timeMs: number): string {
  return `${(timeMs / 1000).toFixed(1)}s`;
}

/** Board names read as u/name everywhere; the logged-out fallback stays plain. */
function formatBoardName(username: string): string {
  return username === 'anonymous' ? 'anonymous' : `u/${username}`;
}

function createPlate(entry: BoardEntry | null, place: number): HTMLElement {
  const li = document.createElement('li');
  li.className = `plate plate-${place}${entry?.me ? ' plate-me' : ''}${entry ? '' : ' plate-empty'}`;
  const rank = document.createElement('span');
  rank.className = 'plate-rank';
  rank.textContent = String(place);
  const name = document.createElement('span');
  name.className = 'plate-name';
  name.textContent = entry ? formatBoardName(entry.username) : '-';
  const time = document.createElement('span');
  time.className = 'plate-time';
  time.textContent = entry ? secondsText(entry.timeMs) : '';
  li.append(rank, name, time);
  return li;
}

function renderPodium(cur: GameState): void {
  if (!podium || !plates || !youLine) return;
  if (cur.practice) {
    podium.classList.add('hidden');
    return;
  }
  plates.innerHTML = '';
  plates.classList.remove('plates-single');
  youLine.textContent = '';
  const board = boardData;
  if (!board) {
    podium.classList.add('hidden');
    return;
  }
  podium.classList.remove('hidden');

  if (board.total === 0) {
    // One empty message only: step two already shows the stats line, so the
    // podium stays silent then; a solved-but-unranked player gets that wording.
    if (board.me.solved) {
      youLine.textContent = 'You: unranked. Solved after its day.';
    } else if (reveal && !reveal.classList.contains('hidden')) {
      youLine.textContent = '';
    } else {
      youLine.textContent = 'Nobody has lit this lamp yet.';
    }
    return;
  }
  // Podium order: second, first, third.
  const top = board.fastest;
  let occupied = 0;
  for (const place of [2, 1, 3]) {
    const entry = top[place - 1] ?? null;
    if (entry) occupied += 1;
    plates.appendChild(createPlate(entry, place));
  }
  // A lone occupied plate centers itself (empties hide on narrow viewports).
  plates.classList.toggle('plates-single', occupied === 1);
  if (board.me.ranked && board.me.fastestRank !== null) {
    youLine.textContent = `You: #${board.me.fastestRank} of ${board.total}`;
  } else if (board.me.solved) {
    youLine.textContent = 'You: unranked. Solved after its day.';
  }
}

async function loadBoard(dayNumber: number): Promise<void> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`/api/board?day=${dayNumber}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: BoardResponse = await res.json();
    if (!state || state.dayNumber !== dayNumber) return;
    boardData = data;
    boardError = false;
    renderPodium(state);
    maybeTrimStatsLine();
    if (!boardModal?.classList.contains('hidden')) renderLedger();
  } catch {
    // The end card works without the board. The open ledger shows the error.
    if (!state || state.dayNumber !== dayNumber) return;
    if (boardData === null) {
      boardError = true;
      if (!boardModal?.classList.contains('hidden')) renderLedger();
    }
  } finally {
    window.clearTimeout(timer);
  }
}

/** Latest puzzle stats behind the stats sentence, for the podium-dedupe trim. */
let lastStats: PuzzleStats | null = null;
let lastStatsNames: CommunityNameEntry[] = [];

/**
 * If the stats sentence names a first solver who already sits on a podium
 * plate, drop just that clause and keep the rest (the median stays). Other
 * lines are never touched.
 */
function maybeTrimStatsLine(): void {
  const first = lastStats?.firstSolver;
  if (!first || !boardData || !(endCommunityStats instanceof HTMLElement)) return;
  const onPodium = boardData.fastest.slice(0, 3).some((entry) => entry.username === first);
  if (!onPodium) return;
  const stats = lastStats;
  if (!stats) return;
  const med =
    stats.medianTimeMs !== null ? ` Median ${(stats.medianTimeMs / 1000).toFixed(1)}s.` : '';
  const said = lastStatsNames.length === 0 ? ' Nobody has said what they see.' : '';
  endCommunityStats.textContent = `${stats.solvedCount} solved.${med}${said}`;
}

function ledgerBlankRows(count: number): void {
  for (let i = 0; i < count; i += 1) {
    const li = document.createElement('li');
    li.className = 'ledger-row ledger-blank';
    li.setAttribute('aria-hidden', 'true');
    ledger?.appendChild(li);
  }
}

function renderLedger(): void {
  if (!ledger || !ledgerNote) return;
  tabFastest?.setAttribute('aria-selected', String(boardTab === 'fastest'));
  tabFewest?.setAttribute('aria-selected', String(boardTab === 'fewest'));
  ledger.innerHTML = '';
  ledgerNote.textContent = '';
  boardRetryBtn?.classList.add('hidden');
  const board = boardData;
  if (!board) {
    ledgerNote.classList.remove('ledger-note-big');
    if (boardError) {
      ledgerBlankRows(3);
      ledgerNote.textContent = 'The ledger is dark.';
      boardRetryBtn?.classList.remove('hidden');
    } else {
      ledgerNote.textContent = 'Opening the ledger.';
    }
    return;
  }
  const rows = boardTab === 'fastest' ? board.fastest : board.fewest;
  if (rows.length === 0) {
    ledgerBlankRows(3);
    ledgerNote.textContent = 'Nobody has lit this lamp yet.';
    ledgerNote.classList.add('ledger-note-big');
    return;
  }
  ledgerNote.classList.remove('ledger-note-big');
  for (const entry of rows) {
    const li = document.createElement('li');
    li.className = `ledger-row${entry.me ? ' ledger-me' : ''}`;
    const rank = document.createElement('span');
    rank.className = 'lg-rank';
    rank.textContent = String(entry.rank);
    const name = document.createElement('span');
    name.className = 'lg-name';
    name.textContent = formatBoardName(entry.username);
    if (entry.peeked) {
      const peek = document.createElement('span');
      peek.className = 'lg-peek';
      peek.title = 'Used Peek';
      peek.setAttribute('role', 'img');
      peek.setAttribute('aria-label', 'Used Peek');
      peek.innerHTML = iconSvg('eye');
      name.appendChild(peek);
    }
    const dots = document.createElement('span');
    dots.className = 'lg-dots';
    const value = document.createElement('span');
    value.className = 'lg-val';
    const detail = document.createElement('span');
    detail.className = 'lg-detail';
    if (boardTab === 'fastest') {
      value.textContent = secondsText(entry.timeMs);
      detail.textContent = `${entry.turns} ${entry.turns === 1 ? 'turn' : 'turns'}`;
    } else {
      value.textContent = `${entry.turns} ${entry.turns === 1 ? 'turn' : 'turns'}`;
      detail.textContent = secondsText(entry.timeMs);
    }
    const stars = document.createElement('span');
    stars.className = 'lg-stars';
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `${entry.stars} of 3 stars`);
    stars.innerHTML = [0, 1, 2].map((i) => starSvg(i < entry.stars, 12)).join('');
    li.append(rank, name, dots, value, detail, stars);
    ledger.appendChild(li);
  }
  if (rows.length === 1) {
    ledgerBlankRows(2);
    ledgerNote.textContent = 'One lamp lit. The ledger has room.';
  } else if (board.me.solved && !board.me.ranked) {
    ledgerNote.textContent = 'You: unranked. Solved after its day.';
  } else if (board.me.ranked && board.me.fastestRank !== null && board.me.fastestRank > 10) {
    ledgerNote.textContent = `You: #${board.me.fastestRank} fastest, #${board.me.fewestRank ?? '-'} fewest turns.`;
  }
}

function openBoard(opener?: HTMLElement | null): void {
  wakeTick();
  boardController?.open(opener);
  if (boardGrain instanceof HTMLCanvasElement) paintPaperGrain(boardGrain);
  boardError = false;
  renderLedger();
  if (state) void loadBoard(state.dayNumber);
}

// ---------------------------------------------------------------------------
// Next shadow countdown. Updated from the existing frame loop, once a second.
// ---------------------------------------------------------------------------

let lastCountdownSecond = -1;

function updateNextLine(nowMs: number): void {
  if (!nextLine) return;
  const second = Math.floor(nowMs / 1000);
  if (second === lastCountdownSecond) return;
  lastCountdownSecond = second;
  const left = msUntilNextUtcDay(new Date(nowMs));
  // Theme only, never the silhouette.
  const tomorrow = getPuzzleForDayNumber(getDayNumberForDate(new Date(nowMs)) + 1).silhouette.theme;
  // Two lines so the theme never orphans: spans are built once, then updated.
  let when = nextLine.querySelector('[data-next-when]');
  let what = nextLine.querySelector('[data-next-what]');
  if (!when || !what) {
    nextLine.textContent = '';
    when = document.createElement('span');
    when.setAttribute('data-next-when', '');
    what = document.createElement('span');
    what.setAttribute('data-next-what', '');
    nextLine.append(when, what);
  }
  when.textContent = `Next shadow in ${formatHms(left)}.`;
  what.textContent = `Tomorrow: ${tomorrow}.`;
}
/** The lamp the end card's Equip button would light. Null when the line is hidden. */
let unlockEquipId: LampId | null = null;

function renderUnlockLine(ids: readonly LampId[]): void {
  const known = ids.filter((id) => LAMP_IDS.includes(id));
  const first = known[0];
  if (first === undefined || !unlockLine) {
    unlockLine?.classList.add('hidden');
    unlockEquipId = null;
    return;
  }
  unlockEquipId = first;
  if (unlockMinis) unlockMinis.innerHTML = known.map((id) => lampMiniSvg(id)).join('');
  if (unlockText) {
    unlockText.textContent =
      known.length === 1
        ? `New lamp: ${LAMPS[first].name}`
        : `New lamps: ${known.map((id) => LAMPS[id].name).join(', ')}`;
  }
  unlockEquip?.classList.remove('hidden');
  unlockEquip?.setAttribute('aria-label', `Equip ${LAMPS[first].name}`);
  if (unlockEquip instanceof HTMLButtonElement) unlockEquip.disabled = false;
  unlockLit?.classList.add('hidden');
  unlockLine.classList.remove('hidden');
  if (!audio.isChimePlaying()) audio.chimeVariant();
}

async function equipUnlockedLamp(): Promise<void> {
  const id = unlockEquipId;
  if (!id || !(unlockEquip instanceof HTMLButtonElement)) return;
  unlockEquip.disabled = true;
  try {
    const res = await fetch('/api/lamps/equip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.status === 403) {
      showToast('That lamp is not yours.');
      unlockEquip.disabled = false;
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    equippedLamp = id;
    applyEquippedLamp();
    motes?.refresh();
    wakeTick();
    resolveFrameRuntime();
    if (unlockText) unlockText.textContent = `${LAMPS[id].name} is burning.`;
    unlockEquip.classList.add('hidden');
    unlockLit?.classList.remove('hidden');
    unlockLit?.setAttribute('aria-label', `${LAMPS[id].name} is lit`);
    unlockEquipId = null;
  } catch {
    showToast('The shelf is dark.');
    unlockEquip.disabled = false;
  }
}

/** This puzzle's recorded solve, for the practice "best today" line. From init, never fetched. */
let dayBest: InitResponse['solved'] = null;

function openEndCard(
  cur: GameState,
  silhouetteName: string,
  timeMs: number,
  turns: number,
  usedPeek: boolean,
  streakCount: number,
  stats: PuzzleStats,
  topNames: CommunityNameEntry[],
  alreadyNamed: boolean,
  newlyUnlocked: readonly LampId[] = []
): void {
  const sec = (timeMs / 1000).toFixed(1);
  const stars = computeStars(timeMs, cur.sculpture.difficulty.parSeconds, usedPeek);

  if (endName) endName.textContent = silhouetteName;
  if (endTime instanceof HTMLElement) {
    setSplitLine(endTime, `${sec}s`, `${turns} ${turns === 1 ? 'turn' : 'turns'}`);
  }
  if (endMeta instanceof HTMLElement) {
    if (cur.practice) {
      endMeta.textContent = 'Practice. Streak untouched.';
    } else {
      setSplitLine(endMeta, usedPeek ? 'Peeked' : 'No peek', `Streak ${streakCount}`);
    }
  }
  if (endStars) {
    endStars.innerHTML = [0, 1, 2].map((i) => starSvg(i < stars)).join('');
    endStars.setAttribute('aria-label', `${stars} of 3 stars`);
  }
  if (endCommunityStats) {
    endCommunityStats.textContent = cur.practice
      ? 'Practice round. Nothing is recorded.'
      : formatStatsLine(stats, topNames);
  }
  lastStats = cur.practice ? null : stats;
  lastStatsNames = cur.practice ? [] : topNames;
  renderNamesList(topNames);
  if (endArt instanceof HTMLCanvasElement) drawSilhouettePicture(endArt, cur.targetGrid);
  renderUnlockLine(cur.practice ? [] : newlyUnlocked);

  // End the room first so slip measurement below sees post-shrink geometry.
  setEnded(true);

  // Step one hides the name. Step two (after Say it or Skip) reveals it.
  // Step one shows only the Say-it primary; the action row and slips wait for step two.
  if (alreadyNamed || cur.practice) {
    revealEndStepTwo();
  } else {
    reveal?.classList.add('hidden');
    nameForm?.classList.remove('hidden');
    endActions?.classList.add('hidden');
    clearSlips();
  }

  const header = `Finumbra ${cur.practice ? 'Practice' : `Day ${cur.dayNumber}`} · ${sec}s · ${formatStars(stars)}`;
  cur.lastShareText = `${header}\n${formatSilhouetteBlocks(cur.silhouette.grid)}`;
  shareFallback?.classList.add('hidden');
  endToast?.classList.add('hidden');
  if (bestLine) {
    if (cur.practice && dayBest && cur.dayNumber === getDayNumberForDate()) {
      const bestSec = (dayBest.timeMs / 1000).toFixed(1);
      bestLine.textContent = `Your best today: ${bestSec}s · ${dayBest.turns} ${dayBest.turns === 1 ? 'turn' : 'turns'}`;
      bestLine.classList.remove('hidden');
    } else {
      bestLine.classList.add('hidden');
    }
  }
  if (endGrain instanceof HTMLCanvasElement) paintPaperGrain(endGrain);
  boardData = null;
  renderPodium(cur);
  lastCountdownSecond = -1;
  if (!cur.practice) void loadBoard(cur.dayNumber);
  fitEndCard();
}

async function notifyServerStart(): Promise<void> {
  if (!state || state.serverStarted) return;
  state.serverStarted = true;
  try {
    await fetch('/api/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dayNumber: state.dayNumber }),
    });
  } catch {
    // Non-fatal
  }
}

const HOLD_MS = 2000;
const CEREMONY_MS = 1500;
let openRaf = 0;

function setOpen(value: number): void {
  cancelAnimationFrame(openRaf);
  room?.style.setProperty('--open', String(value));
}

/** The vignette opens and the whole room lights up. */
function animateOpen(durationMs: number): void {
  cancelAnimationFrame(openRaf);
  if (prefersReducedMotion) {
    room?.style.setProperty('--open', '1');
    return;
  }
  const t0 = performance.now();
  const step = (now: number): void => {
    const p = Math.min(1, (now - t0) / durationMs);
    room?.style.setProperty('--open', String(1 - (1 - p) ** 3));
    if (p < 1) openRaf = requestAnimationFrame(step);
  };
  openRaf = requestAnimationFrame(step);
}

/** Lock ceremony: shake, lamp flare, vignette opens, then a title card rises. */
function runCeremony(cur: GameState): void {
  animateOpen(1200);
  if (!prefersReducedMotion) {
    room?.classList.add('shake', 'is-flaring');
    swayLamp(room ?? document);
    window.setTimeout(() => room?.classList.remove('shake', 'is-flaring'), 700);
  }
  if (titleCardText) {
    titleCardText.textContent = cur.practice
      ? `Practice · ${cur.silhouette.theme}`
      : `No. ${cur.dayNumber} · ${cur.silhouette.theme}`;
  }
  window.setTimeout(() => {
    if (state === cur && cur.solved) titleCard?.classList.remove('hidden');
  }, 1000);
}

async function handleSolve(cur: GameState): Promise<void> {
  // Freeze everything at the instant of the lock: orientation, time and turns.
  const lockTimeMs = Date.now() - cur.startAtMs;
  cur.lockYawDeg = cur.yawDeg;
  cur.lockPitchDeg = cur.pitchDeg;
  // A drag still in progress when the shadow locks counts as a completed turn.
  if (isDragging && dragMoved) {
    isDragging = false;
    completeDragTurn();
  }
  cur.lockTimeMs = lockTimeMs;
  cur.lockTurns = cur.turns;
  if (timerReadout) timerReadout.textContent = `${(lockTimeMs / 1000).toFixed(1)}s`;
  if (turnsReadout) turnsReadout.textContent = `${cur.turns} turns`;
  viewfinder?.classList.add('is-locked');
  cur.solved = true;
  cur.settling = true;
  cur.velYaw = 0;
  cur.velPitch = 0;
  setLit(true);
  audio.click();
  audio.thunk();
  window.setTimeout(() => audio.chime(), 350);
  runCeremony(cur);
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(40);
  }

  // Ceremony first, then the board stays fully visible for 2s with the shadow sharp and the lamp bright.
  const boardDelay = new Promise((resolve) => setTimeout(resolve, CEREMONY_MS + HOLD_MS));

  if (cur.practice) {
    await boardDelay;
    openEndCard(
      cur,
      cur.silhouette.name,
      cur.lockTimeMs,
      cur.lockTurns,
      cur.usedPeek,
      cur.streakCount,
      { solvedCount: 0, medianTimeMs: null, firstSolver: null },
      [],
      true
    );
    return;
  }

  // The ceremony plays while the POST is in flight; the server validates the
  // lock time itself, so there is no client-side padding anymore.
  await boardDelay;

  try {
    const res = await fetch('/api/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        turns: cur.lockTurns,
        usedPeek: cur.usedPeek,
        timeMs: cur.lockTimeMs,
        dayNumber: cur.dayNumber,
        yawDeg: cur.lockYawDeg,
        pitchDeg: cur.lockPitchDeg,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: SolveResponse = await res.json();
    cur.streakCount = data.streak.count;
    cur.ranked = data.ranked;
    dayBest = {
      ranked: data.ranked,
      timeMs: data.timeMs,
      turns: data.turns,
      usedPeek: data.usedPeek,
      submittedName: null,
    };
    openEndCard(
      cur,
      data.silhouetteName,
      data.timeMs,
      data.turns,
      data.usedPeek,
      data.streak.count,
      data.stats,
      data.topNames,
      false,
      data.newlyUnlocked
    );
  } catch {
    openEndCard(
      cur,
      cur.silhouette.name,
      cur.lockTimeMs,
      cur.lockTurns,
      cur.usedPeek,
      cur.streakCount,
      { solvedCount: 0, medianTimeMs: null, firstSolver: null },
      [],
      false
    );
  }
}

function loadPuzzleState(
  postId: string,
  dayNumber: number,
  streakCount: number,
  alreadySolved: InitResponse['solved'],
  silhouetteName: string | null,
  stats: PuzzleStats,
  topNames: CommunityNameEntry[]
): void {
  const { cycle, silhouette } = getPuzzleForDayNumber(dayNumber);
  const sculpture = generateSculpture(silhouette, cycle);
  const initOri = pickInitialOrientation(sculpture.cubes, silhouette, cycle);

  const cur: GameState = {
    postId,
    dayNumber,
    cycle,
    silhouette,
    targetGrid: parseSilhouetteGrid(silhouette.grid),
    sculpture,
    yawDeg: alreadySolved ? 0 : initOri.yaw,
    pitchDeg: alreadySolved ? 0 : initOri.pitch,
    velYaw: 0,
    velPitch: 0,
    swaying: !alreadySolved && !prefersReducedMotion,
    swayBaseYaw: alreadySolved ? 0 : initOri.yaw,
    swayBasePitch: alreadySolved ? 0 : initOri.pitch,
    swayStartMs: Date.now(),
    hasInteracted: Boolean(alreadySolved),
    turns: alreadySolved?.turns ?? 0,
    usedPeek: alreadySolved?.usedPeek ?? false,
    peekActiveUntilMs: 0,
    startAtMs: Date.now(),
    serverStarted: false,
    solved: Boolean(alreadySolved),
    settling: false,
    practice: false,
    ranked: Boolean(alreadySolved?.ranked),
    lockYawDeg: 0,
    lockPitchDeg: 0,
    lockTimeMs: 0,
    lockTurns: 0,
    streakCount,
    lastShareText: '',
  };
  state = cur;
  dayBest = alreadySolved;

  applyTone(getToneForDayOfWeek(silhouette.dayOfWeek));
  applyEquippedLamp();
  view?.setTone(getToneForDayOfWeek(silhouette.dayOfWeek));
  view?.setSculpture(sculpture);
  viewfinder?.classList.remove('is-locked');
  setLit(Boolean(alreadySolved));
  setEnded(false);
  setOpen(alreadySolved ? 1 : 0);

  if (hudDay) hudDay.textContent = `Day ${dayNumber}`;
  if (gameTitle) gameTitle.textContent = `Finumbra Day ${dayNumber}`;
  if (hudTheme instanceof HTMLElement) setSplitLine(hudTheme, silhouette.theme, sculpture.difficulty.label);
  if (turnsReadout) turnsReadout.textContent = `${cur.turns} turns`;
  peekBtn?.classList.add('hidden');
  archiveController?.close();
  boardController?.close();
  if (alreadySolved || hintConsumed) {
    hintLine?.classList.add('hidden');
  } else {
    hintLine?.classList.remove('hidden');
  }

  if (alreadySolved) {
    openEndCard(
      cur,
      silhouetteName ?? silhouette.name,
      alreadySolved.timeMs,
      alreadySolved.turns,
      alreadySolved.usedPeek,
      streakCount,
      stats,
      topNames,
      Boolean(alreadySolved.submittedName)
    );
  } else {
    void notifyServerStart();
  }
}

async function initGame(requestedDay?: number): Promise<void> {
  showStatus('Lighting the lamp.', '', false);
  try {
    const url = requestedDay ? `/api/init?day=${requestedDay}` : '/api/init';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: InitResponse = await res.json();
    hideStatus();
    equippedLamp = parseLampId(data.equippedLamp);
    loadPuzzleState(
      data.postId,
      data.dayNumber,
      data.streak.count,
      data.solved,
      data.silhouetteName,
      data.stats,
      data.topNames
    );
  } catch (err) {
    console.error(err);
    showStatus('The lamp went out.', 'No signal from the theater. Check your connection.', true);
  }
}

function registerInteraction(addTurn: boolean): void {
  if (!state || state.solved) return;
  if (!state.hasInteracted) {
    state.hasInteracted = true;
    state.swaying = false;
  }
  consumeHint();
  if (addTurn) {
    state.turns += 1;
    if (turnsReadout) turnsReadout.textContent = `${state.turns} turns`;
  }
}

/** A turn is one completed drag gesture or one button press. */
function completeDragTurn(): void {
  dragMoved = false;
  if (!state || state.solved) return;
  state.turns += 1;
  if (turnsReadout) turnsReadout.textContent = `${state.turns} turns`;
}

function stepRotate(dYaw: number, dPitch: number): void {
  if (!state || state.solved) return;
  registerInteraction(true);
  state.yawDeg = normalizeAngleDeg(state.yawDeg + dYaw);
  state.pitchDeg = clamp(state.pitchDeg + dPitch, -80, 80);
  state.velYaw = 0;
  state.velPitch = 0;
}

function setMuteUi(muted: boolean): void {
  if (!muteBtn) return;
  muteBtn.setAttribute('aria-pressed', String(muted));
  muteBtn.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
  muteBtn.innerHTML = `<span class="ico">${iconSvg(muted ? 'sound-off' : 'sound-on')}</span>`;
}

function attachControls(): void {
  // The whole room is the drag surface, so the shadow and the wall can be dragged too.
  const dragSurface = room;
  // Browsers only start audio after a user gesture.
  const unlock = (): void => audio.unlock();
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  muteBtn?.addEventListener('click', () => {
    audio.setMuted(!audio.isMuted());
    setMuteUi(audio.isMuted());
  });

  const picker = createLampPicker({
    onEquipped: (id) => {
      equippedLamp = id;
      applyEquippedLamp();
      motes?.refresh();
      wakeTick();
      resolveFrameRuntime();
    },
  });
  document.getElementById('lamps-btn')?.addEventListener('click', (e) => {
    wakeTick();
    picker.open(e.currentTarget instanceof HTMLElement ? e.currentTarget : null);
  });

  if (dragSurface) {
    dragSurface.addEventListener('pointerdown', (e) => {
      if (!state || state.solved) return;
      isDragging = true;
      dragMoved = false;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      dragSurface.setPointerCapture(e.pointerId);
      if (state.swaying) audio.click(0.5);
      state.swaying = false;
      state.velYaw = 0;
      state.velPitch = 0;
      consumeHint();
    });

    dragSurface.addEventListener('pointermove', (e) => {
      if (!isDragging || !state || state.solved) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      if (!dragMoved && Math.abs(dx) + Math.abs(dy) > 2) {
        // The gesture has started. It counts as a turn when it completes (pointer up).
        dragMoved = true;
        registerInteraction(false);
      }
      const sensitivity = 0.45;
      const dYaw = dx * sensitivity;
      const dPitch = dy * sensitivity;
      state.yawDeg = normalizeAngleDeg(state.yawDeg + dYaw);
      state.pitchDeg = clamp(state.pitchDeg + dPitch, -80, 80);
      state.velYaw = prefersReducedMotion ? 0 : dYaw * 0.6;
      state.velPitch = prefersReducedMotion ? 0 : dPitch * 0.6;
    });

    const endDrag = (): void => {
      isDragging = false;
      if (dragMoved) completeDragTurn();
    };
    dragSurface.addEventListener('pointerup', endDrag);
    dragSurface.addEventListener('pointercancel', endDrag);
  }

  document.getElementById('rot-left')?.addEventListener('click', () => stepRotate(-15, 0));
  document.getElementById('rot-right')?.addEventListener('click', () => stepRotate(15, 0));
  document.getElementById('rot-up')?.addEventListener('click', () => stepRotate(0, -15));
  document.getElementById('rot-down')?.addEventListener('click', () => stepRotate(0, 15));

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'ArrowLeft') stepRotate(-15, 0);
    else if (e.key === 'ArrowRight') stepRotate(15, 0);
    else if (e.key === 'ArrowUp') stepRotate(0, -15);
    else if (e.key === 'ArrowDown') stepRotate(0, 15);
  });

  peekBtn?.addEventListener('click', () => {
    if (!state || state.solved) return;
    state.usedPeek = true;
    state.peekActiveUntilMs = Date.now() + 3000;
  });

  retryBtn?.addEventListener('click', () => void initGame(state?.dayNumber));

  nameForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state || !(nameInput instanceof HTMLInputElement)) return;
    const raw = nameInput.value.trim();
    if (!/^[a-zA-Z ]{1,16}$/.test(raw)) {
      showToast('Letters and spaces only. Sixteen at most.');
      return;
    }
    try {
      const res = await fetch('/api/name', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: raw, dayNumber: state.dayNumber }),
      });
      if (!res.ok) {
        const errBody: { message?: string } = await res.json();
        showToast(errBody.message ?? 'That name did not stick.');
        return;
      }
      const data: NameResponse = await res.json();
      renderNamesList(data.topNames);
      nameInput.value = '';
      revealEndStepTwo();
    } catch {
      showToast('No signal. Try again.');
    }
  });

  nameSkipBtn?.addEventListener('click', () => {
    revealEndStepTwo();
  });

  // Practice: random seed, never touches streak or stats.
  playAgainBtn?.addEventListener('click', () => {
    if (!state) return;
    const randomCycle = Math.floor(Math.random() * 10000) + 100;
    const sculpture = generateSculpture(state.silhouette, randomCycle);
    const initOri = pickInitialOrientation(sculpture.cubes, state.silhouette, randomCycle);
    state.cycle = randomCycle;
    state.sculpture = sculpture;
    state.yawDeg = initOri.yaw;
    state.pitchDeg = initOri.pitch;
    state.velYaw = 0;
    state.velPitch = 0;
    state.swaying = !prefersReducedMotion;
    state.swayBaseYaw = initOri.yaw;
    state.swayBasePitch = initOri.pitch;
    state.swayStartMs = Date.now();
    state.hasInteracted = false;
    state.turns = 0;
    state.usedPeek = false;
    state.peekActiveUntilMs = 0;
    state.startAtMs = Date.now();
    state.solved = false;
    state.settling = false;
    state.practice = true;
    if (turnsReadout) turnsReadout.textContent = '0 turns';
    peekBtn?.classList.add('hidden');
    viewfinder?.classList.remove('is-locked');
    setEnded(false);
    setLit(false);
    setOpen(0);
    view?.setSculpture(sculpture);
  });

  let endToastTimer = 0;
  const showEndToast = (text: string): void => {
    if (!endToast || !endToastText) return;
    endToastText.textContent = text;
    endToast.classList.remove('hidden');
    if (toastGrain instanceof HTMLCanvasElement) paintPaperGrain(toastGrain);
    window.clearTimeout(endToastTimer);
    endToastTimer = window.setTimeout(() => endToast.classList.add('hidden'), 2600);
  };

  const copyResultText = async (): Promise<boolean> => {
    if (!state) return false;
    try {
      await navigator.clipboard.writeText(state.lastShareText);
      return true;
    } catch {
      if (shareFallback instanceof HTMLTextAreaElement) {
        shareFallback.value = state.lastShareText;
        shareFallback.classList.remove('hidden');
        shareFallback.select();
      }
      return false;
    }
  };

  shareBtn?.addEventListener('click', () => {
    void (async () => {
      showEndToast((await copyResultText()) ? 'Copied.' : 'Copy failed. Use the text above.');
    })();
  });

  unlockEquip?.addEventListener('click', () => void equipUnlockedLamp());

  commentsBtn?.addEventListener('click', () => {
    if (!state) return;
    const commentsUrl = `https://www.reddit.com/comments/${state.postId.replace(/^t3_/, '')}`;
    // Comments only navigates; copying is Copy's job (with its own fallback).
    // [VERIFY] navigateTo is typed void with no documented failure mode, so
    // it is unclear whether a failed navigation throws here or fails silently;
    // the toast below only fires on a synchronous throw. Also unverified
    // whether this comments URL (versus navigateToPost) is the right way to
    // open the current post's comments from inside the webview.
    try {
      navigateTo(commentsUrl);
    } catch {
      showEndToast('Open the comments to paste your result.');
    }
  });

  const openArchive = async (opener?: HTMLElement | null): Promise<void> => {
    wakeTick();
    archiveController?.open(opener);
    if (archiveGrain instanceof HTMLCanvasElement) paintPaperGrain(archiveGrain);
    if (!archiveList) return;
    archiveNote?.classList.add('hidden');
    archiveList.innerHTML = '<li class="archive-item">Fetching the back catalogue.</li>';
    try {
      const res = await fetch('/api/archive');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ArchiveResponse = await res.json();
      archiveList.innerHTML = '';
      if (data.days.length === 0) {
        for (let i = 0; i < 3; i += 1) {
          const blank = document.createElement('li');
          blank.className = 'ledger-row ledger-blank';
          blank.setAttribute('aria-hidden', 'true');
          archiveList.appendChild(blank);
        }
        if (archiveNote) {
          archiveNote.textContent = 'No past days yet.';
          archiveNote.classList.add('ledger-note-big');
          archiveNote.classList.remove('hidden');
        }
        return;
      }
      for (const day of data.days) {
        const li = document.createElement('li');
        li.className = 'archive-item';
        const info = document.createElement('span');
        const statusTxt = day.solved && day.timeMs !== null ? `${(day.timeMs / 1000).toFixed(1)}s` : 'Unsolved';
        const topTxt = day.topName ? ` · "${day.topName}"` : '';
        info.textContent = `Day ${day.dayNumber} · ${day.theme} · ${statusTxt}${topTxt}`;
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'btn';
        playBtn.textContent = day.solved ? 'View' : 'Play';
        playBtn.addEventListener('click', () => {
          void initGame(day.dayNumber);
        });
        li.appendChild(info);
        li.appendChild(playBtn);
        archiveList.appendChild(li);
      }
    } catch {
      archiveList.innerHTML = '<li class="archive-item">The archive is dark. Try again later.</li>';
    }
  };

  endArchiveBtn?.addEventListener('click', (e) =>
    void openArchive(e.currentTarget instanceof HTMLElement ? e.currentTarget : null)
  );
  endBoardBtn?.addEventListener('click', (e) =>
    openBoard(e.currentTarget instanceof HTMLElement ? e.currentTarget : null)
  );
  boardCloseBtn?.addEventListener('click', () => boardController?.close());
  tabFastest?.addEventListener('click', () => {
    boardTab = 'fastest';
    renderLedger();
  });
  tabFewest?.addEventListener('click', () => {
    boardTab = 'fewest';
    renderLedger();
  });
  boardRetryBtn?.addEventListener('click', () => {
    if (!state) return;
    boardError = false;
    renderLedger();
    void loadBoard(state.dayNumber);
  });
  archiveCloseBtn?.addEventListener('click', () => archiveController?.close());

  // Wall slips re-plan against the visible room whenever its geometry may move.
  if (room instanceof HTMLElement) {
    new ResizeObserver(() => {
      scheduleFrameResolve();
      scheduleSlipRelayout();
    }).observe(room);
  }
  if (endCard instanceof HTMLElement) {
    new ResizeObserver(() => scheduleSlipRelayout()).observe(endCard);
    endCard.addEventListener('transitionend', () => scheduleSlipRelayout());
  }
  window.addEventListener('resize', scheduleSlipRelayout);
  window.addEventListener('resize', scheduleFrameResolve);
  window.addEventListener('resize', fitEndCard);
  window.addEventListener('resize', wakeTick);
  window.addEventListener('pointerdown', wakeTick, { passive: true });
  window.addEventListener('keydown', wakeTick);
  window.addEventListener('orientationchange', scheduleSlipRelayout);
  void document.fonts.ready.then(() => scheduleSlipRelayout());
}

/** End-card unhide time, so idle mode waits out the entrance animation. */
let endCardShownMs = 0;
/** Last executed frame while idle, for the ~10fps throttle. */
let lastIdleTickMs = 0;
/** Full rate until this time after any wake trigger. */
let wakeUntilMs = 0;
/** Last written per-frame display strings; writes happen only on change. */
let lastTimerText = '';
let lastShadowFilter = '';
let lastGhostFilter = '';

/** Return the loop to full rate for a beat (input, resize, overlay, equip). */
function wakeTick(): void {
  wakeUntilMs = Date.now() + 1000;
}

/**
 * Idle once the puzzle is solved, the settle animation finished, the end card
 * is up and its entrance played out, with no recent wake trigger. The loop
 * keeps running (countdown, motes, breathing) but throttled to ~10fps.
 */
function isIdleTick(nowMs: number): boolean {
  if (!state || !state.solved || state.settling) return false;
  if (!endCard || endCard.classList.contains('hidden')) return false;
  if (nowMs - endCardShownMs < 800) return false;
  if (nowMs < wakeUntilMs) return false;
  return true;
}

function tick(): void {
  requestAnimationFrame(tick);
  if (document.hidden) return;
  if (!state || !view) return;

  const nowMs = Date.now();
  if (isIdleTick(nowMs)) {
    if (nowMs - lastIdleTickMs < 100) return;
    lastIdleTickMs = nowMs;
  }
  motes?.update(performance.now());
  if (appShell?.classList.contains('is-ended')) updateNextLine(nowMs);

  if (!state.solved) {
    if (state.swaying) {
      // Gentle sway around the start orientation, never a full spin. applySway
      // keeps it at least 35 degrees from the solution for every puzzle.
      const sway = swayOffset(nowMs - state.swayStartMs);
      const ori = applySway(state.swayBaseYaw, state.swayBasePitch, sway.dYaw, sway.dPitch);
      state.yawDeg = ori.yaw;
      state.pitchDeg = ori.pitch;
    } else if (!isDragging) {
      state.yawDeg = normalizeAngleDeg(state.yawDeg + state.velYaw);
      state.pitchDeg = clamp(state.pitchDeg + state.velPitch, -80, 80);
      state.velYaw *= 0.9;
      state.velPitch *= 0.9;
    }

    const elapsedSec = (nowMs - state.startAtMs) / 1000;
    const timerText = `${elapsedSec.toFixed(1)}s`;
    if (timerReadout && timerText !== lastTimerText) {
      timerReadout.textContent = timerText;
      lastTimerText = timerText;
    }

    if (elapsedSec >= state.sculpture.difficulty.peekDelaySeconds) {
      peekBtn?.classList.remove('hidden');
    }
  } else if (state.settling) {
    if (prefersReducedMotion) {
      state.yawDeg = 0;
      state.pitchDeg = 0;
      state.settling = false;
    } else {
      state.yawDeg *= 0.82;
      state.pitchDeg *= 0.82;
      if (Math.abs(state.yawDeg) < 0.1 && Math.abs(state.pitchDeg) < 0.1) {
        state.yawDeg = 0;
        state.pitchDeg = 0;
        state.settling = false;
      }
    }
  }

  view.setRotation(state.yawDeg, state.pitchDeg);

  const focus = computeFocusState(
    state.yawDeg,
    state.pitchDeg,
    getEffectiveFocusRadius(
      state.sculpture.difficulty.focusRadiusDeg,
      state.sculpture.difficulty.parSeconds,
      (nowMs - state.startAtMs) / 1000
    )
  );

  // Feedback without a number: shadow blur, brackets and the hum filter.
  // The brackets read the same focus value; nothing here feeds back into it.
  lastFocusT = focus.focus;
  positionViewfinder(focus.focus);
  if (Math.abs(focus.focus - lastAudioFocus) > 0.03) {
    lastAudioFocus = focus.focus;
    audio.setFocus(focus.focus);
  }

  if (shadowCanvas instanceof HTMLCanvasElement) {
    // Ghost copies slide together as the shadow comes into focus (cosmetic, from the same focus value).
    const closeness = Math.sqrt(focus.focus);
    const spread = state.solved || prefersReducedMotion ? 0 : 1 - closeness;
    drawShadow(shadowCanvas, state.sculpture.cubes, state.yawDeg, state.pitchDeg, {
      peekGrid: nowMs < state.peekActiveUntilMs ? state.targetGrid : null,
      ghostCanvas: ghostCanvas instanceof HTMLCanvasElement ? ghostCanvas : null,
      spread,
    });
    // A sharp shadow keeps a 0.6px soft edge, like cut paper.
    const blur = state.solved ? 0.6 : Math.max(0.6, focus.blurPx);
    const shadowFilter = `blur(${blur.toFixed(1)}px)`;
    if (shadowFilter !== lastShadowFilter) {
      shadowCanvas.style.filter = shadowFilter;
      lastShadowFilter = shadowFilter;
    }
    if (ghostCanvas instanceof HTMLCanvasElement) {
      const ghostFilter = `blur(${Math.max(0.6, blur * 0.85).toFixed(1)}px)`;
      if (ghostFilter !== lastGhostFilter) {
        ghostCanvas.style.filter = ghostFilter;
        lastGhostFilter = ghostFilter;
      }
    }
  }
  if (canAttemptLock(state.solved, state.hasInteracted, state.swaying)) {
    // Same value computeSculptureIoU would return: shared cached projection
    // plus the target grid parsed once per puzzle. No per-frame re-parse.
    const iou = computeGridIoU(
      frameMask(state.sculpture.cubes, state.yawDeg, state.pitchDeg),
      state.targetGrid
    );
    if (isSolvedOrientation(focus.distanceDeg, iou)) {
      void handleSolve(state);
    }
  }

  if (sceneCanvas instanceof HTMLCanvasElement && sceneCanvas.clientHeight > 4) view.render();
}

function bootstrap(): void {
  hydrateIcons();
  hydrateStage();
  // Shadow wall-fit standoff, from shared/brackets.ts.
  if (room instanceof HTMLElement) {
    room.style.setProperty('--vf-rest', `${BRACKET_FIT_STANDOFF}px`);
  }
  const motesCanvas = document.getElementById('motes');
  if (motesCanvas instanceof HTMLCanvasElement) {
    motes = createMotes(motesCanvas, document.getElementById('lamp'), prefersReducedMotion);
  }
  if (wallGrain instanceof HTMLCanvasElement && wallPanel) {
    new ResizeObserver(() => paintPaperGrain(wallGrain)).observe(wallPanel);
  }
  const observeGrain = (host: HTMLElement | null, canvas: HTMLElement | null): void => {
    if (!host || !(canvas instanceof HTMLCanvasElement)) return;
    new ResizeObserver(() => {
      if (!canvas.closest('.hidden')) paintPaperGrain(canvas);
    }).observe(host);
  };
  observeGrain(endCard instanceof HTMLElement ? endCard : null, endGrain);
  observeGrain(boardModal instanceof HTMLElement ? boardModal : null, boardGrain);
  observeGrain(archiveModal instanceof HTMLElement ? archiveModal : null, archiveGrain);
  observeGrain(endToast instanceof HTMLElement ? endToast : null, toastGrain);
  if (sceneCanvas instanceof HTMLCanvasElement) {
    view = createSculptureView(sceneCanvas);
  }
  if (!view) {
    showStatus('No WebGL, no shadow.', 'This browser cannot light the scene.', false);
    return;
  }
  attachControls();
  void initGame();
  requestAnimationFrame(tick);
}

bootstrap();
