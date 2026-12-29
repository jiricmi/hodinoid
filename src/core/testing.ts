import { openApp, type AppFiles } from './index';

/** In-memory private storage. Survives a "restart": pass the same one to `startApp` again. */
export class MemoryFiles implements AppFiles {
  readonly contents = new Map<string, string>();
  /** Every operation in order, e.g. `write a.tmp`, `rename a.tmp a` */
  readonly log: string[] = [];
  /** Set to make the next operations of that kind fail */
  failing: 'write' | 'rename' | null = null;
  /** Set to make every write of this one file fail */
  failingName: string | null = null;

  async read(name: string) {
    return this.contents.get(name) ?? null;
  }

  async write(name: string, text: string) {
    if (this.failing === 'write' || name === `${this.failingName}.tmp`) {
      // An interrupted write leaves part of the text behind
      this.contents.set(name, text.slice(0, 10));
      throw new Error('disk full');
    }
    this.contents.set(name, text);
    this.log.push(`write ${name}`);
  }

  async rename(from: string, to: string) {
    const text = this.contents.get(from);
    if (this.failing === 'rename' || text === undefined) throw new Error('cannot rename');
    this.contents.delete(from);
    this.contents.set(to, text);
    this.log.push(`rename ${from} ${to}`);
  }

  json(name: string) {
    return JSON.parse(this.contents.get(name) ?? 'null');
  }
}

/** 28 December 2026, 18:20 in Prague (17:20 UTC) */
export const NOW = new Date(2026, 11, 28, 18, 20);

/** Starts the app core with faked edges. UUIDs are `<ids>-1`, `<ids>-2`, … in order of use. */
export async function startApp({
  files = new MemoryFiles(),
  now = NOW,
  ids = 'id',
  phoneLanguage = 'cs',
} = {}) {
  let last = 0;
  const clock = { now };
  const app = await openApp({
    files,
    clock: () => clock.now,
    newId: () => `${ids}-${++last}`,
    phoneLanguage,
  });
  return { app, files, clock };
}
