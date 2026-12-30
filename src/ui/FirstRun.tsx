import { Image, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useTexts } from './AppContext';
import { Button } from './Button';
import { ErrorText } from './ErrorText';
import { fonts, useColors } from './theme';
import { usePickFolder } from './usePickFolder';

/** The only question before the app can be used */
export function FirstRun() {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { pick, picking, error, choice } = usePickFolder();

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
      ]}>
      <Image source={require('../../assets/icon.png')} style={styles.icon} />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {t.pickBackupFolder}
      </Text>
      <Text style={[styles.text, { color: colors.muted }]}>{t.backupExplained}</Text>
      {error && <ErrorText text={error} />}
      <Button text={t.pickFolder} icon="folder" disabled={picking} onPress={pick} />
      <Button text={t.notNow} quiet disabled={picking} onPress={() => app.skipBackup()} />
      {choice}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 24 },
  icon: { width: 84, height: 84 },
  title: { ...fonts.condensed, fontSize: 34, fontWeight: '700', marginTop: 20 },
  text: { ...fonts.running, fontSize: 16, lineHeight: 23, marginTop: 6, marginBottom: 6 },
});
