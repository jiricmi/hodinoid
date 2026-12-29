import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MonthView } from '../core';
import { formatDuration } from '../texts/format';
import { fonts, useColors } from './theme';

/** The Month's total Duration, always visible */
export function BottomBar({ month }: { month: MonthView }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.bar, { backgroundColor: colors.accent, paddingBottom: insets.bottom + 10 }]}>
      <View style={styles.totals}>
        <Text style={[styles.duration, { color: colors.onAccent }]}>
          {formatDuration(month.totalMinutes)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingTop: 10 },
  totals: { flex: 1 },
  duration: { ...fonts.condensed, fontSize: 34, fontWeight: '700' },
});
