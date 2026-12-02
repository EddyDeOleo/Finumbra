import * as THREE from 'three';
import { navigateTo, showToast } from '@devvit/web/client';
import type {
  ArchiveResponse,
  CommunityNameEntry,
  InitResponse,
  NameResponse,
  PuzzleStats,
  SolveResponse,
} from '../shared/api';
import { computeStars, getEffectiveFocusRadius } from '../shared/difficulty';
import { clamp, computeFocusState, isSolvedOrientation, normalizeAngleDeg } from '../shared/focus';
import {
  computeSculptureIoU,
  DEG_TO_RAD,
  pickInitialOrientation,
  projectSculptureToGrid,
} from '../shared/projection';
import { generateSculpture, type Sculpture } from '../shared/sculpture';
import {
  getPuzzleForDayNumber,
  GRID_SIZE,
  parseSilhouetteGrid,
  type SilhouetteDef,
} from '../shared/silhouette';

// DOM refs
const hudDay = document.getElementById('hud-day');
const hudTheme = document.getElementById('hud-theme');
const focusRing = document.getElementById('focus-ring');
const peekBtn = document.getElementById('peek-btn');
const hintLine = document.getElementById('hint-line');
const timerReadout = document.getElementById('timer-readout');
const turnsReadout = document.getElementById('turns-readout');

const shadowCanvas = document.getElementById('shadow-canvas');
const sceneCanvas = document.getElementById('scene-canvas');

const statusModal = document.getElementById('status-modal');
const statusTitle = document.getElementById('status-title');
const statusMessage = document.getElementById('status-message');
const retryBtn = document.getElementById('retry-btn');

const endModal = document.getElementById('end-modal');
const endName = document.getElementById('end-name');
const endTime = document.getElementById('end-time');
const endTurns = document.getElementById('end-turns');
const endPeek = document.getElementById('end-peek');
const endStars = document.getElementById('end-stars');
const endStreak = document.getElementById('end-streak');
const endCommunityStats = document.getElementById('end-community-stats');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const nameSkipBtn = document.getElementById('name-skip');
const namesList = document.getElementById('names-list');
const shareFallback = document.getElementById('share-fallback');
const shareBtn = document.getElementById('share-btn');
const playAgainBtn = document.getElementById('play-again-btn');
const commentsBtn = document.getElementById('comments-btn');
const endArchiveBtn = document.getElementById('end-archive-btn');

const archiveModal = document.getElementById('archive-modal');
const archiveCloseBtn = document.getElementById('archive-close-btn');
const archiveList = document.getElementById('archive-list');

type GameState = {
  postId: string;
  dayNumber: number;
  cycle: number;
  silhouette: SilhouetteDef;
  sculpture: Sculpture;
  yawDeg: number;
  pitchDeg: number;
  velYaw: number;
  velPitch: number;
  autoRotate: boolean;
  hasInteracted: boolean;
  turns: number;
  usedPeek: boolean;
  peekActiveUntilMs: number;
  startAtMs: number;
  serverStarted: boolean;
  solved: boolean;
  settling: boolean;
  practice: boolean;
  streakCount: number;
  lastShareText: string;
};

let state: GameState | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let keyLight: THREE.DirectionalLight | null = null;
let sculptureGroup: THREE.Group | null = null;
let resizeObserver: ResizeObserver | null = null;
let isDragging = false;
let lastPointerX = 0;
let lastPointerY = 0;
let dragMoved = false;

function showStatus(title: string, message: string, allowRetry: boolean): void {
  if (statusTitle) statusTitle.textContent = title;
  if (statusMessage) statusMessage.textContent = message;
  retryBtn?.classList.toggle('hidden', !allowRetry);
  statusModal?.classList.remove('hidden');
}

function hideStatus(): void {
  statusModal?.classList.add('hidden');
}

function createToonGradientMap(): THREE.DataTexture {
  const colors = new Uint8Array([110, 185, 255]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function initThreeScene(): boolean {
  if (!(sceneCanvas instanceof HTMLCanvasElement)) return false;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas: sceneCanvas,
      antialias: true,
      alpha: true,
    });
  } catch {
    return false;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  camera.position.set(0, 0, 34);

  const ambient = new THREE.AmbientLight(0xfff5e0, 0.65);
  scene.add(ambient);

  keyLight = new THREE.DirectionalLight(0xf2b441, 1.35);
  keyLight.position.set(8, 12, 18);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x2b2030, 0.35);
  rimLight.position.set(-10, -8, -10);
  scene.add(rimLight);

  sculptureGroup = new THREE.Group();
  sculptureGroup.rotation.order = 'YXZ';
  scene.add(sculptureGroup);

  const resize = (): void => {
    if (!renderer || !camera || !sceneCanvas) return;
    const rect = sceneCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  resize();
  resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(sceneCanvas);

  return true;
}

