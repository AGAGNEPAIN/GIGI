/**
 * The sound palette of the app: every cue is synthesised with the Web Audio API (no audio files to ship, cache or
 * license). The palette is one pentatonic scale (C major pentatonic) played by soft plucks, so any two cues
 * that overlap stay consonant: the app has a voice, a short "marimba" with a few shimmering sparkles.
 */

/** Names of the cues the app can play. */
export type CueName =
  | 'tap'
  | 'press'
  | 'tab'
  | 'key'
  | 'back'
  | 'select'
  | 'switchOn'
  | 'switchOff'
  | 'sheetOpen'
  | 'sheetClose'
  | 'saved'
  | 'coin'
  | 'success'
  | 'fanfare'
  | 'delete'
  | 'error'
  | 'verdictYes'
  | 'verdictTight'
  | 'verdictNo'
  | 'unlock'
  | 'scrub';

/** Pentatonic ladder (Hz): C5 D5 E5 G5 A5, then the same one octave higher. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

interface Tone {
  freq: number;
  /** Delay from the start of the cue, in seconds. */
  at?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  /** The pitch glides to this frequency over the duration of the tone. */
  to?: number;
  /** Low-pass cut-off: lower is rounder and softer. */
  cutoff?: number;
}

interface Whoosh {
  at?: number;
  dur: number;
  from: number;
  to: number;
  gain?: number;
}

interface Recipe {
  tones?: Tone[];
  whooshes?: Whoosh[];
}

/** The pluck for one digit of the keypad: ten digits, ten notes. */
export function keyPitch(index: number): number {
  const i = Math.max(0, Math.min(SCALE.length - 1, Math.round(index)));
  return SCALE[i]!;
}

function arpeggio(
  notes: number[],
  step: number,
  dur: number,
  gain: number,
  type: OscillatorType = 'triangle',
): Tone[] {
  return notes.map((freq, i) => ({ freq, at: i * step, dur, gain, type, cutoff: 5200 }));
}

/** A cue's notes. `n` (0-based) picks the pitch of the cues that have a ladder (tab, key, scrub). */
export function recipe(name: CueName, n = 0): Recipe {
  switch (name) {
    case 'tap':
      return { tones: [{ freq: 1180, dur: 0.045, type: 'triangle', gain: 0.07, cutoff: 3800 }] };
    case 'press':
      return {
        tones: [
          { freq: 520, to: 780, dur: 0.07, type: 'triangle', gain: 0.1, cutoff: 4200 },
          { freq: 150, to: 90, dur: 0.09, type: 'sine', gain: 0.16 },
        ],
      };
    case 'tab':
      return {
        tones: [
          { freq: keyPitch(n), dur: 0.11, type: 'triangle', gain: 0.1, cutoff: 4200 },
          { freq: keyPitch(n) * 2, dur: 0.06, type: 'sine', gain: 0.025 },
        ],
      };
    case 'key':
      return {
        tones: [
          { freq: keyPitch(n), dur: 0.14, type: 'triangle', gain: 0.1, cutoff: 3600 },
          { freq: keyPitch(n) * 3, dur: 0.04, type: 'sine', gain: 0.02 },
        ],
      };
    case 'back':
      return {
        tones: [{ freq: 420, to: 250, dur: 0.07, type: 'triangle', gain: 0.09, cutoff: 2600 }],
      };
    case 'select':
      return {
        tones: [
          { freq: 1320, dur: 0.035, type: 'sine', gain: 0.07 },
          { freq: 1760, at: 0.03, dur: 0.05, type: 'sine', gain: 0.06 },
        ],
      };
    case 'switchOn':
      return { tones: arpeggio([SCALE[2]!, SCALE[4]!], 0.055, 0.1, 0.1) };
    case 'switchOff':
      return { tones: arpeggio([SCALE[4]!, SCALE[2]! * 0.75], 0.055, 0.09, 0.07) };
    case 'sheetOpen':
      return {
        whooshes: [{ dur: 0.2, from: 500, to: 2600, gain: 0.05 }],
        tones: [
          { freq: SCALE[3]!, at: 0.12, dur: 0.12, type: 'triangle', gain: 0.07, cutoff: 3600 },
        ],
      };
    case 'sheetClose':
      return { whooshes: [{ dur: 0.16, from: 2200, to: 400, gain: 0.04 }] };
    case 'saved':
      return {
        tones: [
          { freq: SCALE[1]!, dur: 0.09, type: 'sine', gain: 0.09 },
          { freq: SCALE[3]!, at: 0.06, dur: 0.16, type: 'sine', gain: 0.08 },
        ],
      };
    case 'coin':
      // The two-note "ba-ding" of a coin: a square hit, then a long bright ring.
      return {
        tones: [
          { freq: 987.77, dur: 0.07, type: 'square', gain: 0.05, cutoff: 5000 },
          { freq: 1318.51, at: 0.07, dur: 0.5, type: 'square', gain: 0.05, cutoff: 5200 },
          { freq: 2637, at: 0.07, dur: 0.35, type: 'sine', gain: 0.04 },
          { freq: 3951, at: 0.1, dur: 0.25, type: 'sine', gain: 0.02 },
        ],
      };
    case 'success':
      return { tones: arpeggio([SCALE[0]!, SCALE[2]!, SCALE[3]!, SCALE[5]!], 0.07, 0.22, 0.1) };
    case 'fanfare':
      return {
        tones: [
          ...arpeggio([SCALE[0]!, SCALE[2]!, SCALE[3]!, SCALE[5]!], 0.085, 0.3, 0.1),
          // A held chord under the last note, then sparkles on top.
          { freq: SCALE[0]!, at: 0.34, dur: 0.9, type: 'triangle', gain: 0.07, cutoff: 3000 },
          { freq: SCALE[3]!, at: 0.34, dur: 0.9, type: 'triangle', gain: 0.06, cutoff: 3000 },
          { freq: SCALE[5]!, at: 0.34, dur: 0.9, type: 'triangle', gain: 0.06, cutoff: 3000 },
          { freq: SCALE[7]!, at: 0.5, dur: 0.18, type: 'sine', gain: 0.05 },
          { freq: SCALE[9]!, at: 0.6, dur: 0.18, type: 'sine', gain: 0.045 },
          { freq: 2637, at: 0.72, dur: 0.3, type: 'sine', gain: 0.035 },
        ],
      };
    case 'delete':
      return {
        tones: [{ freq: 320, to: 70, dur: 0.2, type: 'sawtooth', gain: 0.09, cutoff: 900 }],
        whooshes: [{ dur: 0.14, from: 1800, to: 300, gain: 0.035 }],
      };
    case 'error':
      return {
        tones: [
          { freq: 196, dur: 0.09, type: 'square', gain: 0.06, cutoff: 1100 },
          { freq: 164.8, at: 0.1, dur: 0.14, type: 'square', gain: 0.06, cutoff: 1000 },
        ],
      };
    case 'verdictYes':
      return { tones: arpeggio([SCALE[3]!, SCALE[4]!, SCALE[5]!], 0.065, 0.24, 0.1) };
    case 'verdictTight':
      return {
        tones: [
          { freq: SCALE[2]!, dur: 0.1, type: 'triangle', gain: 0.1, cutoff: 3600 },
          { freq: SCALE[2]!, at: 0.14, dur: 0.18, type: 'triangle', gain: 0.1, cutoff: 3600 },
        ],
      };
    case 'verdictNo':
      return {
        tones: [
          { freq: 392, dur: 0.14, type: 'triangle', gain: 0.1, cutoff: 1800 },
          { freq: 311.1, at: 0.13, dur: 0.14, type: 'triangle', gain: 0.1, cutoff: 1600 },
          { freq: 233.1, at: 0.26, dur: 0.3, type: 'triangle', gain: 0.1, cutoff: 1300 },
        ],
      };
    case 'unlock':
      return {
        tones: [
          { freq: SCALE[0]!, dur: 0.12, type: 'triangle', gain: 0.1, cutoff: 4000 },
          { freq: SCALE[3]!, at: 0.09, dur: 0.3, type: 'triangle', gain: 0.1, cutoff: 4400 },
          { freq: SCALE[7]!, at: 0.16, dur: 0.3, type: 'sine', gain: 0.04 },
        ],
      };
    case 'scrub':
      return { tones: [{ freq: keyPitch(n), dur: 0.05, type: 'sine', gain: 0.045 }] };
  }
}

