import { describe, expect, it } from 'vitest';
import { CUES, type CueName } from '../../../src/ui/feedback/sound';

const ALL = Object.keys(CUES) as CueName[];
const GESTURES: CueName[] = ['tap', 'key', 'back', 'tab', 'select'];
const end = (name: CueName) => Math.max(...CUES[name].map((n) => n.at + n.dur));

describe('sound palette', () => {
  it.each(ALL)('%s has something to play, soft and in the middle register', (name) => {
    expect(CUES[name].length).toBeGreaterThan(0);
    for (const n of CUES[name]) {
      // Lower is lost on a phone speaker, higher turns shrill.
      expect(n.freq).toBeGreaterThanOrEqual(300);
      expect(n.freq).toBeLessThanOrEqual(1000);
      expect(n.at).toBeGreaterThanOrEqual(0);
      expect(n.dur).toBeGreaterThan(0.05);
      expect(n.gain).toBeGreaterThan(0);
      expect(n.gain).toBeLessThanOrEqual(0.12);
    }
  });

  it('a cue never lasts longer than two seconds', () => {
    for (const name of ALL) expect(end(name)).toBeLessThan(2);
  });

  it.each(GESTURES)('%s, heard all day long, is one short and quiet note', (name) => {
    expect(CUES[name]).toHaveLength(1);
    expect(end(name)).toBeLessThan(0.15);
    expect(CUES[name][0]!.gain).toBeLessThan(0.08);
  });

  it('"yes" goes up, "no" goes down and stays lower', () => {
    const freqs = (name: CueName) => CUES[name].map((n) => n.freq);
    const yes = freqs('verdictYes');
    const no = freqs('verdictNo');
    expect(yes.at(-1)!).toBeGreaterThan(yes[0]!);
    expect(no.at(-1)!).toBeLessThan(no[0]!);
    expect(Math.max(...no)).toBeLessThan(Math.min(...yes));
  });
});
