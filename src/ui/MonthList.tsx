import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MonthId } from '../core';
import { formatAmount, formatDuration, formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';
import { fonts, useColors } from './theme';

type Props = { onSelect: (month: MonthId) => void; onClose: () => void };

/** The sheet with the opened Months */
export function MonthList({ onSelect, onClose }: Props) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const { currency } = app.settings();

  return (
    <BottomSheet title={t.months} onClose={onClose}>
      {app.monthList().map(({ month, totalMinutes, amount, invoiced }) => (
        <Pressable
          key={month}
          accessibilityRole="button"
          onPress={() => onSelect(month)}
          style={[styles.row, { borderColor: colors.line }]}>
          <View style={styles.name}>
            <Text style={[styles.month, { color: colors.text }]}>{formatMonth(t, month)}</Text>
            {invoiced && (
              <View style={styles.invoiced}>
                <Icon name="check" size={16} color={colors.accent} />
                <Text style={[styles.mark, { color: colors.muted }]}>{t.invoiced}</Text>
              </View>
            )}
          </View>
          <View style={styles.totals}>
            <Text style={[styles.duration, { color: colors.text }]}>
              {formatDuration(totalMinutes)}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.amount, { color: colors.muted }]}>
              {amount ? formatAmount(t, amount, currency) : t.noValue}
            </Text>
          </View>
        </Pressable>
      ))}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, borderBottomWidth: 1 },
  name: { flex: 1 },
  month: { ...fonts.running, fontSize: 16, fontWeight: '600' },
  invoiced: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mark: { ...fonts.running, fontSize: 14 },
  totals: { maxWidth: '55%', alignItems: 'flex-end' },
  duration: { ...fonts.condensed, fontSize: 22, fontWeight: '700' },
  amount: { ...fonts.condensed, fontSize: 16 },
});
