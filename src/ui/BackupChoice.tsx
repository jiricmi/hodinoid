import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BackupFile, Extent, FolderBackups, ReplaceResult } from '../core';
import { formatLongMoment } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Confirm } from './Confirm';
import { ErrorText } from './ErrorText';
import { fonts, useColors } from './theme';

type Props = {
  title: string;
  found: FolderBackups;
  /** The folder holds something else by now */
  onChanged: (found: FolderBackups) => void;
  picking: boolean;
  onPickAnother: () => void;
  /** Whether to offer keeping the app's data, if there is any */
  canKeep?: boolean;
  onClose: () => void;
};

/** The sheet with the Backups in a folder: Restore one, or keep the app's data, or pick another folder */
export function BackupChoice({ title, found, onChanged, picking, onPickAnother, canKeep = false, onClose }: Props) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const [confirming, setConfirming] = useState<BackupFile['file'] | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<Exclude<ReplaceResult, { ok: true }>['reason'] | null>(null);
  const { folder, files, blocked } = found;
  const busy = picking || working;
  const chosen = files.find(({ file }) => file === confirming);
  const offersKeep = canKeep && !blocked && found.app !== null;

  async function replace(action: Promise<ReplaceResult>) {
    setConfirming(null);
    setProblem(null);
    setWorking(true);
    const result = await action;
    setWorking(false);
    if (result.ok) return onClose();
    setProblem(result.reason);
    if (result.reason === 'changed') onChanged(result.found);
  }

  const extent = ({ writtenAt, entries }: Extent) =>
    `${formatLongMoment(t, writtenAt)} · ${t.entries(entries)}`;

  return (
    <BottomSheet title={title} onClose={() => !working && onClose()}>
      <Text style={[styles.folder, { color: colors.muted }]}>{folder.label}</Text>
      {files.map((file) => (
        <View key={file.file} style={[styles.row, { borderColor: colors.line }]}>
          <View style={styles.what}>
            <Text style={[styles.name, { color: colors.text }]}>{t[`backupFile_${file.file}`]}</Text>
            <Text style={[styles.extent, { color: file.state === 'readable' ? colors.muted : colors.error }]}>
              {file.state === 'readable' ? extent(file) : t[`backupFile_${file.state}`]}
            </Text>
          </View>
          {file.state === 'readable' && !blocked && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t.restore}: ${t[`backupFile_${file.file}`]}`}
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={() => setConfirming(file.file)}
              style={[styles.restore, { backgroundColor: colors.accent, opacity: busy ? 0.4 : 1 }]}>
              <Text style={[styles.restoreText, { color: colors.onAccent }]}>{t.restore}</Text>
            </Pressable>
          )}
        </View>
      ))}
      {canKeep && found.app && (
        <View style={[styles.row, { borderColor: colors.line }]}>
          <View style={styles.what}>
            <Text style={[styles.name, { color: colors.text }]}>{t.dataInApp}</Text>
            <Text style={[styles.extent, { color: colors.muted }]}>{extent(found.app)}</Text>
          </View>
        </View>
      )}
      {files.length === 0 && (
        <Text style={[styles.note, { color: colors.text }]}>{t.noBackupInFolder}</Text>
      )}
      {blocked && <ErrorText text={t[`blocked_${blocked}`]} />}
      {problem && <ErrorText text={problem === 'changed' ? t.folderChanged : t[problem]} />}
      {offersKeep && (
        <>
          <Button text={t.keepData} quiet disabled={busy} onPress={() => replace(app.keepData(found))} />
          <Text style={[styles.note, { color: colors.muted }]}>{t.keepDataExplained}</Text>
        </>
      )}
      {(canKeep || blocked) && (
        <Button text={t.pickAnotherFolder} icon="folder" quiet disabled={busy} onPress={onPickAnother} />
      )}
      {confirming && (
        <Confirm
          title={t.restoreQuestion}
          text={[
            chosen?.state === 'readable' && `${t[`backupFile_${chosen.file}`]} · ${extent(chosen)}`,
            t.restoreExplained,
            found.app && t.replacedIsKept,
          ].filter(Boolean).join('\n')}
          warning={chosen?.state === 'readable' && chosen.loses ? t.restoreLoses(extent(chosen.loses)) : undefined}
          action={t.restore}
          onConfirm={() => replace(app.restore(found, confirming))}
          onCancel={() => setConfirming(null)}
        />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  folder: { ...fonts.running, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 8, borderBottomWidth: 1 },
  what: { flex: 1 },
  name: { ...fonts.running, fontSize: 16, fontWeight: '600' },
  extent: { ...fonts.running, fontSize: 14, marginTop: 2 },
  restore: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  restoreText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
  note: { ...fonts.running, fontSize: 14, marginTop: 6 },
});
