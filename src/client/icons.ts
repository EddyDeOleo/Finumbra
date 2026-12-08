/**
 * Hand-drawn inline SVG icons. 24px grid, 2px strokes, no libraries.
 * Elements with data-icon="name" get the SVG injected by hydrateIcons().
 */
const open = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false">';

const ICONS: Record<string, string> = {
  'arrow-left': `${open}<path d="M20 12H5M11 5l-7 7 7 7"/></svg>`,
  'arrow-right': `${open}<path d="M4 12h15M13 5l7 7-7 7"/></svg>`,
  'arrow-up': `${open}<path d="M12 20V5M5 11l7-7 7 7"/></svg>`,
  'arrow-down': `${open}<path d="M12 4v15M5 13l7 7 7-7"/></svg>`,
  'sound-on': `${open}<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M17 8c1.5 1.2 1.5 6.8 0 8M20 5c3 3 3 11 0 14"/></svg>`,
  'sound-off': `${open}<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>`,
  eye: `${open}<path d="M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z"/><rect x="10" y="10" width="4" height="4"/></svg>`,
  copy: `${open}<rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/></svg>`,
  thread: `${open}<path d="M3 4h18v12H11l-5 4v-4H3z"/><path d="M8 9h8M8 12h5"/></svg>`,
  replay: `${open}<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 3v5h5"/></svg>`,
  days: `${open}<rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`,
  board: `${open}<path d="M3 21h18M4 21v-7h5v7M9.5 21V6h5v15M15 21v-9h5v9"/></svg>`,
  close: `${open}<path d="M5 5l14 14M19 5L5 19"/></svg>`,
  star: `${open}<path d="M12 2.5l2.9 6.2 6.6.7-5 4.5 1.5 6.6L12 17l-6 3.5 1.5-6.6-5-4.5 6.6-.7z"/></svg>`,
  play: `${open}<path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>`,
  lamp: `${open}<path d="M12 2v3"/><path d="M6 17c0-4.5 2.6-7.5 6-7.5s6 3 6 7.5z"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/></svg>`,
};

export function iconSvg(name: string): string {
  return ICONS[name] ?? '';
}

export function hydrateIcons(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    const name = el.dataset['icon'];
    if (name && el.childElementCount === 0) el.innerHTML = iconSvg(name);
  });
}

/** Star with a 2px ink outline. Filled stars use the lamp colour. */
export function starSvg(filled: boolean, size = 26): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false"><path d="M12 2.5l2.9 6.2 6.6.7-5 4.5 1.5 6.6L12 17l-6 3.5 1.5-6.6-5-4.5 6.6-.7z" fill="${filled ? 'var(--color-amber)' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/></svg>`;
}
