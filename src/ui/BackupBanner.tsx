import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMoment } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';
import { usePickFolder } from './usePickFolder';

/** Shown for as long as the Backup is off or failing */
export function BackupBanner() {
  const { state } = useApp().backup();
  // Here, as the choice must stay open when the banner goes away
  const picker = usePickFolder();
  const [last, setLast] = useState(state);
  // An old error must not come back with the next banner
  if (state !== last) {
    setLast(state);
    picker.clearError();
  }
  return (
    <>
      {(state === 'off' || state === 'failed') && <Banner key={state} state={state} picker={picker} />}
      {picker.choice}
    </>
  );
}

type BannerProps = { state: 'off' | 'failed'; picker: ReturnType<typeof usePickFolder> };

function Banner({ state, picker: { pick, picking, error } }: BannerProps) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const [retrying, setRetrying] = useState(false);
  const { lastBackup } = app.backup();

  async function retry() {
    setRetrying(true);
    await app.retryBackup();
    setRetrying(false);
  }

  const refused = error && (
    <Text accessibilityLiveRegion="polite" style={[styles.refused, { color: colors.error }]}>
      {error}
    </Text>
  );
  if (state === 'off') {
    return (
      <View style={[styles.off, { borderColor: colors.line }]}>
        <View style={styles.what}>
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
    <View style={[styles.failed, { backgroundColor: colors.errorFill }]}>
      <View style={styles.what}>
        <Icon name="warning" size={20} color={colors.error} />
        <Text accessibilityLiveRegion="polite" style={[styles.text, { color: colors.error }]}>
          {t.backupFailed(lastBackup && formatMoment(t, lastBackup))}
        </Text>
      </View>
      {refused}
      <View style={styles.actions}>
        <Action text={t.tryAgain} color={colors.error} disabled={busy} onPress={retry} />
        <Action text={t.pickAnotherFolder} color={colors.error} disabled={busy} onPress={pick} />
      </View>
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
  off: { marginHorizontal: 14, marginBottom: 6, borderTopWidth: 1, borderBottomWidth: 1 },
  failed: { paddingHorizontal: 14, paddingTop: 10, marginBottom: 6 },
  refused: { ...fonts.running, fontSize: 15, paddingVertical: 6 },
  what: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { ...fonts.running, flex: 1, fontSize: 15 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', columnGap: 24 },
  action: { minHeight: 48, justifyContent: 'center' },
  actionText: { ...fonts.condensed, fontSize: 18, fontWeight: '700' },
  disabled: { opacity: 0.4 },
});
