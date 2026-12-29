import { writeJson, type AppFiles } from './store';

export type EntryMode = 'timeRange' | 'duration';

/** What belongs to this phone only: never in the data file, never backed up */
export type PhoneState = {
  /** The last used mode of the Entry form */
  entryMode: EntryMode;
};

const PHONE_FILE = 'phone.json';

/** Falls back to the defaults: nothing here is worth stopping the start */
export async function readPhoneState(files: AppFiles): Promise<PhoneState> {
  let stored: Partial<PhoneState> | null = null;
  try {
    stored = JSON.parse((await files.read(PHONE_FILE)) ?? 'null');
  } catch {}
  return { entryMode: stored?.entryMode === 'duration' ? 'duration' : 'timeRange' };
}

export const writePhoneState = (files: AppFiles, state: PhoneState) =>
  writeJson(files, PHONE_FILE, state);
