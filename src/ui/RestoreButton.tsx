import { useState } from 'react';
import type { FolderBackups } from '../core';
import { useApp, useTexts } from './AppContext';
import { BackupChoice } from './BackupChoice';
import { Button } from './Button';
import { ErrorText } from './ErrorText';

type Props = { picking: boolean; onPickAnother: () => void };

/** "Restore from Backup…" in Settings: from the folder in use */
export function RestoreButton({ picking, onPickAnother }: Props) {
  const app = useApp();
  const t = useTexts();
  const [looking, setLooking] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [found, setFound] = useState<FolderBackups | null>(null);

  async function look() {
    setLooking(true);
    const result = await app.folderBackups();
    setLooking(false);
    setUnreachable(!result.ok);
    if (result.ok) setFound(result.found);
  }

  return (
    <>
      {unreachable && <ErrorText text={t.unreachable} />}
      <Button text={t.restoreFrom} quiet disabled={looking || picking} onPress={look} />
      {found && (
        <BackupChoice
          title={t.restoreTitle}
          found={found}
          onChanged={setFound}
          picking={picking}
          onPickAnother={() => {
            setFound(null);
            onPickAnother();
          }}
          onClose={() => setFound(null)}
        />
      )}
    </>
  );
}
