import { describe, expect, it } from 'vitest';
import { keyPitch, recipe, type CueName } from '../../../src/ui/feedback/sound';

const ALL: CueName[] = [
  'tap',
  'press',
  'tab',
  'key',
  'back',
  'select',
  'switchOn',
  'switchOff',
  'sheetOpen',
  'sheetClose',
  'saved',
  'coin',
  'success',
  'fanfare',
  'delete',
  'error',
  'verdictYes',
  'verdictTight',
  'verdictNo',
  'unlock',
  'scrub',
];

describe('sound palette', () => {
  it.each(ALL)('%s has something to play, with sane values', (name) => {
    const r = recipe(name, 3);
    expect((r.tones?.length ?? 0) + (r.whooshes?.length ?? 0)).toBeGreaterThan(0);
    for (const t of r.tones ?? []) {
      expect(t.freq).toBeGreaterThan(50);
      expect(t.freq).toBeLessThan(8000);
      expect(t.dur).toBeGreaterThan(0.02);
      expect(t.dur).toBeLessThan(1.5);
      expect(t.gain ?? 0.08).toBeLessThanOrEqual(0.2);
      if (t.to) expect(t.to).toBeGreaterThan(0);
    }
    for (const w of r.whooshes ?? []) {
      expect(w.dur).toBeGreaterThan(0);
      expect(w.from).toBeGreaterThan(0);
      expect(w.to).toBeGreaterThan(0);
    }
  });

  it('a cue never lasts longer than two seconds', () => {
    for (const name of ALL) {
      const r = recipe(name);
      const end = Math.max(
        ...(r.tones ?? []).map((t) => (t.at ?? 0) + t.dur),
        ...(r.whooshes ?? []).map((w) => (w.at ?? 0) + w.dur),
      );
      expect(end).toBeLessThan(2);
    }
  });

  it('the ten digits climb the scale, one note each', () => {
    const pitches = Array.from({ length: 10 }, (_, i) => keyPitch(i));
    expect(new Set(pitches).size).toBe(10);
    expect([...pitches].sort((a, b) => a - b)).toEqual(pitches);
  });

  it('a note outside the ladder is clamped, never silent or absurd', () => {
    expect(keyPitch(-4)).toBe(keyPitch(0));
    expect(keyPitch(99)).toBe(keyPitch(9));
  });

  it('the tab bar notes follow the tab order', () => {
    const freq = (n: number) => recipe('tab', n).tones![0]!.freq;
    expect(freq(0)).toBeLessThan(freq(1));
    expect(freq(1)).toBeLessThan(freq(3));
  });

  it('"no" sounds lower than "yes"', () => {
    const lowest = (name: CueName) => Math.min(...recipe(name).tones!.map((t) => t.freq));
    expect(lowest('verdictNo')).toBeLessThan(lowest('verdictYes'));
  });
});