function buildSculptureMeshes(sculpture: Sculpture): void {
  if (!sculptureGroup) return;
  while (sculptureGroup.children.length > 0) {
    const child = sculptureGroup.children[0];
    if (!child) break;
    sculptureGroup.remove(child);
    if (child instanceof THREE.InstancedMesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  }

  const count = sculpture.cubes.length;
  const boxGeo = new THREE.BoxGeometry(0.96, 0.96, 0.96);
  const bodyMat = new THREE.MeshToonMaterial({
    color: 0xf1e7d3,
    gradientMap: createToonGradientMap(),
  });
  const bodyMesh = new THREE.InstancedMesh(boxGeo, bodyMat, count);

  const outlineGeo = new THREE.BoxGeometry(1.04, 1.04, 1.04);
  const outlineMat = new THREE.MeshBasicMaterial({
    color: 0x1c1a17,
    side: THREE.BackSide,
  });
  const outlineMesh = new THREE.InstancedMesh(outlineGeo, outlineMat, count);

  const dummy = new THREE.Object3D();
  sculpture.cubes.forEach((c, idx) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.updateMatrix();
    bodyMesh.setMatrixAt(idx, dummy.matrix);
    outlineMesh.setMatrixAt(idx, dummy.matrix);
  });

  bodyMesh.instanceMatrix.needsUpdate = true;
  outlineMesh.instanceMatrix.needsUpdate = true;

  sculptureGroup.add(bodyMesh);
  sculptureGroup.add(outlineMesh);
}

function drawShadowCanvas(cur: GameState, blurPx: number, nowMs: number): void {
  if (!(shadowCanvas instanceof HTMLCanvasElement)) return;
  const ctx = shadowCanvas.getContext('2d');
  if (!ctx) return;

  const size = shadowCanvas.width;
  const cellPx = size / GRID_SIZE;
  ctx.clearRect(0, 0, size, size);

  // Subtle paper wall light pool
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.55);
  grad.addColorStop(0, 'rgba(242, 180, 65, 0.35)');
  grad.addColorStop(1, 'rgba(242, 180, 65, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const projected = projectSculptureToGrid(cur.sculpture.cubes, cur.yawDeg, cur.pitchDeg);
  ctx.fillStyle = '#2B2030';
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      if (projected[y * GRID_SIZE + x] === 1) {
        ctx.fillRect(x * cellPx, y * cellPx, cellPx + 0.5, cellPx + 0.5);
      }
    }
  }

  // Peek silhouette outline
  if (nowMs < cur.peekActiveUntilMs) {
    const target = parseSilhouetteGrid(cur.silhouette.grid);
    ctx.strokeStyle = '#D8472A';
    ctx.lineWidth = 2;
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        if (target[y * GRID_SIZE + x] === 1) {
          ctx.strokeRect(x * cellPx + 1, y * cellPx + 1, cellPx - 2, cellPx - 2);
        }
      }
    }
  }

  shadowCanvas.style.filter = `blur(${blurPx.toFixed(1)}px)`;
}

function renderNamesList(names: CommunityNameEntry[]): void {
  if (!namesList) return;
  namesList.innerHTML = '';
  if (names.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'No names yet. Be the first to say what you see.';
    namesList.appendChild(li);
    return;
  }
  for (const entry of names.slice(0, 6)) {
    const li = document.createElement('li');
    const nameSpan = document.createElement('span');
    nameSpan.textContent = entry.name;
    const countSpan = document.createElement('span');
    countSpan.textContent = String(entry.count);
    li.appendChild(nameSpan);
    li.appendChild(countSpan);
    namesList.appendChild(li);
  }
}

function formatStatsLine(stats: PuzzleStats): string {
  if (stats.solvedCount === 0) {
    return 'First lamp lit today.';
  }
  const med = stats.medianTimeMs !== null ? `${(stats.medianTimeMs / 1000).toFixed(1)}s median` : '';
  const first = stats.firstSolver ? ` · First: u/${stats.firstSolver}` : '';
  return `${stats.solvedCount} solved${med ? ` · ${med}` : ''}${first}`;
}

