import type { DayStart } from './backup';
import { FORMAT_VERSION, type Data } from './data';
import { convert, type Converters } from './format';

/** The app's private storage. */
export type AppFiles = {
  /** `null` when there is no such file */
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  /** Atomically replaces `to` */
  rename(from: string, to: string): Promise<void>;
};

const DATA_FILE = 'hodinoid.json';

/**
 * `null` when nothing was stored yet. Throws rather than let an unreadable file be overwritten.
 * A file in an older format is first copied aside, as the next change replaces it.
 */
export async function readData(
  files: AppFiles,
  converters: Converters,
): Promise<{ data: Data; text: string } | null> {
  const text = await files.read(DATA_FILE);
  if (text === null) return null;
  const converted = convert(text, converters);
  if (converted === 'newer') throw new Error('The data is from a newer app');
  const { from, content } = converted;
  if (from !== FORMAT_VERSION) await replaceFile(files, `hodinoid-format-${from}.json`, text);
  return { data: content, text };
}

export const writeData = (files: AppFiles, data: Data) => writeJson(files, DATA_FILE, data);

const DAY_START_FILE = 'day-start.json';

/** `null` when there is none or it can't be read: the next change makes a new one */
export async function readDayStart(files: AppFiles): Promise<DayStart | null> {
  try {
    return JSON.parse((await files.read(DAY_START_FILE)) ?? 'null');
  } catch {
    return null;
  }
}

export const writeDayStart = (files: AppFiles, dayStart: DayStart | null) =>
  writeJson(files, DAY_START_FILE, dayStart);

export const writeJson = (files: AppFiles, name: string, content: unknown) =>
  replaceFile(files, name, JSON.stringify(content));

/** Replaces the whole file at once, never leaving it half written */
async function replaceFile(files: AppFiles, name: string, text: string): Promise<void> {
  const temporary = `${name}.tmp`;
  await files.write(temporary, text);
  await files.rename(temporary, name);
}
