import { describe, expect, it } from 'vitest';
import type { BudgetData } from '../../../src/engine';
import { BudgetRepository } from '../../../src/storage/repository';
import { syncBudget } from '../../../src/sync/sync-core';
import type { RemoteBudget, RemoteDocument } from '../../../src/sync/types';
import { MemoryStorage } from '../../../src/ui/app/memory-storage';
import { datasetA } from '../engine/fixtures';

const withFloor = (minBalance: number): BudgetData => {
  const d = datasetA();
  return { ...d, budget: { ...d.budget, minBalance } };
};
const floorOf = (text: string): number => JSON.parse(text).data.budget.minBalance;

class FakeRemote implements RemoteBudget {
  document: RemoteDocument | undefined;
  writes = 0;
  /** Runs once, just before the next write: another device being faster. */
  beforeWrite?: () => void;
  async read() {
    return this.document && { ...this.document };
  }
  async write(next: RemoteDocument, expected: number) {
    const hook = this.beforeWrite;
    this.beforeWrite = undefined;
    hook?.();
    if ((this.document?.revision ?? 0) !== expected) return false;
    this.document = next;
    this.writes++;
    return true;
  }
  async remove() {
    this.document = undefined;
  }
}

let tick = 0;
const now = () => `2026-12-30T10:00:00.${String(tick++).padStart(3, '0')}Z`;

async function device(data?: BudgetData): Promise<BudgetRepository> {
  const repository = new BudgetRepository(new MemoryStorage());
  if (data) await repository.save(data);
  await repository.saveSync({ uid: 'u', email: 'a@example.com', revision: 0 });
  return repository;
}
const floor = async (r: BudgetRepository) => floorOf((await r.budgetText())!);

describe('syncBudget', () => {
  it('sends the first budget, then has nothing more to do', async () => {
    const remote = new FakeRemote();
    const a = await device(withFloor(100));
    expect((await syncBudget(a, remote, now)).kind).toBe('sent');
    expect(remote.document?.revision).toBe(1);
    expect((await syncBudget(a, remote, now)).kind).toBe('same');
    expect(remote.writes).toBe(1);
  });

  it('a new device receives the budget, and changes then travel both ways', async () => {
    const remote = new FakeRemote();
    const a = await device(withFloor(100));
    const b = await device();
    await syncBudget(a, remote, now);
    expect((await syncBudget(b, remote, now)).kind).toBe('received');
    expect(await floor(b)).toBe(100);
    await b.save(withFloor(200));
    expect((await syncBudget(b, remote, now)).kind).toBe('sent');
    expect((await syncBudget(a, remote, now)).kind).toBe('received');
    expect(await floor(a)).toBe(200);
  });

  it('nothing on either side: waits', async () => {
    expect((await syncBudget(await device(), new FakeRemote(), now)).kind).toBe('same');
  });

  it('two different budgets at the first sign-in: asks, and changes nothing', async () => {
    const remote = new FakeRemote();
    await syncBudget(await device(withFloor(100)), remote, now);
    const b = await device(withFloor(200));
    const outcome = await syncBudget(b, remote, now);
    expect(outcome.kind).toBe('conflict');
    expect(await floor(b)).toBe(200);
    expect(floorOf(remote.document!.text)).toBe(100);
  });

  async function conflict() {
    const remote = new FakeRemote();
    const a = await device(withFloor(100));
    const b = await device();
    await syncBudget(a, remote, now);
    await syncBudget(b, remote, now);
    await a.save(withFloor(150));
    await syncBudget(a, remote, now);
    await b.save(withFloor(200));
    const { revision, savedAt } = remote.document!;
    return { remote, a, b, shown: { revision, savedAt } };
  }

  it('changes on both sides: the user keeps this device, the other copy is set aside', async () => {
    const { remote, b, shown } = await conflict();
    expect((await syncBudget(b, remote, now)).kind).toBe('conflict');
    expect((await syncBudget(b, remote, now, { keep: 'device', ...shown })).kind).toBe('sent');
    expect(floorOf(remote.document!.text)).toBe(200);
    expect(floorOf((await b.previousBudgetText())!)).toBe(150);
  });

  it('changes on both sides: the user keeps the online copy, the one here is set aside', async () => {
    const { remote, b, shown } = await conflict();
    expect((await syncBudget(b, remote, now, { keep: 'cloud', ...shown })).kind).toBe('received');
    expect(await floor(b)).toBe(150);
    expect(floorOf((await b.previousBudgetText())!)).toBe(200);
  });

  it('a choice made on an older online copy does not hold: asks again', async () => {
    const { remote, a, b, shown } = await conflict();
    await a.save(withFloor(175));
    await syncBudget(a, remote, now);
    const outcome = await syncBudget(b, remote, now, { keep: 'device', ...shown });
    expect(outcome.kind).toBe('conflict');
    expect(floorOf(remote.document!.text)).toBe(175);
  });

  it('another device saves first: never overwritten', async () => {
    const remote = new FakeRemote();
    const a = await device(withFloor(100));
    await syncBudget(a, remote, now);
    await a.save(withFloor(200));
    remote.beforeWrite = () => {
      const text = JSON.stringify({ schemaVersion: 1, data: withFloor(300) });
      remote.document = { text, revision: 2, savedAt: now() };
    };
    expect((await syncBudget(a, remote, now)).kind).toBe('conflict');
    expect(floorOf(remote.document!.text)).toBe(300);
    expect(await floor(a)).toBe(200);
  });

  it('the online copy was deleted elsewhere: it is not sent again', async () => {
    const remote = new FakeRemote();
    const a = await device(withFloor(100));
    await syncBudget(a, remote, now);
    await remote.remove();
    expect((await syncBudget(a, remote, now)).kind).toBe('gone');
    expect(remote.document).toBeUndefined();
  });

  it('a copy from a newer version, or unreadable, replaces nothing', async () => {
    const remote = new FakeRemote();
    const a = await device(withFloor(100));
    await syncBudget(a, remote, now);
    remote.document = { text: '{"schemaVersion":99,"data":{}}', revision: 2, savedAt: now() };
    expect((await syncBudget(a, remote, now)).kind).toBe('newer-version');
    remote.document = { text: 'not json', revision: 3, savedAt: now() };
    expect((await syncBudget(a, remote, now)).kind).toBe('unreadable');
    expect(await floor(a)).toBe(100);
  });

  it('switched off during the exchange: stays off', async () => {
    const remote = new FakeRemote();
    const a = await device(withFloor(100));
    remote.beforeWrite = () => void a.clearSync();
    await syncBudget(a, remote, now);
    expect(await a.loadSync()).toBeUndefined();
    expect((await syncBudget(a, remote, now)).kind).toBe('off');
  });

  it('erasing everything also forgets the sync', async () => {
    const a = await device(withFloor(100));
    await a.clearAll();
    expect(await a.loadSync()).toBeUndefined();
  });
});