function formatSilhouetteBlocks(grid: readonly string[]): string {
  return grid.map((row) => row.replaceAll('#', '█').replaceAll('.', '░')).join('\n');
}

function formatStars(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
}

function revealEndStepTwo(): void {
  endName?.classList.remove('hidden');
  namesList?.classList.remove('hidden');
  nameForm?.classList.add('hidden');
}

function openEndCard(
  cur: GameState,
  silhouetteName: string,
  timeMs: number,
  turns: number,
  usedPeek: boolean,
  streakCount: number,
  stats: PuzzleStats,
  topNames: CommunityNameEntry[],
  alreadyNamed: boolean
): void {
  const sec = (timeMs / 1000).toFixed(1);
  const stars = computeStars(timeMs, cur.sculpture.difficulty.parSeconds, usedPeek);
  const starStr = formatStars(stars);

  if (endName) endName.textContent = silhouetteName;
  if (endTime) endTime.textContent = `Time: ${sec}s`;
  if (endTurns) endTurns.textContent = `Turns: ${turns}`;
  if (endPeek) endPeek.textContent = `Peek: ${usedPeek ? 'Yes' : 'No'}`;
  if (endStars) endStars.textContent = `Stars: ${starStr}`;
  if (endStreak) endStreak.textContent = cur.practice ? 'Practice mode' : `Streak: ${streakCount}`;
  if (endCommunityStats) {
    endCommunityStats.textContent = cur.practice ? 'Practice round (stats not recorded).' : formatStatsLine(stats);
  }
  renderNamesList(topNames);

  if (alreadyNamed || cur.practice) {
    revealEndStepTwo();
  } else {
    endName?.classList.add('hidden');
    namesList?.classList.add('hidden');
    nameForm?.classList.remove('hidden');
  }

  const header = `Finumbra ${cur.practice ? 'Practice' : `Day ${cur.dayNumber}`} · ${sec}s · ${starStr}`;
  cur.lastShareText = `${header}\n${formatSilhouetteBlocks(cur.silhouette.grid)}`;
  shareFallback?.classList.add('hidden');
  endModal?.classList.remove('hidden');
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

async function handleSolve(cur: GameState): Promise<void> {
  cur.solved = true;
  cur.settling = true;
  cur.velYaw = 0;
  cur.velPitch = 0;
  if (keyLight) keyLight.intensity = 2.1;
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(40);
  }

  // Keep the board fully visible for 2s with sharp shadow and bright lamp
  const boardDelay = new Promise((resolve) => setTimeout(resolve, 2000));

  if (cur.practice) {
    await boardDelay;
    openEndCard(
      cur,
      cur.silhouette.name,
      Date.now() - cur.startAtMs,
      cur.turns,
      cur.usedPeek,
      cur.streakCount,
      { solvedCount: 0, medianTimeMs: null, firstSolver: null },
      [],
      true
    );
    return;
  }

  // Ensure at least 3s elapsed for server anti-cheat check
  const elapsed = Date.now() - cur.startAtMs;
  if (elapsed < 3100) {
    await new Promise((resolve) => setTimeout(resolve, 3100 - elapsed));
  } else {
    await boardDelay;
  }

  try {
    const res = await fetch('/api/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        turns: cur.turns,
        usedPeek: cur.usedPeek,
        dayNumber: cur.dayNumber,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: SolveResponse = await res.json();
    cur.streakCount = data.streak.count;
    openEndCard(
      cur,
      data.silhouetteName,
      data.timeMs,
      data.turns,
      data.usedPeek,
      data.streak.count,
      data.stats,
      data.topNames,
      false
    );
  } catch {
    openEndCard(
      cur,
      cur.silhouette.name,
      Date.now() - cur.startAtMs,
      cur.turns,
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
    sculpture,
    yawDeg: alreadySolved ? 0 : initOri.yaw,
    pitchDeg: alreadySolved ? 0 : initOri.pitch,
    velYaw: 0,
    velPitch: 0,
    autoRotate: !alreadySolved,
    hasInteracted: Boolean(alreadySolved),
    turns: alreadySolved?.turns ?? 0,
    usedPeek: alreadySolved?.usedPeek ?? false,
    peekActiveUntilMs: 0,
    startAtMs: Date.now(),
    serverStarted: false,
    solved: Boolean(alreadySolved),
    settling: false,
    practice: false,
    streakCount,
    lastShareText: '',
  };
  state = cur;
  if (keyLight) keyLight.intensity = alreadySolved ? 2.1 : 1.35;

  if (hudDay) hudDay.textContent = `Day ${dayNumber}`;
  if (hudTheme) hudTheme.textContent = `${silhouette.theme} · ${sculpture.difficulty.label}`;
  if (turnsReadout) turnsReadout.textContent = `${cur.turns} turns`;
  peekBtn?.classList.add('hidden');
  endModal?.classList.add('hidden');
  archiveModal?.classList.add('hidden');

  buildSculptureMeshes(sculpture);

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
  showStatus('Lighting the lamp...', '', false);
  try {
    const url = requestedDay ? `/api/init?day=${requestedDay}` : '/api/init';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: InitResponse = await res.json();
    hideStatus();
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
    showStatus('Connection lost', 'Could not reach the theater. Check your connection.', true);
  }
}

function registerInteraction(addTurn: boolean): void {
  if (!state || state.solved) return;
  if (!state.hasInteracted) {
    state.hasInteracted = true;
    state.autoRotate = false;
    hintLine?.classList.add('hidden');
  }
  if (addTurn) {
    state.turns += 1;
    if (turnsReadout) turnsReadout.textContent = `${state.turns} turns`;
  }
}

function stepRotate(dYaw: number, dPitch: number): void {
  if (!state || state.solved) return;
  registerInteraction(true);
  state.yawDeg = normalizeAngleDeg(state.yawDeg + dYaw);
  state.pitchDeg = clamp(state.pitchDeg + dPitch, -80, 80);
  state.velYaw = 0;
  state.velPitch = 0;
}

function attachControls(): void {
  if (sceneCanvas instanceof HTMLCanvasElement) {
    sceneCanvas.addEventListener('pointerdown', (e) => {
      if (!state || state.solved) return;
      isDragging = true;
      dragMoved = false;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      sceneCanvas.setPointerCapture(e.pointerId);
      state.autoRotate = false;
      state.velYaw = 0;
      state.velPitch = 0;
    });

    sceneCanvas.addEventListener('pointermove', (e) => {
      if (!isDragging || !state || state.solved) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      if (!dragMoved && Math.abs(dx) + Math.abs(dy) > 2) {
        dragMoved = true;
        registerInteraction(true);
      }
      const sensitivity = 0.45;
      const dYaw = dx * sensitivity;
      const dPitch = dy * sensitivity;
      state.yawDeg = normalizeAngleDeg(state.yawDeg + dYaw);
      state.pitchDeg = clamp(state.pitchDeg + dPitch, -80, 80);
      state.velYaw = dYaw * 0.6;
      state.velPitch = dPitch * 0.6;
    });

    const endDrag = (): void => {
      isDragging = false;
    };
    sceneCanvas.addEventListener('pointerup', endDrag);
    sceneCanvas.addEventListener('pointercancel', endDrag);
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
      showToast('Use 1 to 16 letters and spaces only.');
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
        showToast(errBody.message ?? 'Could not save name.');
        return;
      }
      const data: NameResponse = await res.json();
      renderNamesList(data.topNames);
      nameInput.value = '';
      revealEndStepTwo();
      showToast('Name recorded.');
    } catch {
      showToast('Network error saving name.');
    }
  });

  nameSkipBtn?.addEventListener('click', () => {
    revealEndStepTwo();
  });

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
    state.autoRotate = true;
    state.hasInteracted = false;
    state.turns = 0;
    state.usedPeek = false;
    state.peekActiveUntilMs = 0;
    state.startAtMs = Date.now();
    state.solved = false;
    state.settling = false;
    state.practice = true;
    if (keyLight) keyLight.intensity = 1.35;
    if (turnsReadout) turnsReadout.textContent = '0 turns';
    hintLine?.classList.remove('hidden');
    peekBtn?.classList.add('hidden');
    endModal?.classList.add('hidden');
    buildSculptureMeshes(sculpture);
  });

  shareBtn?.addEventListener('click', async () => {
    if (!state) return;
    try {
      await navigator.clipboard.writeText(state.lastShareText);
      showToast('Result copied.');
    } catch {
      if (shareFallback instanceof HTMLTextAreaElement) {
        shareFallback.value = state.lastShareText;
        shareFallback.classList.remove('hidden');
        shareFallback.select();
      }
    }
  });

  commentsBtn?.addEventListener('click', () => {
    if (!state) return;
    navigateTo(`https://www.reddit.com/comments/${state.postId.replace(/^t3_/, '')}`);
  });

  const openArchive = async (): Promise<void> => {
    archiveModal?.classList.remove('hidden');
    if (!archiveList) return;
    archiveList.innerHTML = '<li>Loading archive...</li>';
    try {
      const res = await fetch('/api/archive');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ArchiveResponse = await res.json();
      archiveList.innerHTML = '';
      for (const day of data.days) {
        const li = document.createElement('li');
        li.className = 'archive-item';
        const info = document.createElement('span');
        const statusTxt = day.solved && day.timeMs !== null ? `${(day.timeMs / 1000).toFixed(1)}s` : 'Unsolved';
        const topTxt = day.topName ? ` · "${day.topName}"` : '';
        info.textContent = `Day ${day.dayNumber} · ${day.theme} · ${statusTxt}${topTxt}`;
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'btn-secondary';
        playBtn.textContent = day.solved ? 'View' : 'Play';
        playBtn.addEventListener('click', () => {
          void initGame(day.dayNumber);
        });
        li.appendChild(info);
        li.appendChild(playBtn);
        archiveList.appendChild(li);
      }
    } catch {
      archiveList.innerHTML = '<li>Could not load archive.</li>';
    }
  };

  endArchiveBtn?.addEventListener('click', () => void openArchive());
  archiveCloseBtn?.addEventListener('click', () => archiveModal?.classList.add('hidden'));
}

