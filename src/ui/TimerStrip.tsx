import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDuration, formatStart } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { fonts, useColors } from './theme';
import { useTimer } from './useTimer';

/** The running Timer, right above the bottom bar. Render it only while one runs, as it keeps looking at the clock. */
export function TimerStrip({ onOpen }: { onOpen: () => void }) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const timer = useTimer();
  if (!timer) return null;

  const description = timer.description.trim() || t.noDescription;
  const since = t.since(formatStart(t, timer, app.today()));
  const time = formatDuration(timer.minutes);

  return (
    <View style={[styles.strip, { backgroundColor: colors.raised }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${description}, ${since}, ${time}`}
        accessibilityHint={t.timer}
        onPress={onOpen}
        style={styles.timer}>
        <View style={styles.what}>
          <Text numberOfLines={1} style={[styles.description, { color: colors.text }]}>{description}</Text>
          <Text style={[styles.since, { color: colors.muted }]}>{since}</Text>
        </View>
        <Text style={[styles.time, { color: colors.text }]}>{time}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  timer: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  what: { flex: 1, gap: 2 },
  description: { ...fonts.running, fontSize: 15 },
  since: { ...fonts.running, fontSize: 14 },
  time: { ...fonts.condensed, fontSize: 26, fontWeight: '700' },
});
