import { isEmpty, type Data, type Day } from './data';
import { normalize } from './entry';
import { parseBackup } from './format';
import type { BackupRecord, PickedFolder } from './phone';

/** The folders picked on the phone, by URI. A slow one holds up only the Backup. */
export type BackupFolders = {
  /** The names of everything in the folder. Rejects unless it was listed in full. */
  names(uri: string): Promise<string[]>;
  /** Rejects when the file isn't there or can't be read */
  read(uri: string, name: string): Promise<string>;
  /** Replaces the whole file, creating it under exactly this name if it isn't there */
  write(uri: string, name: string, text: string): Promise<void>;
};

export const CURRENT_FILE = 'hodinoid-backup.json';
export const PREVIOUS_FILE = 'hodinoid-backup-previous.json';

/** A Backup file in a folder. `newer`: from a newer app. `text` is `null` when the file can't even be read. */
type FoundFile = { text: string | null; backup: Data | 'unreadable' | 'newer' };

/** Both Backup files in a folder, `null` where there is none */
export type FoundFiles = { current: FoundFile | null; previous: FoundFile | null };

/** Rejects when the folder can't be listed */
export async function findBackups(folders: BackupFolders, uri: string): Promise<FoundFiles> {
  const names = await folders.names(uri);
  const find = async (name: string): Promise<FoundFile | null> => {
    if (!names.includes(name)) return null;
    const text = await folders.read(uri, name).catch(() => null);
    return { text, backup: text === null ? 'unreadable' : parseBackup(text) };
  };
  return { current: await find(CURRENT_FILE), previous: await find(PREVIOUS_FILE) };
}

/** The file's content if it is a Backup worth keeping */
export const goodText = (file: FoundFile | null): string | null =>
  file && typeof file.backup === 'object' && !isEmpty(file.backup) ? file.text : null;

/** Whether the app with this data can write over what is in a folder without asking */
export function canCarryOn({ current, previous }: FoundFiles, data: Data, inUse: boolean): boolean {
  const files = [current, previous].flatMap((file) => (file ? [file.backup] : []));
  if (files.includes('newer')) return false;
  const isOwn = (found: FoundFile['backup']) => {
    // In the folder in use a damaged file is a write of ours that failed halfway
    if (typeof found === 'string') return inUse;
    return found.installId === data.installId && (!isEmpty(data) || isEmpty(found));
  };
  // The previous Backup may rightly hold another install's data, once it was replaced by the app's
  return isEmpty(data) ? files.every(isOwn) : files.slice(0, 1).every(isOwn);
}

/** How much there is and when it last changed, `YYYY-MM-DDTHH:MM:SSZ` */
export type Extent = { entries: number; writtenAt: string };

export type BackupFile = {
  file: 'current' | 'previous';
  /** What the file held when it was looked at; tells whether it has changed since */
  text: string | null;
} & (
  | ({
      state: 'readable';
      /** The current Backup, when Restoring this file would overwrite it and it holds something found nowhere else */
      loses: Extent | null;
    } & Extent)
  | { state: 'unreadable' | 'newer' }
);

/** What is in a folder, for choosing what to do with it */
export type FolderBackups = {
  folder: PickedFolder;
  /** Those there are, the current one first */
  files: BackupFile[];
  /** The app's own data; `null` when it is empty */
  app: Extent | null;
  /**
   * Why nothing here can be Restored or overwritten: a file is from a newer app, or none is readable.
   * Only another folder helps then.
   */
  blocked: 'newer' | 'unreadable' | null;
};

