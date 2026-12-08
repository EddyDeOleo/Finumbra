/**
 * Weekday tone shift (SRS section 2: one tone shift per weekday).
 * Only the wall paper and the lamp colour move. Ink, plum and vermilion stay fixed
 * so contrast never changes. dayOfWeek follows Date.getUTCDay() (0 = Sunday).
 */
export type Tone = {
  name: string;
  /** Wall paper. */
  paper: string;
  /** Darker paper used for panels and grain. */
  paperDim: string;
  /** Lighter paper used for inputs and buttons. */
  paperHi: string;
  /** Lamp colour, also used for the key light. */
  lamp: string;
};

export const INK = '#1C1A17';
export const PLUM = '#2B2030';
export const VERMILION = '#D8472A';

const TONES: readonly Tone[] = [
  { name: 'Dusk', paper: '#E8DDDA', paperDim: '#D9CBC8', paperHi: '#F6EFEB', lamp: '#E58F6B' },
  { name: 'Amber', paper: '#F1E7D3', paperDim: '#E4D7BE', paperHi: '#FBF5E6', lamp: '#F2B441' },
  { name: 'Ochre', paper: '#EFE3C8', paperDim: '#E1D1AE', paperHi: '#FAF3DF', lamp: '#EBA134' },
  { name: 'Lemon', paper: '#EAE8D0', paperDim: '#DAD7B8', paperHi: '#F7F5E2', lamp: '#DCC245' },
  { name: 'Sage', paper: '#E2E8D8', paperDim: '#CFD8C2', paperHi: '#F2F6EA', lamp: '#C3C95A' },
  { name: 'Clay', paper: '#EDE0D6', paperDim: '#DDCDBE', paperHi: '#F9F1EA', lamp: '#EE9A55' },
  { name: 'Fog', paper: '#E3E5E3', paperDim: '#D0D4D1', paperHi: '#F3F5F3', lamp: '#EFC05C' },
];

export function getToneForDayOfWeek(dayOfWeek: number): Tone {
  const idx = ((dayOfWeek % 7) + 7) % 7;
  return TONES[idx] ?? (TONES[1] as Tone);
}

/** Writes the tone into the CSS variables defined in common.css. */
export function applyTone(tone: Tone): void {
  const root = document.documentElement.style;
  root.setProperty('--color-paper', tone.paper);
  root.setProperty('--color-paper-dim', tone.paperDim);
  root.setProperty('--color-paper-hi', tone.paperHi);
  root.setProperty('--color-amber', tone.lamp);
}

export const prefersReducedMotion: boolean =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
