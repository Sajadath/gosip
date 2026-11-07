import { promises as fs } from "node:fs";
import path from "node:path";

function isNotFound(error: unknown) {
  return (error as NodeJS.ErrnoException)?.code === "ENOENT";
}

/**
 * A JSON file with an in-memory cache (reloaded only when the file's mtime changes),
 * atomic writes (temp file + rename) and serialized read-modify-write cycles.
 */
export class JsonStore<T> {
  private cache: T | null = null;
  private mtimeMs = -1;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly file: string,
    private readonly parse: (raw: unknown) => T,
    private readonly fallback: () => T,
  ) {}

  async read(): Promise<T> {
    try {
      const stat = await fs.stat(this.file);
      if (this.cache !== null && stat.mtimeMs === this.mtimeMs) return this.cache;
      const raw = await fs.readFile(this.file, "utf8");
      this.cache = this.parse(raw.trim() ? JSON.parse(raw) : undefined);
      this.mtimeMs = stat.mtimeMs;
    } catch (error) {
      if (!isNotFound(error)) throw error;
      this.cache = this.fallback();
      this.mtimeMs = -1;
    }
    return this.cache;
  }

  async exists() {
    try {
      await fs.access(this.file);
      return true;
    } catch {
      return false;
    }
  }

  private async write(value: T) {
    const dir = path.dirname(this.file);
    await fs.mkdir(dir, { recursive: true });
    const tmp = path.join(dir, `.${path.basename(this.file)}.${process.pid}.${Date.now()}.tmp`);
    await fs.writeFile(tmp, JSON.stringify(value, null, 2), "utf8");
    await fs.rename(tmp, this.file);
    this.cache = value;
    this.mtimeMs = (await fs.stat(this.file)).mtimeMs;
  }

  /**
   * Runs `task` exclusively. Return `{ value, result }` to persist `value`,
   * or `{ result }` alone to leave the file untouched.
   */
  update<R>(task: (current: T) => Promise<{ value?: T; result: R }> | { value?: T; result: R }): Promise<R> {
    const run = this.queue.then(async () => {
      const outcome = await task(await this.read());
      if (outcome.value !== undefined) await this.write(outcome.value);
      return outcome.result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}

/** One instance per key for the process lifetime, surviving dev hot reloads. */
export function singletonMap<V>(key: string): Map<string, V> {
  const store = globalThis as unknown as Record<string, Map<string, V> | undefined>;
  return (store[key] ??= new Map<string, V>());
}
