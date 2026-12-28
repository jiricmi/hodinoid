import { useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDuration } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { EntryForm } from './EntryForm';
import { fonts, useColors } from './theme';

/** Today's Entries and a form; the Month calendar (#14) replaces this */
export function TodayScreen() {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  useRenderOnReturn();

  const today = app.today();
  const view = app.month(today.slice(0, 7)).days.find(({ day }) => day === today);

  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.screen,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 },
      ]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t.today}</Text>
        <Text style={[styles.title, { color: colors.accent }]}>
          {formatDuration(view?.totalMinutes ?? 0)}
        </Text>
      </View>
      <View style={{ borderTopWidth: 4, borderColor: colors.text }}>
        {view?.entries.map((entry) => (
          <View key={entry.id} style={[styles.row, { borderColor: colors.line }]}>
            <Text style={[styles.description, { color: colors.text }]}>{entry.description}</Text>
            <Text style={[styles.duration, { color: colors.text }]}>
              {formatDuration(entry.minutes)}
            </Text>
          </View>
        ))}
      </View>
      <Text style={[styles.section, { color: colors.text }]}>{t.addEntry}</Text>
      <EntryForm day={today} />
    </ScrollView>
  );
}

/** The date may have changed while the app was in the background */
function useRenderOnReturn() {
  const [, setReturns] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', () => setReturns((n) => n + 1));
    return () => subscription.remove();
  }, []);
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 10 },
  title: { ...fonts.condensed, fontSize: 34, fontWeight: '700' },
  section: { ...fonts.condensed, fontSize: 20, fontWeight: '700', marginTop: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  description: { ...fonts.running, flex: 1, fontSize: 15 },
  duration: { ...fonts.condensed, fontSize: 22, fontWeight: '700' },
});
