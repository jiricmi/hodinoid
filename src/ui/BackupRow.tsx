import { StyleSheet, Text } from 'react-native';
import { formatMoment } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { Button } from './Button';
import { ErrorText } from './ErrorText';
import { FoldingRow } from './FoldingRow';
import { RestoreButton } from './RestoreButton';
import { fonts, useColors } from './theme';
import { usePickFolder } from './usePickFolder';

/** The Backup in Settings: the folder, the last successful write, "Change folder", "Restore from Backup…" */
export function BackupRow() {
  const t = useTexts();
  const colors = useColors();
  const { state, folder, lastBackup } = useApp().backup();
  const { pick, picking, error, choice } = usePickFolder();

  return (
    <FoldingRow icon="folder" label={t.backup} value={t[`backupState_${state}`]}>
      {folder && (
        <>
          <Text style={[styles.folder, { color: colors.text }]}>{folder}</Text>
          <Text style={[styles.last, { color: colors.muted }]}>
            {lastBackup ? t.lastBackup(formatMoment(t, lastBackup)) : t.noBackupYet}
          </Text>
        </>
      )}
      {error && <ErrorText text={error} />}
      <Button
        text={folder ? t.changeFolder : t.pickFolder}
        icon="folder"
        quiet
        disabled={picking}
        onPress={pick}
      />
      {folder && <RestoreButton picking={picking} onPickAnother={pick} />}
      {choice}
    </FoldingRow>
  );
}

const styles = StyleSheet.create({
  folder: { ...fonts.running, fontSize: 15, fontWeight: '600' },
  last: { ...fonts.running, fontSize: 14, marginTop: 2 },
});
