import { expect, it } from 'vitest';
import { BrowserStorage } from '../../../src/storage/browser-storage';
import { CorruptValueError } from '../../../src/storage/storage';

function fake(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

it('reads, writes, lists and clears', async () => {
  const s = new BrowserStorage('t:', fake());
  await s.write('a', { x: 1 });
  expect(await s.read('a')).toEqual({ x: 1 });
  expect(await s.keys()).toEqual(['a']);
  await s.clear();
  expect(await s.read('a')).toBeUndefined();
});

it('a corrupted value is reported, never read as missing; clear() keeps keys outside the prefix', async () => {
  const b = fake();
  b.setItem('t:bad', '{not json');
  b.setItem('gigi:native:lock', '1');
  const s = new BrowserStorage('t:', b);
  await expect(s.read('bad')).rejects.toBeInstanceOf(CorruptValueError);
  expect(await s.readText('bad')).toBe('{not json');
  await s.clear();
  expect(b.getItem('gigi:native:lock')).toBe('1');
});
