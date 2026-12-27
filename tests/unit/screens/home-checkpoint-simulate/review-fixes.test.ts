import { describe, expect, it } from 'vitest';
import { cleanEntry } from '../../../../src/ui/screens/home-checkpoint-simulate/checkpoint-model';
import { queryKey } from '../../../../src/ui/screens/home-checkpoint-simulate/query';

describe('cleanEntry separators', () => {
  it.each([
    ['1.184,50', '1184,50'],
    ['1,184.50', '1184,50'],
    ['2.000', '2000'],
    ['2,000', '2000'],
    ['1.234.567', '1234567'],
    ['12.5', '12,5'],
    ['12,', '12,'],
    ['1.184,', '1184,'],
    ['1 184,50 €', '1184,50'],
    ['-1.184,50', '-1184,50'],
    ['0.125', '0,12'],
    ['1184.50', '1184,50'],
  ])('%s becomes %s', (input, expected) => {
    expect(cleanEntry(input)).toBe(expected);
  });
});

describe('queryKey', () => {
  it('ignores the order of parameters and changes with the values', () => {
    expect(queryKey({ b: '2', a: '1' })).toBe(queryKey({ a: '1', b: '2' }));
    expect(queryKey({ a: '1' })).not.toBe(queryKey({ a: '2' }));
    expect(queryKey({})).toBe('');
  });
});
