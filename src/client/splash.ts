import { requestExpandedMode } from '@devvit/web/client';
import type { InitResponse } from '../shared/api';
import { formatHms, msUntilNextUtcDay } from '../shared/clock';
import { LAMPS, parseLampId, type LampId } from '../shared/lamps';
import { BASE_SPLASH_PITCH_DEG, parallaxTarget, splashPitch } from '../shared/parallax';
import { applySway, swayOffset } from '../shared/sway';
import { pickInitialOrientation } from '../shared/projection';
import { generateSculpture, type Sculpture } from '../shared/sculpture';
import { getDayNumberForDate, getPuzzleForDayNumber } from '../shared/silhouette';
import { createAudio } from './audio';
import './common.css';
import { createCord } from './cord';
import { applyCordClearance } from './cordClearance';
import { hydrateIcons } from './icons';
import { createLampPicker } from './picker';
import { createSculptureView, type SculptureView } from './scene';
import { applyLampToRoom, createMotes, type Motes } from './stage';
import { applyTone, getToneForDayOfWeek, prefersReducedMotion } from './theme';
import { drawShadow, paintPaperGrain } from './wall';

const stampDay = document.getElementById('stamp-day');
const stampStreak = document.getElementById('stamp-streak');
const playBtn = document.getElementById('play-button');
const replayBtn = document.getElementById('replay-btn');
const nextPanel = document.getElementById('next-panel');
const cdSmall = document.getElementById('cd-small');
const pullCord = document.getElementById('pull-cord');
const cordMoving = document.getElementById('cord-moving');
const room = document.getElementById('room');
const wall = document.getElementById('wall-panel');
const grain = document.getElementById('wall-grain');
const pageGrain = document.getElementById('page-grain');
const sceneCanvas = document.getElementById('scene-canvas');
const shadowCanvas = document.getElementById('shadow-canvas');
const ghostCanvas = document.getElementById('ghost-canvas');

let view: SculptureView | null = null;
let sculpture: Sculpture | null = null;
let baseYaw = 0;
let shownDay = 0;
let swayStartMs = 0;
let motes: Motes | null = null;

// Today's state, from /api/init.
let solvedToday = false;
let streakAlive = 0;
let equippedLamp: LampId = 'enamel';

/** Camera distance for the splash scene view (createSculptureView below). */
const SPLASH_DISTANCE = 32;

let cordRaf = 0;

/** Coalesced pull-cord clearance for resize bursts and lamp swaps. */
function scheduleCordClearance(): void {
  if (cordRaf) return;
  cordRaf = window.requestAnimationFrame(() => {
    cordRaf = 0;
    if (!(room instanceof HTMLElement)) return;
    applyCordClearance({
      room,
      cordButton: pullCord instanceof HTMLElement ? pullCord : null,
      moving: cordMoving instanceof SVGElement ? cordMoving : null,
      sculptGroup: room.querySelector<HTMLElement>('.sculpt-group'),
      lampId: equippedLamp,
      cubes: sculpture?.cubes ?? null,
      distance: SPLASH_DISTANCE,
    });
  });
}

/** Renders the equipped lamp and its light into the room. */
function applyEquippedLamp(): void {
  if (room instanceof HTMLElement) applyLampToRoom(room, equippedLamp);
  audio.setClickTimbre(LAMPS[equippedLamp].clickTimbre);
}

/** Builds the post's sculpture from the same shared code the game uses. */
function showDay(dayNumber: number): void {
  if (dayNumber === shownDay) return;
  shownDay = dayNumber;
  const { cycle, silhouette } = getPuzzleForDayNumber(dayNumber);
  sculpture = generateSculpture(silhouette, cycle);
  baseYaw = pickInitialOrientation(sculpture.cubes, silhouette, cycle).yaw;
  const tone = getToneForDayOfWeek(silhouette.dayOfWeek);
  applyTone(tone);
  view?.setTone(tone);
  view?.setSculpture(sculpture);
  scheduleCordClearance();
  if (stampDay) stampDay.textContent = `Day ${dayNumber} · ${silhouette.theme}`;
}

function openGame(e: MouseEvent): void {
  void requestExpandedMode(e, 'game');
}

playBtn?.addEventListener('click', openGame);
replayBtn?.addEventListener('click', openGame);

const picker = createLampPicker({
  onEquipped: (id) => {
    equippedLamp = id;
    applyEquippedLamp();
    motes?.refresh();
    scheduleCordClearance();
  },
});
document.getElementById('lamps-btn')?.addEventListener('click', (e) => {
  picker.open(e.currentTarget instanceof HTMLElement ? e.currentTarget : null);
});

