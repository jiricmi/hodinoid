import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMoment } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { ErrorText } from './ErrorText';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';
import { usePickFolder } from './usePickFolder';

/** Shown for as long as the Backup is off or failing */
export function BackupBanner() {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const { pick, picking, error } = usePickFolder();
  const [retrying, setRetrying] = useState(false);
  const { state, lastBackup } = app.backup();
  if (state === 'on') return null;

  async function retry() {
    setRetrying(true);
    await app.retryBackup();
    setRetrying(false);
  }

  const refused = error && (
    <View style={styles.refused}>
      <ErrorText text={error} />
    </View>
  );
  if (state === 'off') {
    return (
      <View>
        <View style={[styles.off, { borderColor: colors.line }]}>
          <Icon name="folder" size={20} color={colors.text} />
          <Text style={[styles.text, { color: colors.text }]}>{t.backupIsOff}</Text>
          <Action text={t.pickFolder} color={colors.accent} disabled={picking} onPress={pick} />
        </View>
        {refused}
      </View>
    );
  }
  const busy = picking || retrying;
  return (
    <View>
      <View style={[styles.failed, { backgroundColor: colors.errorFill }]}>
        <View style={styles.what}>
          <Icon name="warning" size={20} color={colors.error} />
          <Text accessibilityLiveRegion="polite" style={[styles.text, { color: colors.error }]}>
            {t.backupFailed(lastBackup && formatMoment(t, lastBackup))}
          </Text>
        </View>
        <View style={styles.actions}>
          <Action text={t.tryAgain} color={colors.error} disabled={busy} onPress={retry} />
          <Action text={t.pickAnotherFolder} color={colors.error} disabled={busy} onPress={pick} />
        </View>
      </View>
      {refused}
    </View>
  );
}

type ActionProps = { text: string; color: string; disabled: boolean; onPress: () => void };

const Action = ({ text, color, disabled, onPress }: ActionProps) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={onPress}
    style={[styles.action, disabled && styles.disabled]}>
    <Text style={[styles.actionText, { color }]}>{text}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  off: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  failed: { paddingHorizontal: 14, paddingTop: 10, marginBottom: 6 },
  refused: { paddingHorizontal: 14, marginBottom: 6 },
  what: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { ...fonts.running, flex: 1, fontSize: 15 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', columnGap: 24 },
  action: { minHeight: 48, justifyContent: 'center' },
  actionText: { ...fonts.condensed, fontSize: 18, fontWeight: '700' },
  disabled: { opacity: 0.4 },
});
