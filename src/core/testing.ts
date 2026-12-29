import { openApp, type AppFiles, type BackupFolders, type Converters } from './index';

/**
 * Counts the steps of every write, private or in a folder, and breaks one: `crash` stops there for good,
 * as if the app was killed, `fail` fails that step only, `failOn` fails it and every later one.
 */
export class PowerCut {
  steps = 0;
  constructor(
    private readonly at = Infinity,
    private readonly mode: 'crash' | 'fail' | 'failOn' = 'crash',
  ) {}

  async step() {
    const step = this.steps++;
    if (this.mode === 'fail' ? step !== this.at : step < this.at) return;
    if (this.mode === 'crash') await new Promise(() => {});
    throw new Error('cut off');
  }
}


/** In-memory private storage. Survives a "restart": pass the same one to `startApp` again. */
export class MemoryFiles implements AppFiles {
  readonly contents = new Map<string, string>();
  /** Every operation in order, e.g. `write a.tmp`, `rename a.tmp a` */
  readonly log: string[] = [];
  /** Set to make the next operations of that kind fail */
  failing: 'write' | 'rename' | null = null;
  /** Set to make every write of this one file fail */
  failingName: string | null = null;
  power = new PowerCut();

  async read(name: string) {
    return this.contents.get(name) ?? null;
  }

  async write(name: string, text: string) {
    if (this.failing === 'write' || name === `${this.failingName}.tmp`) {
      // An interrupted write leaves part of the text behind
      this.contents.set(name, text.slice(0, 10));
      throw new Error('disk full');
    }
    await this.power.step();
    this.contents.set(name, text.slice(0, 10));
    await this.power.step();
    this.contents.set(name, text);
    this.log.push(`write ${name}`);
  }

  async rename(from: string, to: string) {
    const text = this.contents.get(from);
    if (this.failing === 'rename' || text === undefined) throw new Error('cannot rename');
    await this.power.step();
    this.contents.delete(from);
    this.contents.set(to, text);
    this.log.push(`rename ${from} ${to}`);
  }

  json(name: string) {
    return JSON.parse(this.contents.get(name) ?? 'null');
  }
}

/** In-memory picked folders, by URI. Survive a "restart" like `MemoryFiles`. */
export class MemoryFolders implements BackupFolders {
  /** Only the folders in here exist; delete one to make it vanish */
  readonly folders = new Map<string, Map<string, string>>([
    ['uri:a', new Map()],
    ['uri:b', new Map()],
  ]);
  /** Every finished write in order, e.g. `uri:a hodinoid-backup.json` */
  readonly log: string[] = [];
  /** Files whose writes stop halfway, e.g. `hodinoid-backup.json` */
  readonly failing = new Set<string>();
  /** Files that are there but can't be read */
  readonly unreadable = new Set<string>();
  power = new PowerCut();
  private readonly held = new Map<string, Promise<void>>();

  /** Makes every write to the folder wait until the returned function is called */
  hold(uri: string): () => void {
    let release = () => {};
    this.held.set(uri, new Promise((resolve) => (release = resolve)));
    return () => {
      this.held.delete(uri);
      release();
    };
  }

  private folder(uri: string) {
    const folder = this.folders.get(uri);
    if (!folder) throw new Error('no such folder');
    return folder;
  }

  async names(uri: string) {
    return [...this.folder(uri).keys()];
  }

  async read(uri: string, name: string) {
    const text = this.folder(uri).get(name);
    if (text === undefined || this.unreadable.has(name)) throw new Error('cannot read');
    return text;
  }

  async write(uri: string, name: string, text: string) {
    await this.power.step();
    this.folder(uri).set(name, '');
    await this.held.get(uri);
    if (this.failing.has(name)) {
      this.folder(uri).set(name, text.slice(0, 10));
      throw new Error('disk full');
    }
    await this.power.step();
    this.folder(uri).set(name, text);
    this.log.push(`${uri} ${name}`);
  }

  json(uri: string, name: string) {
    return JSON.parse(this.folder(uri).get(name) ?? 'null');
  }
}

export const FOLDER_A = { uri: 'uri:a', label: 'Documents/A' };
export const FOLDER_B = { uri: 'uri:b', label: 'Documents/B' };

/** Lets the Backup, which nothing waits for, finish or get as far as it can */
export const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

/** 28 December 2026, 18:20 in Prague (17:20 UTC) */
export const NOW = new Date(2026, 11, 28, 18, 20);

/** Starts the app core with faked edges. UUIDs are `<ids>-1`, `<ids>-2`, … in order of use. */
export async function startApp({
  files = new MemoryFiles(),
  folders = new MemoryFolders(),
  now = NOW,
  ids = 'id',
  phoneLanguage = 'cs',
  converters = undefined as Converters | undefined,
} = {}) {
  let last = 0;
  const clock = { now };
  const app = await openApp({
    files,
    folders,
    clock: () => clock.now,
    newId: () => `${ids}-${++last}`,
    phoneLanguage,
  }, converters);
  return { app, files, folders, clock };
}