// ---------------------------------------------------------------------------
// Pull cord. A real button (keyboard: Enter and Space, label in the HTML).
// ---------------------------------------------------------------------------

/**
 * Audio is created here, on the first pull, because browsers only allow sound after a user
 * gesture. Before this round the splash never created an audio context at all, which is why
 * it was silent. [VERIFY] Whether an inline post's webview allows audio at all: every call
 * is wrapped so it fails silently and never throws.
 */
const audio = createAudio({ hum: false });

/** Flare and flicker length before the game opens. Must stay under 400 ms. */
const CORD_EFFECT_MS = 340;
let pulled = false;

const cord = pullCord
  ? createCord(pullCord, cordMoving instanceof SVGElement ? cordMoving : null, prefersReducedMotion, (e) => {
  if (pulled) return;
  pulled = true;
  try {
    audio.unlock();
    audio.pull();
  } catch {
    // No audio in this webview. The cord still works.
  }
  if (prefersReducedMotion) {
    openGame(e);
    return;
  }
  room?.classList.add('is-flaring', 'is-flickering');
  // [VERIFY] A delayed requestExpandedMode with the original (trusted) click event. If the host
  // rejects the delay, set CORD_EFFECT_MS to 0 or remove the cord. The Play button always works.
  window.setTimeout(() => openGame(e), CORD_EFFECT_MS);
  // If the host ignores the request, clear the effect and let the cord work again.
  window.setTimeout(() => {
    pulled = false;
    room?.classList.remove('is-flaring', 'is-flickering');
  }, 1500);
  })
  : null;

// ---------------------------------------------------------------------------
// Today's state and the live countdown.
// ---------------------------------------------------------------------------

function applyState(): void {
  playBtn?.classList.toggle('hidden', solvedToday);
  cdSmall?.classList.toggle('hidden', solvedToday);
  nextPanel?.classList.toggle('hidden', !solvedToday);
  replayBtn?.classList.toggle('hidden', !solvedToday);
  if (stampStreak) {
    stampStreak.classList.toggle('hidden', streakAlive <= 0);
    stampStreak.textContent = `Streak ${streakAlive}`;
  }
}

async function reconcileWithServer(): Promise<void> {
  try {
    const res = await fetch('/api/init');
    if (!res.ok) return;
    const data: InitResponse = await res.json();
    showDay(data.dayNumber);
    const today = getDayNumberForDate();
    // streak.lastDay is the UTC day number of the last solve of that day's own puzzle, so it equals
    // today only when today's puzzle is solved, whichever post this is. data.solved covers the
    // case where this post is today's puzzle.
    solvedToday = data.streak.lastDay === today || (data.dayNumber === today && data.solved !== null);
    // Show the streak only while it is alive: solved today or yesterday.
    streakAlive = data.streak.count > 0 && data.streak.lastDay >= today - 1 ? data.streak.count : 0;
    equippedLamp = parseLampId(data.equippedLamp);
    applyEquippedLamp();
    motes?.refresh();
    scheduleCordClearance();
    applyState();
  } catch {
    // Keep the locally computed day and the default state if offline.
  }
}

let lastCountdownSecond = -1;
let lastUtcDay = getDayNumberForDate();

/** Once a second, from the existing frame loop. No timer of its own. */
function updateCountdown(nowMs: number): void {
  const second = Math.floor(nowMs / 1000);
  if (second === lastCountdownSecond) return;
  lastCountdownSecond = second;
  const now = new Date(nowMs);
  const text = formatHms(msUntilNextUtcDay(now));
  document.querySelectorAll('[data-cd]').forEach((el) => {
    el.textContent = text;
  });
  // The UTC day turned over while the page was open: refresh today's state.
  const day = getDayNumberForDate(now);
  if (day !== lastUtcDay) {
    lastUtcDay = day;
    solvedToday = false;
    applyState();
    void reconcileWithServer();
  }
}

// ---------------------------------------------------------------------------
// Parallax. A mouse steers the sculpture within 8 degrees. Touch devices get a slow automatic
// drift of the same amplitude, on top of the shared sway. No touch-action, no drag capture,
// no gyroscope: feed scrolling is never blocked.
// ---------------------------------------------------------------------------

const hasHoverMouse =
  typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
let cursorX = 0;
let cursorY = 0;
let cursorSeen = false;
let offYaw = 0;
let offPitch = 0;
let lastParallaxMs = 0;

