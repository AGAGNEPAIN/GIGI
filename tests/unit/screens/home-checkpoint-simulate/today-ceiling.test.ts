import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ceilingParts } from '../../../../src/ui/screens/home-checkpoint-simulate/today-model';

describe('ceilingParts', () => {
  it('rounds the ceiling down and makes the two parts add up to it', () => {
    expect(ceilingParts(2596, 3260)).toEqual({ ceiling: 5800, rate: 3300, room: 2500 });
  });
  it('never exceeds the real ceiling', () => {
    fc.assert(
      fc.property(fc.nat(100000), fc.nat(100000), (room, rate) => {
        const p = ceilingParts(room, rate);
        expect(p.ceiling).toBeLessThanOrEqual(room + rate);
        expect(p.rate + p.room).toBe(p.ceiling);
        expect(p.room).toBeGreaterThanOrEqual(0);
      }),
    );
  });
});
