import { expect, it } from 'vitest';
import { StockageNavigateur } from '../../src/stockage/stockage-navigateur';

function faux(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> {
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

it('lit, écrit, liste et vide', async () => {
  const s = new StockageNavigateur('t:', faux());
  await s.ecrire('a', { x: 1 });
  expect(await s.lire('a')).toEqual({ x: 1 });
  expect(await s.cles()).toEqual(['a']);
  await s.vider();
  expect(await s.lire('a')).toBeUndefined();
});
