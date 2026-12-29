import { useState } from 'react';
import { pickFolder } from '../adapters/backupFolders';
import { useApp, useTexts } from './AppContext';

/** Picking the Backup folder, the same from everywhere it is offered */
export function usePickFolder() {
  const app = useApp();
  const t = useTexts();
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<'holdsBackup' | 'unreachable' | 'notStored' | null>(null);

  async function pick() {
    setPicking(true);
    setProblem(null);
    try {
      const folder = await pickFolder();
      const result = folder && (await app.pickBackupFolder(folder));
      if (result && !result.ok) setProblem(result.reason);
    } catch {
      setProblem('unreachable');
    }
    setPicking(false);
  }

  /** `error` says why the last picked folder is not used */
  return { pick, picking, error: problem && t[problem] };
}
