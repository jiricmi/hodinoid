import type { Day } from './data';
import { writeJson, type AppFiles } from './store';
import { isTimer, type Timer } from './timer';

export type EntryMode = 'timeRange' | 'duration';

/** A folder as the system picker gave it */
export type PickedFolder = {
  uri: string;
  /** Shown to the user, e.g. `Documents/Hodinoid` */
  label: string;
};

/** How the Backup in the picked folder is doing */
export type BackupRecord = {
  folder: PickedFolder;
  /** When the last successful one was written into this folder, UTC */
  lastBackup: string | null;
  /** Whether the last attempt failed */
  failed: boolean;
  /** The day whose start the previous Backup in this folder holds */
  previousFrom: Day | null;
};

/** What belongs to this phone only: never in the data file, never backed up */
export type PhoneState = {
  /** The last used mode of the Entry form */
  entryMode: EntryMode;
  /** Whether the first run's question for a Backup folder was answered */
  folderAsked: boolean;
  /** `null` while the Backup is off */
  backup: BackupRecord | null;
  /** `null` while none runs */
  timer: Timer | null;
};

const PHONE_FILE = 'phone.json';

/** Falls back to the defaults: nothing here is worth stopping the start */
export async function readPhoneState(files: AppFiles): Promise<PhoneState> {
  let stored: Partial<PhoneState> | null = null;
  try {
    stored = JSON.parse((await files.read(PHONE_FILE)) ?? 'null');
  } catch {}
  return {
    entryMode: stored?.entryMode === 'duration' ? 'duration' : 'timeRange',
    folderAsked: stored?.folderAsked === true,
    backup: typeof stored?.backup?.folder?.uri === 'string' ? stored.backup : null,
    timer: isTimer(stored?.timer) ? stored.timer : null,
  };
}

export const writePhoneState = (files: AppFiles, state: PhoneState) =>
  writeJson(files, PHONE_FILE, state);
