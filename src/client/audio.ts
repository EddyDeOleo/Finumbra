/**
 * Synthesized sound, Web Audio only. No samples, no requests.
 * The context is created on the first user gesture (browser autoplay rules).
 * Mute state lives in memory for the session only.
 */
type AudioCtor = typeof AudioContext;

export type ClickTimbre = 'sharp' | 'soft' | 'click' | 'thud' | 'tick';

export type GameAudio = {
  /** Call from any user gesture handler. Safe to call repeatedly. */
  unlock(): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  /** 0..1. A sharper shadow opens the hum filter slightly. */
  setFocus(focus: number): void;
  /** The equipped lamp's hum voice. Applies live if the context is already built. */
  setLampVoice(type: OscillatorType, pitchHz: number): void;
  /** The equipped lamp's cord timbre for click() and pull(). */
  setClickTimbre(timbre: ClickTimbre): void;
  /** A short dry click. level 0..1 scales the loudness. */
  click(level?: number): void;
  /** The cord switch: a two-part mechanical click and a short low knock. */
  pull(): void;
  thunk(): void;
  chime(): void;
  /** True while the lock chime (or its variant) is still ringing. */
  isChimePlaying(): boolean;
  /** A short bright variant of the chime for lamp unlocks. */
  chimeVariant(): void;
};

export type AudioOptions = {
  /** Start the low lamp hum with the context. The splash leaves it off. Default true. */
  hum?: boolean;
};

type ClickRecipe = {
  filterType: BiquadFilterType;
  filterFreq: number;
  noiseGain: number;
  noiseMs: number;
  toneFreq: number;
  toneEnd: number;
  toneDur: number;
  tonePeak: number;
  toneType: OscillatorType;
};

const CLICK_RECIPES: Record<ClickTimbre, ClickRecipe> = {
  click: { filterType: 'highpass', filterFreq: 1800, noiseGain: 0.5, noiseMs: 30, toneFreq: 1600, toneEnd: 700, toneDur: 0.04, tonePeak: 0.12, toneType: 'square' },
  sharp: { filterType: 'highpass', filterFreq: 2600, noiseGain: 0.45, noiseMs: 20, toneFreq: 2200, toneEnd: 900, toneDur: 0.03, tonePeak: 0.12, toneType: 'square' },
  soft: { filterType: 'lowpass', filterFreq: 1400, noiseGain: 0.35, noiseMs: 40, toneFreq: 900, toneEnd: 450, toneDur: 0.07, tonePeak: 0.14, toneType: 'sine' },
  thud: { filterType: 'lowpass', filterFreq: 500, noiseGain: 0.6, noiseMs: 50, toneFreq: 300, toneEnd: 90, toneDur: 0.1, tonePeak: 0.3, toneType: 'triangle' },
  tick: { filterType: 'highpass', filterFreq: 3200, noiseGain: 0.3, noiseMs: 15, toneFreq: 2800, toneEnd: 1400, toneDur: 0.02, tonePeak: 0.1, toneType: 'square' },
};

export function createAudio(options: AudioOptions = {}): GameAudio {
  const withHum = options.hum !== false;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let humFilter: BiquadFilterNode | null = null;
  const humOscs: OscillatorNode[] = [];
  let muted = false;
  let focus = 0;
  let humType: OscillatorType = 'sine';
  let humPitch = 55;
  let clickTimbre: ClickTimbre = 'click';
  let chimeUntilMs = 0;

  const MASTER_LEVEL = 0.8;

  function build(): void {
    if (ctx) return;
    const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return;
    try {
      ctx = new Ctor();
    } catch {
      ctx = null;
      return;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_LEVEL;
    master.connect(ctx.destination);

    if (!withHum) return;
    // Lamp hum: two low sines a few cents apart, through a low-pass filter.
    humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 220;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.035;
    humFilter.connect(humGain);
    humGain.connect(master);
    for (const [freq, detune] of [
      [humPitch, 0],
      [humPitch * 2.007, 6],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = humType;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(humFilter);
      osc.start();
      humOscs.push(osc);
    }
  }

  function tone(
    freq: number,
    start: number,
    dur: number,
    peak: number,
    type: OscillatorType,
    endFreq?: number
  ): void {
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock() {
      build();
      if (ctx && ctx.state === 'suspended') void ctx.resume();
    },
    setMuted(m) {
      muted = m;
      if (ctx && master) {
        master.gain.setTargetAtTime(m ? 0 : MASTER_LEVEL, ctx.currentTime, 0.03);
      }
    },
    isMuted: () => muted,
    setFocus(f) {
      focus = Math.max(0, Math.min(1, f));
      if (ctx && humFilter) {
        humFilter.frequency.setTargetAtTime(180 + focus * 260, ctx.currentTime, 0.15);
      }
    },
    setLampVoice(type, pitchHz) {
      humType = type;
      if (Number.isFinite(pitchHz) && pitchHz > 0) humPitch = pitchHz;
      const live = ctx;
      if (live) {
        humOscs.forEach((osc, i) => {
          osc.type = humType;
          const target = i === 0 ? humPitch : humPitch * 2.007;
          osc.frequency.setTargetAtTime(target, live.currentTime, 0.05);
        });
      }
    },
    setClickTimbre(timbre) {
      clickTimbre = timbre;
    },
    click(level = 1) {
      if (!ctx || !master) return;
      const recipe = CLICK_RECIPES[clickTimbre] ?? CLICK_RECIPES.click;
      const scaled = Math.max(0, Math.min(1, level));
      const len = Math.max(1, Math.floor(ctx.sampleRate * (recipe.noiseMs / 1000)));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = recipe.filterType;
      filter.frequency.value = recipe.filterFreq;
      const g = ctx.createGain();
      g.gain.value = recipe.noiseGain * scaled;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start();
      tone(recipe.toneFreq, 0, recipe.toneDur, recipe.tonePeak * scaled, recipe.toneType, recipe.toneEnd);
    },
    pull() {
      // Two clicks 70 ms apart (switch contact, then the spring) and a short knock.
      this.click(1);
      window.setTimeout(() => this.click(0.6), 70);
      tone(190, 0.02, 0.12, 0.35, 'triangle', 90);
    },
    thunk() {
      tone(130, 0, 0.22, 0.9, 'sine', 42);
      tone(70, 0, 0.16, 0.5, 'triangle', 38);
    },
    chime() {
      // E5, B5, E6, staggered.
      tone(659.25, 0, 1.1, 0.22, 'sine');
      tone(987.77, 0.09, 1.2, 0.16, 'sine');
      tone(1318.5, 0.18, 1.4, 0.12, 'sine');
      chimeUntilMs = performance.now() + 1750;
    },
    isChimePlaying() {
      return performance.now() < chimeUntilMs;
    },
    chimeVariant() {
      // G6, C7: a short bright answer to the lock chime.
      tone(1568, 0, 0.5, 0.14, 'sine');
      tone(2093.3, 0.1, 0.6, 0.1, 'sine');
      chimeUntilMs = performance.now() + 800;
    },
  };
}
