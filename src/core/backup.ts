import { FORMAT_VERSION, isEmpty, type Data, type Day } from './data';
import type { BackupRecord } from './phone';

/** The folders picked on the phone, by URI. A slow one holds up only the Backup. */
export type BackupFolders = {
  /** The names of everything in the folder. Rejects unless it was listed in full. */
  names(uri: string): Promise<string[]>;
  /** Rejects when the file isn't there or can't be read */
  read(uri: string, name: string): Promise<string>;
  /** Replaces the whole file, creating it under exactly this name if it isn't there */
  write(uri: string, name: string, text: string): Promise<void>;
};

const CURRENT_FILE = 'hodinoid-backup.json';
const PREVIOUS_FILE = 'hodinoid-backup-previous.json';

/** A Backup file in a folder: `null` when there is none, `newer` when it is from a newer app */
export type FoundBackup = null | Data | 'unreadable' | 'newer';

/** Both Backup files in a folder. Rejects when the folder can't be listed. */
export async function findBackups(folders: BackupFolders, uri: string) {
  const names = await folders.names(uri);
  const find = async (name: string): Promise<FoundBackup> => {
    if (!names.includes(name)) return null;
    try {
      return parseBackup(await folders.read(uri, name));
    } catch {
      return 'unreadable';
    }
  };
  return { current: await find(CURRENT_FILE), previous: await find(PREVIOUS_FILE) };
}

/** Only as deep as telling whose Backup it is needs; not enough to Restore from */
function parseBackup(text: string): FoundBackup {
  const backup = JSON.parse(text);
  if (backup?.formatVersion > FORMAT_VERSION) return 'newer';
  const readable =
    backup?.formatVersion === FORMAT_VERSION &&
    typeof backup.installId === 'string' &&
    Array.isArray(backup.months) &&
    Array.isArray(backup.entries);
  return readable ? backup : 'unreadable';
}

/** Whether the app with this data can write over what is in a folder without asking */
export function canCarryOn(
  { current, previous }: { current: FoundBackup; previous: FoundBackup },
  data: Data,
  inUse: boolean,
): boolean {
  const files = [current, previous].filter((found) => found !== null);
  if (files.includes('newer')) return false;
  const isOwn = (found: Data | 'unreadable' | 'newer') => {
    // In the folder in use a damaged file is a write of ours that failed halfway
    if (typeof found === 'string') return inUse;
    return found.installId === data.installId && (!isEmpty(data) || isEmpty(found));
  };
  // The previous Backup may rightly hold another install's data, once it was replaced by the app's
  return isEmpty(data) ? files.every(isOwn) : files.slice(0, 1).every(isOwn);
}

/** The data as it was before the first change of `day`; `null` when nothing was stored yet */
export type DayStart = { day: Day; data: Data | null };

type Source = {
  folders: BackupFolders;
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
export function keepBackup({ folders, now, latest, record, onProgress }: Source): () => Promise<void> {
  const running = new Map<string, { again: boolean; done: Promise<void> }>();

  /** Notes the progress, unless another folder was picked meanwhile */
  function note(uri: string, progress: Partial<BackupRecord>) {
    const current = record();
    if (current?.folder.uri === uri) onProgress({ ...current, ...progress });
  }

  async function writeOnce(uri: string) {
    const { data, dayStart } = latest();
    try {
      // First, and alone if it fails: an interrupted write can then damage only one of the files
      if (dayStart?.data && record()?.previousFrom !== dayStart.day) {
        await folders.write(uri, PREVIOUS_FILE, JSON.stringify(dayStart.data));
        note(uri, { previousFrom: dayStart.day });
      }
      await folders.write(uri, CURRENT_FILE, JSON.stringify(data));
      note(uri, { lastBackup: now(), failed: false });
    } catch {
      note(uri, { failed: true });
    }
  }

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
