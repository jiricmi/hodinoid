import { memo, type RefObject } from 'react';
import { type HostInstance, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MonthId, MonthView } from '../core';
import { formatAmount, formatDuration } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { IconButton } from './IconButton';
import { Blends, type Pager } from './pagers';
import type { SplashParts } from './splashClock';
import { DURATION_TEXT, fonts, useColors } from './theme';

type Props = {
  months: Pager<MonthId>;
  view: (id: MonthId) => MonthView;
  splash: SplashParts | null;
  onSettings: () => void;
  onTimesheet: () => void;
};

/** Settings, the Month's total Duration and Amount to Invoice, always visible, and Timesheet */
export function BottomBar({ months, view, splash, onSettings, onTimesheet }: Props) {
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View
      ref={splash?.bar}
      style={[styles.bar, { backgroundColor: colors.accent, paddingBottom: insets.bottom + 10 }]}>
      <IconButton icon="settings" color={colors.onAccent} label={t.settings} onPress={onSettings} />
      <Pressable accessibilityRole="button" onPress={onTimesheet} style={styles.totals}>
        <Blends pager={months} style={styles.total}>
          {(id, current) => <Totals month={view(id)} durationRef={current ? splash?.total : undefined} />}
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

type TotalsProps = { month: MonthView; durationRef?: RefObject<HostInstance | null> };

/** Memoized for swipes */
const Totals = memo(function Totals({ month, durationRef }: TotalsProps) {
  const { currency } = useApp().settings();
  const t = useTexts();
  const colors = useColors();
  return (
    <>
      <Text ref={durationRef} style={[DURATION_TEXT, { color: colors.onAccent }]}>{formatDuration(month.totalMinutes)}</Text>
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
  amount: { ...fonts.condensed, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  enterRate: { textDecorationLine: 'underline' },
  button: { justifyContent: 'center', minHeight: 48, paddingHorizontal: 16 },
  buttonText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
});
