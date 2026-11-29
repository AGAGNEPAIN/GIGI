import { expect, it } from 'vitest';
import { BrowserStorage } from '../../../src/storage/browser-storage';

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

it('corrupted value reads as missing; clear() keeps keys outside the prefix', async () => {
  const b = fake();
  b.setItem('t:bad', '{not json');
  b.setItem('gigi:native:lock', '1');
  const s = new BrowserStorage('t:', b);
  expect(await s.read('bad')).toBeUndefined();
  await s.clear();
  expect(b.getItem('gigi:native:lock')).toBe('1');
});