window.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse') return;
    cursorSeen = true;
    cursorX = Math.max(-1, Math.min(1, (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1));
    cursorY = Math.max(-1, Math.min(1, (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1));
  },
  { passive: true }
);
document.documentElement.addEventListener('pointerleave', () => {
  cursorSeen = false;
});

function stepParallax(nowMs: number): void {
  const dt = lastParallaxMs === 0 ? 0.033 : Math.min(0.1, (nowMs - lastParallaxMs) / 1000);
  lastParallaxMs = nowMs;
  const [ty, tp] = parallaxTarget({
    reduced: prefersReducedMotion,
    hoverMouse: hasHoverMouse,
    cursorSeen,
    cursorX,
    cursorY,
    timeMs: nowMs,
  });
  const k = 1 - Math.exp(-dt * 5);
  offYaw += (ty - offYaw) * k;
  offPitch += (tp - offPitch) * k;
}

// ---------------------------------------------------------------------------
// Frame loop (about 30 fps).
// ---------------------------------------------------------------------------

let lastFrameMs = 0;
/** False while the room scrolls out of view; the countdown still ticks. */
let roomVisible = true;
function frame(nowMs: number): void {
  requestAnimationFrame(frame);
  updateCountdown(Date.now());
  if (document.hidden || !roomVisible) return;
  if (!sculpture) return;
  // About 30 fps is plenty for a slow turn and spares the feed's battery.
  if (nowMs - lastFrameMs < 33) return;
  lastFrameMs = nowMs;
  stepParallax(nowMs);
  // Gentle sway around the start orientation, never a full spin. Combined with
  // the parallax offset, applySway keeps it at least 35 degrees from the solution.
  const sway = prefersReducedMotion ? { dYaw: 0, dPitch: 0 } : swayOffset(nowMs - swayStartMs);
  const ori = applySway(
    baseYaw,
    BASE_SPLASH_PITCH_DEG,
    sway.dYaw + offYaw,
    sway.dPitch + offPitch
  );
  const yawEff = ori.yaw;
  // Never closer to the solution (pitch 0) than the splash ever showed.
  const pitchEff = splashPitch(ori.pitch - BASE_SPLASH_PITCH_DEG);
  motes?.update(nowMs);
  view?.setRotation(yawEff, pitchEff);
  view?.render();
  if (shadowCanvas instanceof HTMLCanvasElement) {
    drawShadow(shadowCanvas, sculpture.cubes, yawEff, pitchEff, {
      peekGrid: null,
      ghostCanvas: ghostCanvas instanceof HTMLCanvasElement ? ghostCanvas : null,
      // Ghosts stay apart on the splash: the answer is for the game.
      spread: prefersReducedMotion ? 0 : 0.7,
    });
  }
}

function boot(): void {
  hydrateIcons();
  // Default enamel until init data arrives.
  applyEquippedLamp();
  document.querySelectorAll<HTMLElement>('[data-plinth]').forEach((el) => {
    if (el.childElementCount === 0) void import('./stage').then(({ plinthSvg }) => { el.innerHTML = plinthSvg(); });
  });
  document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    const name = el.dataset['icon'];
    if (name && el.childElementCount === 0) void import('./icons').then(({ iconSvg }) => { el.innerHTML = iconSvg(name); });
  });
  const motesCanvas = document.getElementById('motes');
  if (motesCanvas instanceof HTMLCanvasElement) {
    motes = createMotes(motesCanvas, document.getElementById('lamp'), prefersReducedMotion);
  }
  if (room instanceof HTMLElement) {
    new IntersectionObserver(
      (entries) => {
        roomVisible = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0 }
    ).observe(room);
    new ResizeObserver(() => scheduleCordClearance()).observe(room);
  }
  if (grain instanceof HTMLCanvasElement && wall) {
    new ResizeObserver(() => paintPaperGrain(grain)).observe(wall);
  }
  if (pageGrain instanceof HTMLCanvasElement) {
    new ResizeObserver(() => paintPaperGrain(pageGrain)).observe(document.body);
  }
  if (sceneCanvas instanceof HTMLCanvasElement) {
    view = createSculptureView(sceneCanvas, SPLASH_DISTANCE);
    if (!view) sceneCanvas.classList.add('hidden');
  }
  showDay(getDayNumberForDate());
  applyState();
  updateCountdown(Date.now());
  swayStartMs = performance.now();
  requestAnimationFrame(frame);
  // One small nudge as the lamp switches on, so the cord is discovered. Once only.
  cord?.nudge();
  void reconcileWithServer();
}

boot();
