import { CorruptValueError, type Storage } from '../../storage/storage';

/** Storage that lives only in memory: used by tests so every page load starts clean. */
export class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  async read<T>(key: string): Promise<T | undefined> {
    const raw = this.values.get(key);
    if (raw === undefined) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new CorruptValueError(key);
    }
  }
  async write(key: string, value: unknown): Promise<void> {
    this.values.set(key, JSON.stringify(value));
  }
  async readText(key: string): Promise<string | undefined> {
    return this.values.get(key);
  }
  async writeText(key: string, text: string): Promise<void> {
    this.values.set(key, text);
  }
  async remove(key: string): Promise<void> {
    this.values.delete(key);
  }
  async keys(): Promise<string[]> {
    return [...this.values.keys()];
  }
  async clear(): Promise<void> {
    this.values.clear();
  }
}
