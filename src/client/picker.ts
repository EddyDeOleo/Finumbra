/**
 * The lamp collection picker, shared by the splash and the game.
 *
 * One overlay, one card per lamp: mini SVG, name and state. Owned lamps equip
 * through POST /api/lamps/equip; the overlay background previews the equipped
 * lamp's light. Locked lamps show their condition and progress with a dimmed
 * silhouette, never a blank box.
 *
 * Accessibility: role=dialog with aria-modal, focus trapped inside, Escape
 * closes, focus returns to the opener, every control has an accessible name.
 * No motion of its own; button transitions honour prefers-reduced-motion
 * through the shared duration variables.
 */
import type { LampEntry, LampsResponse } from '../shared/api';
import { LAMPS, LAMP_IDS, type LampId } from '../shared/lamps';
import { iconSvg } from './icons';
import { lampMiniSvg } from './lamps';
import { createModalController } from './modal';
import { mixHex } from './stage';
import { paintPaperGrain } from './wall';

export type LampPicker = {
  /** Fetches the collection and shows the overlay. No-op while open. */
  open(opener?: HTMLElement | null): void;
  close(): void;
  readonly element: HTMLElement;
};

/** Unit word for the progress line of each lamp. */
function progressUnit(id: LampId): string {
  if (id === 'opal') return 'shadow';
  return 'day';
}

function progressText(entry: LampEntry): string {
  if (!entry.progress) return '';
  const { current, target } = entry.progress;
  const unit = progressUnit(entry.id);
  const plural = target === 1 ? '' : 's';
  return `${current} of ${target} ${unit}${plural}`;
}

/** Mixed pool/cone colour for a lamp, layered over the current weekday amber. */
function lampLight(id: LampId): string {
  const def = LAMPS[id] ?? LAMPS.enamel;
  const amber =
    window.getComputedStyle(document.documentElement).getPropertyValue('--color-amber').trim() ||
    '#f2b441';
  return mixHex(amber, def.tintColor, def.tintStrength);
}

export function createLampPicker(options: { onEquipped(id: LampId): void }): LampPicker {
  const { onEquipped } = options;

  const element = document.createElement('section');
  element.className = 'lamps-modal hidden';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-labelledby', 'lamps-title');
  element.innerHTML = `
    <div class="lamps-glow" aria-hidden="true"></div>
    <div class="lamps-card">
      <canvas class="card-grain" aria-hidden="true"></canvas>
      <div class="modal-header">
        <h2 class="card-title" id="lamps-title">Lamps</h2>
        <button class="btn lamps-close" type="button" aria-label="Close lamp collection">
          ${iconSvg('close')}
        </button>
      </div>
      <p class="lamps-note">Earn them by playing.</p>
      <ol class="lamps-list"></ol>
      <p class="lamps-status" role="status"></p>
    </div>`;
  document.body.appendChild(element);

  const glow = element.querySelector<HTMLElement>('.lamps-glow');
  const card = element.querySelector<HTMLElement>('.lamps-card');
  const grain = element.querySelector<HTMLCanvasElement>('.card-grain');
  const list = element.querySelector<HTMLOListElement>('.lamps-list');
  const status = element.querySelector<HTMLElement>('.lamps-status');
  const closeBtn = element.querySelector<HTMLButtonElement>('.lamps-close');

  let equipped: LampId = 'enamel';
  let entries: LampEntry[] = [];
  let equipping: LampId | null = null;

  function setStatus(text: string): void {
    if (status) status.textContent = text;
  }

  function setGlow(id: LampId): void {
    if (glow) glow.style.setProperty('--lamps-light', lampLight(id));
  }

  function renderCards(): void {
    if (!list) return;
    list.innerHTML = '';
    for (const id of LAMP_IDS) {
      const entry = entries.find((e) => e.id === id);
      const def = LAMPS[id];
      const owned = entry?.owned ?? (id === 'enamel');
      const isEquipped = id === equipped;
      const item = document.createElement('li');
      item.className = 'lamp-card';
      item.dataset['owned'] = String(owned);
      item.dataset['equipped'] = String(isEquipped);

      const mini = document.createElement('div');
      mini.className = 'lamp-mini';
      mini.setAttribute('aria-hidden', 'true');
      mini.innerHTML = lampMiniSvg(id);
      item.appendChild(mini);

      const info = document.createElement('div');
      info.className = 'lamp-info';
      const name = document.createElement('p');
      name.className = 'lamp-name';
      name.textContent = entry?.name ?? def.name;
      info.appendChild(name);
      const state = document.createElement('p');
      state.className = 'lamp-state';
      if (isEquipped) {
        state.textContent = 'Burning now.';
      } else if (!owned) {
        state.textContent = entry?.conditionText ?? def.conditionText;
      } else {
        state.textContent = 'On the shelf.';
      }
      info.appendChild(state);
      if (!owned && !isEquipped && entry) {
        const progress = document.createElement('p');
        progress.className = 'lamp-progress';
        progress.textContent = progressText(entry);
        info.appendChild(progress);
      }
      item.appendChild(info);

      if (isEquipped) {
        const badge = document.createElement('span');
        badge.className = 'lamp-lit';
        badge.textContent = 'Lit';
        badge.setAttribute('aria-label', `${name.textContent} is lit`);
        item.appendChild(badge);
      } else if (owned) {
        const btn = document.createElement('button');
        btn.className = 'btn lamp-equip';
        btn.type = 'button';
        btn.textContent = equipping === id ? 'Lighting.' : 'Equip';
        btn.setAttribute('aria-label', `Equip ${name.textContent}`);
        btn.disabled = equipping !== null;
        btn.addEventListener('click', () => void equip(id));
        item.appendChild(btn);
      } else {
        const lock = document.createElement('span');
        lock.className = 'lamp-locked';
        lock.textContent = 'Locked';
        item.appendChild(lock);
      }
      list.appendChild(item);
    }
  }

  async function equip(id: LampId): Promise<void> {
    if (equipping !== null) return;
    equipping = id;
    renderCards();
    setStatus('');
    try {
      const res = await fetch('/api/lamps/equip', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (res.status === 403) {
        setStatus('That lamp is not yours.');
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      equipped = id;
      setGlow(id);
      onEquipped(id);
    } catch {
      setStatus('The shelf is dark. Try again.');
    } finally {
      equipping = null;
      renderCards();
    }
  }

  async function load(): Promise<void> {
    setStatus('Checking the shelf.');
    try {
      const res = await fetch('/api/lamps');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: LampsResponse = await res.json();
      entries = data.lamps;
      equipped = data.equipped;
      setGlow(equipped);
      setStatus('');
      renderCards();
    } catch {
      entries = [];
      renderCards();
      setStatus('The shelf is dark. Close and try again.');
    }
  }

  const controller = createModalController({
    element,
    initialFocus: closeBtn,
    backdropToClose: true,
  });

  if (card && grain) {
    new ResizeObserver(() => {
      if (!element.classList.contains('hidden')) paintPaperGrain(grain);
    }).observe(card);
  }

  function open(nextOpener?: HTMLElement | null): void {
    if (controller.isOpen) return;
    controller.open(nextOpener);
    if (grain) paintPaperGrain(grain);
    void load();
  }

  function close(): void {
    controller.close();
  }

  closeBtn?.addEventListener('click', () => close());

  return { open, close, element };
}
