import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
// `File.move({ overwrite: true })` deletes the old file first; this one is an atomic rename
import { moveAsync } from 'expo-file-system/legacy';
import { getLocales } from 'expo-localization';
import { backupFolders } from './backupFolders';
import type { AppFiles, Edges } from '../core';

const appFile = (name: string) => new File(Paths.document, name);

const files: AppFiles = {
  async read(name) {
    const file = appFile(name);
    // `text()` would turn damaged bytes into odd characters; this rejects
    return file.exists ? new TextDecoder('utf-8', { fatal: true }).decode(await file.bytes()) : null;
  },
  async write(name, text) {
    await appFile(name).write(text);
  },
  async rename(from, to) {
    await moveAsync({ from: appFile(from).uri, to: appFile(to).uri });
  },
};

export const phoneEdges = (): Edges => ({
  files,
  folders: backupFolders,
  clock: () => new Date(),
  newId: randomUUID,
  phoneLanguage: getLocales()[0]?.languageTag ?? 'en',
});