function tick(): void {
  requestAnimationFrame(tick);
  if (!state || !renderer || !scene || !camera || !sculptureGroup) return;

  const nowMs = Date.now();

  if (!state.solved) {
    if (state.autoRotate) {
      state.yawDeg = normalizeAngleDeg(state.yawDeg + 0.35);
    } else if (!isDragging) {
      state.yawDeg = normalizeAngleDeg(state.yawDeg + state.velYaw);
      state.pitchDeg = clamp(state.pitchDeg + state.velPitch, -80, 80);
      state.velYaw *= 0.9;
      state.velPitch *= 0.9;
    }

    const elapsedSec = (nowMs - state.startAtMs) / 1000;
    if (timerReadout) timerReadout.textContent = `${elapsedSec.toFixed(1)}s`;

    if (elapsedSec >= state.sculpture.difficulty.peekDelaySeconds) {
      peekBtn?.classList.remove('hidden');
    }
  } else if (state.settling) {
    state.yawDeg *= 0.82;
    state.pitchDeg *= 0.82;
    if (Math.abs(state.yawDeg) < 0.1 && Math.abs(state.pitchDeg) < 0.1) {
      state.yawDeg = 0;
      state.pitchDeg = 0;
      state.settling = false;
    }
  }

  sculptureGroup.rotation.y = state.yawDeg * DEG_TO_RAD;
  sculptureGroup.rotation.x = state.pitchDeg * DEG_TO_RAD;

  const focus = computeFocusState(
    state.yawDeg,
    state.pitchDeg,
    getEffectiveFocusRadius(
      state.sculpture.difficulty.focusRadiusDeg,
      state.sculpture.difficulty.parSeconds,
      (nowMs - state.startAtMs) / 1000
    )
  );

  const pct = Math.round(focus.focus * 100);
  focusRing?.style.setProperty('--focus-pct', `${pct}%`);

  drawShadowCanvas(state, state.solved ? 0 : focus.blurPx, nowMs);

  if (!state.solved && state.hasInteracted && state.turns > 0) {
    const iou = computeSculptureIoU(
      state.sculpture.cubes,
      state.silhouette,
      state.yawDeg,
      state.pitchDeg
    );
    if (isSolvedOrientation(focus.distanceDeg, iou)) {
      void handleSolve(state);
    }
  }

  renderer.render(scene, camera);
}

function bootstrap(): void {
  if (!initThreeScene()) {
    showStatus('WebGL unavailable', 'Finumbra needs WebGL to light the sculpture.', false);
    return;
  }
  attachControls();
  void initGame();
  requestAnimationFrame(tick);
}

bootstrap();
