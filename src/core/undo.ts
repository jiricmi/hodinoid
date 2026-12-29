import { PREVIOUS_FILE, type BackupFolders } from './backup';
import { writeJson, type AppFiles } from './store';

/** A Restore that is about to overwrite the previous Backup, which may be the very one being Restored */
type Started = {
  uri: string;
  /** The previous Backup it overwrites */
  text: string;
  /** What the app's own file holds once the Restore is done */
  next: string;
};

const UNDO_FILE = 'undo-restore.json';

/**
 * Remembers the overwritten previous Backup in private storage until the Restore is done,
 * so that it can be put back after a failure or a crash. `own` is what the app's own file holds.
 */
export async function openUndo(files: AppFiles, folders: BackupFolders, own: string | null) {
  const stored = await readStarted(files);
  let started = stored.filter(({ next }) => next !== own);
  /** Whether the file still has a Restore that is over */
  let stale = started.length < stored.length;
  let queue: Promise<unknown> = Promise.resolve();

  function save(): Promise<void> {
    const saved = queue.then(async () => {
      await writeJson(files, UNDO_FILE, started);
      stale = false;
    });
    queue = saved.catch(() => {});
    return saved;
  }

  const undo = {
    uris: () => started.map(({ uri }) => uri),

    async start(restore: Started): Promise<void> {
      const others = () => started.filter(({ uri }) => uri !== restore.uri);
      const before = started.filter(({ uri }) => uri === restore.uri);
      started = [...others(), restore];
      try {
        await save();
      } catch (error) {
        started = [...others(), ...before];
        throw error;
      }
    },

    /** Once the app's own file is written the overwritten Backup must never be put back */
    async done(uri: string): Promise<void> {
      if (!undo.uris().includes(uri)) return;
      started = started.filter((restore) => restore.uri !== uri);
      stale = true;
      await save().catch(() => {});
    },

    /** Has to succeed before the app's own file changes again: it tells whether the Restore got done */
    async forgetDone(): Promise<void> {
      if (stale) await save();
    },

    /** Rejects when the folder can't be written to; nothing else may be written there before */
    async putBack(uri: string): Promise<void> {
      const restore = started.find((s) => s.uri === uri);
      if (!restore) return;
      await folders.write(uri, PREVIOUS_FILE, restore.text);
      await undo.done(uri);
    },
  };
  return undo;
}

async function readStarted(files: AppFiles): Promise<Started[]> {
  try {
    return JSON.parse((await files.read(UNDO_FILE)) ?? '[]');
  } catch {
    return [];
  }
}