/** Volume of everything, before the device volume. */
const MASTER = 0.9;

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let noise: AudioBuffer | undefined;

function context(): AudioContext | undefined {
  if (ctx) return ctx;
  const Ctor: typeof AudioContext | undefined =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!Ctor) return undefined;
  try {
    ctx = new Ctor({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = MASTER;
    // A gentle compressor keeps a burst of cues (a fanfare over a tap) from clipping.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
  } catch {
    ctx = undefined;
  }
  return ctx;
}

/** Call from a user gesture: browsers keep the audio context suspended until then. */
let lastGestureAt = -Infinity;
export function unlockAudio(): void {
  lastGestureAt = performance.now();
  const c = context();
  if (c && c.state === 'suspended') void c.resume().catch(() => undefined);
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** Plays the cue now. Silent (and harmless) when the browser has no Web Audio or the context is still locked. */
export function playSound(name: CueName, n = 0): void {
  const c = context();
  if (!c || !master) return;
  if (c.state === 'suspended') {
    // The first gesture wakes the context; the cue that woke it plays as soon as it is awake (a few ms). A cue with
    // no gesture behind it (a deep link) stays silent instead of waiting to burst out on the next tap.
    if (performance.now() - lastGestureAt > 400) return;
    void c.resume().then(
      () => {
        if (c.state === 'running') playSound(name, n);
      },
      () => undefined,
    );
    return;
  }
  if (c.state !== 'running') return;
  const r = recipe(name, n);
  const t0 = c.currentTime + 0.005;
  for (const tone of r.tones ?? []) {
    const start = t0 + (tone.at ?? 0);
    const end = start + tone.dur;
    const osc = c.createOscillator();
    osc.type = tone.type ?? 'sine';
    osc.frequency.setValueAtTime(tone.freq, start);
    if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, end);
    const g = c.createGain();
    const peak = tone.gain ?? 0.08;
    // Pluck envelope: instant attack (2 ms, no click), exponential decay.
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let node: AudioNode = osc;
    if (tone.cutoff) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = tone.cutoff;
      osc.connect(f);
      node = f;
    }
    node.connect(g).connect(master);
    osc.start(start);
    osc.stop(end + 0.02);
  }
  for (const w of r.whooshes ?? []) {
    const start = t0 + (w.at ?? 0);
    const end = start + w.dur;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(w.from, start);
    f.frequency.exponentialRampToValueAtTime(w.to, end);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(w.gain ?? 0.04, start + w.dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    src.connect(f).connect(g).connect(master);
    src.start(start);
    src.stop(end + 0.02);
  }
}