export function describeFolder(folder: PickedFolder, found: FoundFiles, data: Data): FolderBackups {
  function lostWith(restored: Data): Extent | null {
    const current = found.current?.backup;
    if (typeof current !== 'object') return null;
    // The app's data is kept as the previous Backup
    const kept = new Set([restored, data].flatMap(partsOf));
    return partsOf(current).every((part) => kept.has(part)) ? null : extentOf(current);
  }
  const files = (['current', 'previous'] as const).flatMap((file): BackupFile[] => {
    if (!found[file]) return [];
    const { text, backup } = found[file];
    if (typeof backup === 'string') return [{ file, text, state: backup }];
    const loses = file === 'previous' ? lostWith(backup) : null;
    return [{ file, text, state: 'readable', ...extentOf(backup), loses }];
  });
  const has = (state: BackupFile['state']) => files.some((file) => file.state === state);
  const blocked = has('newer') ? 'newer' : has('unreadable') && !has('readable') ? 'unreadable' : null;
  return { folder, files, app: isEmpty(data) ? null : extentOf(data), blocked };
}

/** Every Month, Expense, Deduction and Entry, comparable as text */
const partsOf = ({ months, entries }: Data): string[] => [
  ...months.map(({ month, hourlyRate, invoiced }) => JSON.stringify([month, hourlyRate, invoiced])),
  ...months.flatMap(({ month, expensesAndDeductions }) =>
    expensesAndDeductions.map(({ id, kind, description, amount }) =>
      JSON.stringify([month, id, kind, description.trim(), amount]),
    ),
  ),
  ...entries.map((entry) => JSON.stringify([entry.id, normalize(entry)])),
];

const extentOf = ({ entries, writtenAt }: Data): Extent => ({ entries: entries.length, writtenAt });

/** Whether the folder still holds what was shown */
export const isUnchanged = (now: FolderBackups, shown: FolderBackups) =>
  now.files.length === shown.files.length &&
  now.files.every(({ file, text }, i) => file === shown.files[i]?.file && text === shown.files[i].text);

/** The data as it was before the first change of `day`, maybe in an older format; `null` when it needs no copy */
export type DayStart = { day: Day; data: Data | null };

type Source = {
  folders: BackupFolders;
  /** Runs one task at a time in a folder; rejects if it can't */
  inFolder: (uri: string, task: () => Promise<void>) => Promise<void>;
  now: () => string;
  /** What to back up, asked for right before each write */
  latest: () => { data: Data; dayStart: DayStart | null };
  record: () => BackupRecord | null;
  onProgress: (record: BackupRecord) => void;
};

/**
 * Returns the function that brings the Backup in the picked folder up to date. Never rejects.
 * Called during a write it makes sure another one follows. Folders don't wait for each other.
 */
export function keepBackup({ folders, inFolder, now, latest, record, onProgress }: Source): () => Promise<void> {
  const running = new Map<string, { again: boolean; done: Promise<void> }>();

  /** Notes the progress, unless another folder was picked meanwhile */
  function note(uri: string, progress: Partial<BackupRecord>) {
    const current = record();
    if (current?.folder.uri === uri) onProgress({ ...current, ...progress });
  }

  async function writeFiles(uri: string) {
    const { data, dayStart } = latest();
    // First, and alone if it fails: an interrupted write can then damage only one of the files
    if (dayStart?.data && record()?.previousFrom !== dayStart.day) {
      await folders.write(uri, PREVIOUS_FILE, JSON.stringify(dayStart.data));
      note(uri, { previousFrom: dayStart.day });
    }
    await folders.write(uri, CURRENT_FILE, JSON.stringify(data));
    note(uri, { lastBackup: now(), failed: false });
  }

  const writeOnce = (uri: string) =>
    inFolder(uri, () => writeFiles(uri)).catch(() => note(uri, { failed: true }));

  return () => {
    const uri = record()?.folder.uri;
    if (uri === undefined) return Promise.resolve();
    const already = running.get(uri);
    if (already) {
      already.again = true;
      return already.done;
    }
    const run = { again: true, done: Promise.resolve() };
    running.set(uri, run);
    run.done = (async () => {
      while (run.again && record()?.folder.uri === uri) {
        run.again = false;
        await writeOnce(uri);
      }
      running.delete(uri);
    })();
    return run.done;
  };
}
