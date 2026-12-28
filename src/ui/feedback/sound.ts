/**
 * The sound palette of the app: every cue is synthesised with the Web Audio API (no audio files to ship, cache or
 * license). One voice for everything, a soft wooden bar (a round sine, a touch of the bar's overtone, a hint of
 * room), kept in the middle register. Gestures are a single short note, always the same; moments are two to five.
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
  | 'verdictNo'
  | 'unlock';

export interface Note {
  /** Pitch, in Hz. */
  freq: number;
  /** Delay from the start of the cue, in seconds. */
  at: number;
  /** Time to fade out, in seconds. */
  dur: number;
  gain: number;
}

const E4 = 329.63;
const G4 = 392;
const A4 = 440;
const B4 = 493.88;
const D5 = 587.33;
const E5 = 659.25;
const G5 = 783.99;
const B5 = 987.77;

const note = (freq: number, at: number, dur: number, gain: number): Note => ({
  freq,
  at,
  dur,
  gain,
});

/** The notes of every cue, all from one scale (E minor pentatonic): cues that overlap stay consonant. */
export const CUES: Readonly<Record<CueName, readonly Note[]>> = {
  tap: [note(G4, 0, 0.079, 0.063)],
  key: [note(B4, 0, 0.093, 0.076)],
  back: [note(G4, 0, 0.093, 0.063)],
  tab: [note(D5, 0, 0.114, 0.063)],
  select: [note(E5, 0, 0.093, 0.057)],
  press: [note(G4, 0, 0.142, 0.101), note(D5, 0.012, 0.128, 0.044)],
  switchOn: [note(B4, 0, 0.121, 0.076), note(E5, 0.07, 0.17, 0.076)],
  switchOff: [note(E5, 0, 0.121, 0.063), note(B4, 0.07, 0.17, 0.063)],
  sheetOpen: [note(G4, 0, 0.184, 0.044), note(D5, 0.05, 0.212, 0.044)],
  sheetClose: [note(D5, 0, 0.156, 0.038), note(G4, 0.05, 0.17, 0.038)],
  saved: [note(D5, 0, 0.198, 0.082), note(G5, 0.09, 0.31, 0.076)],
  coin: [note(G4, 0, 0.38, 0.076), note(D5, 0.08, 0.415, 0.082), note(B5, 0.17, 0.555, 0.063)],
  success: [note(G4, 0, 0.31, 0.089), note(B4, 0.09, 0.345, 0.082), note(D5, 0.18, 0.485, 0.082)],
  fanfare: [
    note(G4, 0, 0.94, 0.082),
    note(D5, 0.12, 0.94, 0.076),
    note(G5, 0.24, 0.94, 0.063),
    note(B5, 0.38, 1.01, 0.057),
    note(E5, 0.62, 1.01, 0.051),
  ],
  delete: [note(A4, 0, 0.142, 0.089), note(E4, 0.08, 0.226, 0.089)],
  error: [note(E4, 0, 0.128, 0.114), note(E4, 0.13, 0.17, 0.101)],
  verdictYes: [note(D5, 0, 0.275, 0.089), note(G5, 0.11, 0.485, 0.082)],
  verdictNo: [note(B4, 0, 0.24, 0.095), note(A4, 0.15, 0.415, 0.095)],
  unlock: [note(G4, 0, 0.24, 0.076), note(D5, 0.08, 0.38, 0.076)],
};

/** The bar's overtone, relative to the note: higher, much quieter and gone almost at once. */
const OVERTONE = { ratio: 3.93, gain: 0.1, dur: 0.16 };
/** Time to full volume: long enough to take the click off the attack. */
const ATTACK = 0.004;
/** Low-pass cut-off (Hz) that keeps the voice round. */
const CUTOFF = 2800;
/** Share of the sound sent to the room; a short cue gets less, so gestures stay dry. */
const ROOM_SEND = 0.07;
const ROOM_FULL_FROM = 0.31;

/** Volume of everything, before the device volume. */
const MASTER = 0.9;

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let room: ConvolverNode | undefined;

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
    room = ctx.createConvolver();
    room.buffer = roomImpulse(ctx);
    room.connect(master);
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

/** The echo of a small, dark room: decaying noise through a low-pass. */
function roomImpulse(c: AudioContext): AudioBuffer {
  const length = Math.floor(c.sampleRate * 1.1);
  const buffer = c.createBuffer(2, length, c.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < length; i++) {
      low += 0.18 * (Math.random() * 2 - 1 - low);
      data[i] = low * Math.pow(1 - i / length, 3.5);
    }
  }
  return buffer;
}

function strike(
  c: AudioContext,
  out: AudioNode,
  freq: number,
  start: number,
  dur: number,
  peak: number,
): void {
  const end = start + dur;
  const osc = c.createOscillator();
  osc.frequency.value = freq;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = CUTOFF;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.linearRampToValueAtTime(peak, start + ATTACK);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(filter).connect(g).connect(out);
  osc.start(start);
  osc.stop(end + 0.02);
}

/** Plays the cue now. Silent (and harmless) when the browser has no Web Audio or the context is still locked. */
export function playSound(name: CueName): void {
  const c = context();
  if (!c || !master || !room) return;
  if (c.state === 'suspended') {
    // The first gesture wakes the context; the cue that woke it plays as soon as it is awake (a few ms). A cue with
    // no gesture behind it (a deep link) stays silent instead of waiting to burst out on the next tap.
    if (performance.now() - lastGestureAt > 400) return;
    void c.resume().then(
      () => {
        if (c.state === 'running') playSound(name);
      },
      () => undefined,
    );
    return;
  }
  if (c.state !== 'running') return;
  const notes = CUES[name];
  const longest = Math.max(...notes.map((n) => n.dur));
  const out = c.createGain();
  const send = c.createGain();
  send.gain.value = ROOM_SEND * Math.min(1, longest / ROOM_FULL_FROM);
  out.connect(master);
  out.connect(send).connect(room);
  const t0 = c.currentTime + 0.005;
  for (const n of notes) {
    strike(c, out, n.freq, t0 + n.at, n.dur, n.gain);
    strike(
      c,
      out,
      n.freq * OVERTONE.ratio,
      t0 + n.at,
      n.dur * OVERTONE.dur,
      n.gain * OVERTONE.gain,
    );
  }
}
