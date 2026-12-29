import { FORMAT_VERSION, type Data } from './data';

/** The app's private storage. */
export type AppFiles = {
  /** `null` when there is no such file */
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  /** Atomically replaces `to` */
  rename(from: string, to: string): Promise<void>;
};

const DATA_FILE = 'hodinoid.json';

/** `null` when nothing was stored yet. Throws rather than let an unreadable file be overwritten. */
export async function readData(files: AppFiles): Promise<Data | null> {
  const text = await files.read(DATA_FILE);
  if (text === null) return null;
  const data = JSON.parse(text);
  if (data?.formatVersion !== FORMAT_VERSION) {
    throw new Error(`Unknown data format version: ${data?.formatVersion}`);
  }
  return data;
}

export const writeData = (files: AppFiles, data: Data) => writeJson(files, DATA_FILE, data);

/** Replaces the whole file at once, never leaving it half written */
export async function writeJson(files: AppFiles, name: string, content: unknown): Promise<void> {
  const temporary = `${name}.tmp`;
  await files.write(temporary, JSON.stringify(content));
  await files.rename(temporary, name);
}
