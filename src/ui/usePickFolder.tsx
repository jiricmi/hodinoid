import { useState } from 'react';
import { pickFolder } from '../adapters/backupFolders';
import type { FolderBackups } from '../core';
import { useApp, useTexts } from './AppContext';
import { BackupChoice } from './BackupChoice';

/** Picking the Backup folder, the same from everywhere it is offered. Render `choice`. */
export function usePickFolder() {
  const app = useApp();
  const t = useTexts();
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<'unreachable' | 'notStored' | null>(null);
  /** The picked folder, if it holds a Backup and what to do with it isn't decided yet */
  const [found, setFound] = useState<FolderBackups | null>(null);

  async function pick() {
    setPicking(true);
    setProblem(null);
    try {
      const folder = await pickFolder();
      const result = folder && (await app.pickBackupFolder(folder));
      if (result) setFound(!result.ok && result.reason === 'holdsBackup' ? result.found : null);
      if (result && !result.ok && result.reason !== 'holdsBackup') setProblem(result.reason);
    } catch {
      setFound(null);
      setProblem('unreachable');
    }
    setPicking(false);
  }

  const choice = found && (
    <BackupChoice
      title={t.folderHoldsBackup}
      found={found}
      onChanged={setFound}
      picking={picking}
      onPickAnother={pick}
      canKeep
      onClose={() => setFound(null)}
    />
  );
  /** `error` says why the last picked folder is not used */
  return { pick, picking, error: problem && t[problem], clearError: () => setProblem(null), choice };
}
