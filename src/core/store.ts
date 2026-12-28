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
const TEMPORARY_FILE = `${DATA_FILE}.tmp`;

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

export async function writeData(files: AppFiles, data: Data): Promise<void> {
  await files.write(TEMPORARY_FILE, JSON.stringify(data));
  await files.rename(TEMPORARY_FILE, DATA_FILE);
}
