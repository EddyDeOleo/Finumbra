import { requestExpandedMode } from '@devvit/web/client';
import type { InitResponse } from '../shared/api';

const metaEl = document.getElementById('splash-meta');
const playBtn = document.getElementById('play-button');

playBtn?.addEventListener('click', (e) => {
  void requestExpandedMode(e, 'game');
});

async function loadMeta(): Promise<void> {
  try {
    const res = await fetch('/api/init');
    if (!res.ok) return;
    const data: InitResponse = await res.json();
    if (metaEl) {
      metaEl.textContent = `Day ${data.dayNumber} · ${data.theme}`;
    }
  } catch {
    // Keep fallback text if offline
  }
}

void loadMeta();
