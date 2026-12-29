import { requireNativeModule } from 'expo';
import { Directory } from 'expo-file-system';
import type { BackupFolders, PickedFolder } from '../core';

/** Our own module in modules/backup-folder; expo-file-system reports a folder it can't list as empty */
const native = requireNativeModule<BackupFolders & { label(uri: string): Promise<string> }>('BackupFolder');

export const backupFolders: BackupFolders = {
  names: (uri) => native.names(uri),
  read: (uri, name) => native.read(uri, name),
  write: (uri, name, text) => native.write(uri, name, text),
};

/** Opens the system picker, which also grants access for good. `null` when the user backed out. */
export async function pickFolder(): Promise<PickedFolder | null> {
  let uri: string;
  try {
    uri = (await Directory.pickDirectoryAsync()).uri;
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_PICKER_CANCELLED') return null;
    throw error;
  }
  return { uri, label: await native.label(uri) };
}
