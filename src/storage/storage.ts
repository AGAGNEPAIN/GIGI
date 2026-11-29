/** Key-value (JSON) storage interface. The engine never depends on it. */
export interface Storage {
  /** Parsed value, or undefined when the key is absent. Throws CorruptValueError when the stored text is not valid JSON. */
  read<T = unknown>(key: string): Promise<T | undefined>;
  write(key: string, value: unknown): Promise<void>;
  /** Raw stored text (used to keep a copy of anything unreadable before it can be overwritten). */
  readText(key: string): Promise<string | undefined>;
  writeText(key: string, text: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}

/** The stored text exists but is not valid JSON. It is never treated as "missing". */
export class CorruptValueError extends Error {
  constructor(readonly key: string) {
    super(`Stored value is not valid JSON (${key})`);
  }
}
