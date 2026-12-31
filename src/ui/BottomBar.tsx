import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MonthId, MonthView } from '../core';
import { formatAmount, formatDuration } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { IconButton } from './IconButton';
import { Blends, type Pager } from './pagers';
import { fonts, useColors } from './theme';

type Props = { months: Pager<MonthId>; view: (id: MonthId) => MonthView; onSettings: () => void; onTimesheet: () => void };

/** Settings, the Month's total Duration and Amount to Invoice, always visible, and Timesheet */
export function BottomBar({ months, view, onSettings, onTimesheet }: Props) {
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.bar, { backgroundColor: colors.accent, paddingBottom: insets.bottom + 10 }]}>
      <IconButton icon="settings" color={colors.onAccent} label={t.settings} onPress={onSettings} />
      <Pressable accessibilityRole="button" onPress={onTimesheet} style={styles.totals}>
        <Blends pager={months} style={styles.total}>
          {(id) => <Totals month={view(id)} />}
        </Blends>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={onTimesheet}
        style={[styles.button, { backgroundColor: colors.onAccent }]}>
        <Text style={[styles.buttonText, { color: colors.accent }]}>{t.timesheet}</Text>
      </Pressable>
    </View>
  );
}

/** Memoized for swipes */
const Totals = memo(function Totals({ month }: { month: MonthView }) {
  const { currency } = useApp().settings();
  const t = useTexts();
  const colors = useColors();
  return (
    <>
      <Text style={[styles.duration, { color: colors.onAccent }]}>{formatDuration(month.totalMinutes)}</Text>
      {month.opened && (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.amount, !month.amount && styles.enterRate, { color: colors.onAccent }]}>
          {month.amount ? formatAmount(t, month.amount, currency) : t.enterRate}
        </Text>
      )}
    </>
  );
});

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6, paddingRight: 14, paddingTop: 10 },
  // As high with the Amount as without it
  totals: { flex: 1, height: 60 },
  total: { justifyContent: 'center' },
  duration: { ...fonts.condensed, fontSize: 34, lineHeight: 36, fontWeight: '700' },
  amount: { ...fonts.condensed, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  enterRate: { textDecorationLine: 'underline' },
  button: { justifyContent: 'center', minHeight: 48, paddingHorizontal: 16 },
  buttonText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
