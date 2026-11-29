import { CorruptValueError, type Storage as AppStorage } from './storage';

type Backend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export class StorageError extends Error {}

/** Web stand-in implementation (localStorage). Replaced by Tauri's `store` in phase 6. */
export class BrowserStorage implements AppStorage {
  private readonly backend: () => Backend;
  constructor(
    private readonly prefix = 'gigi:data:',
    backend?: Backend,
  ) {
    this.backend = () => backend ?? localStorage;
  }

  async read<T>(key: string): Promise<T | undefined> {
    const raw = this.backend().getItem(this.prefix + key);
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new CorruptValueError(key);
    }
  }
  async readText(key: string): Promise<string | undefined> {
    return this.backend().getItem(this.prefix + key) ?? undefined;
  }
  async writeText(key: string, text: string): Promise<void> {
    try {
      this.backend().setItem(this.prefix + key, text);
    } catch (e) {
      throw new StorageError(`Cannot write (${key}): ${String(e)}`);
    }
  }
  async write(key: string, value: unknown): Promise<void> {
    try {
      this.backend().setItem(this.prefix + key, JSON.stringify(value));
    } catch (e) {
      throw new StorageError(`Cannot write (${key}): ${String(e)}`);
    }
  }
  async remove(key: string): Promise<void> {
    this.backend().removeItem(this.prefix + key);
  }
  async keys(): Promise<string[]> {
    const b = this.backend();
    const result: string[] = [];
    for (let i = 0; i < b.length; i++) {
      const k = b.key(i);
      if (k?.startsWith(this.prefix)) result.push(k.slice(this.prefix.length));
    }
    return result;
  }
  async clear(): Promise<void> {
    for (const k of await this.keys()) await this.remove(k);
  }
}
