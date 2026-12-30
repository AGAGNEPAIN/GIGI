import type { RemoteDocument } from '../src/sync/types';
import type { AuthCode, Grant, Store } from './store';

/** For the tests. */
export class MemoryStore implements Store {
  readonly budgets = new Map<string, RemoteDocument>();
  readonly codes = new Map<string, AuthCode>();
  readonly grants = new Map<string, Grant>();
  private readonly requests = new Map<string, number>();

  async budget(uid: string) {
    return this.budgets.get(uid);
  }
  async addCode(id: string, code: AuthCode) {
    this.codes.set(id, code);
  }
  async takeCode(id: string) {
    const code = this.codes.get(id);
    this.codes.delete(id);
    return code;
  }
  async addGrant(id: string, grant: Grant) {
    this.grants.set(id, grant);
  }
  async grant(id: string) {
    return this.grants.get(id);
  }
  async changeGrant(id: string, change: (grant: Grant) => Grant | 'delete' | 'keep') {
    const grant = this.grants.get(id);
    if (!grant) return;
    const next = change(grant);
    if (next === 'delete') this.grants.delete(id);
    else if (next !== 'keep') this.grants.set(id, next);
  }
  async countRequest(uid: string, day: string, limit: number) {
    const key = `${uid} ${day}`;
    const count = this.requests.get(key) ?? 0;
    if (count >= limit) return false;
    this.requests.set(key, count + 1);
    return true;
  }
}
