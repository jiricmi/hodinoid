import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CalendarDay, Day, MonthView } from '../core';
import { formatDay, formatDuration } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { fonts, useColors } from './theme';

const ROW = 53;
/** 6 weeks, the most a Month takes, and the space below them */
const HEIGHT = 6 * ROW + 12;

/** The frame of a calendar: weekday names, and below them room for any Month, so that its height never changes */
export function Calendar({ children }: { children: ReactNode }) {
  const t = useTexts();
  const colors = useColors();

  return (
    <View style={styles.calendar}>
      <View style={styles.week}>
        {[0, 1, 2, 3, 4, 5, 6].map((weekday) => (
          <Text key={weekday} maxFontSizeMultiplier={1.2} style={[styles.weekday, { color: colors.muted }]}>
            {t.weekday(weekday)}
          </Text>
        ))}
      </View>
      <View style={styles.room}>{children}</View>
    </View>
  );
}

type MonthDaysProps = { month: MonthView; selected: Day | null; onSelect: (day: Day) => void };

/** The Month's Days in weeks from Monday, each with its total Duration. A page of a `Calendar`; memoized for swipes. */
export const MonthDays = memo(function MonthDays({ month, selected, onSelect }: MonthDaysProps) {
  return month.weeks.map((week, row) => (
    <View key={row} style={styles.week}>
      {week.map((day, column) =>
        day ? (
          <DayCell key={column} day={day} selected={day.day === selected} onSelect={onSelect} />
        ) : (
          <View key={column} style={styles.outside} />
        ),
      )}
    </View>
  ));
});

type DayCellProps = { day: CalendarDay; selected: boolean; onSelect: (day: Day) => void };

function DayCell({ day: { day, totalMinutes, future, overlapping }, selected, onSelect }: DayCellProps) {
  const t = useTexts();
  const colors = useColors();
  const today = useApp().today() === day;

  const dateColor = selected ? colors.onAccent : today ? colors.text : colors.muted;
  const totalColor = selected
    ? colors.onAccent
    : totalMinutes > 4 * 60
      ? colors.accent
      : colors.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[formatDay(t, day), formatDuration(totalMinutes), overlapping && t.overlapping]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ selected, disabled: future }}
      disabled={future}
      onPress={() => onSelect(day)}
      style={[
        styles.day,
        { borderColor: selected ? colors.accent : colors.line },
        selected && { backgroundColor: colors.accent },
        future && styles.future,
      ]}>
      <Text
        maxFontSizeMultiplier={1.2}
        style={[styles.date, { color: dateColor, fontWeight: today ? '700' : '500' }]}>
        {Number(day.slice(8))}
      </Text>
      {overlapping && (
        <Text
          allowFontScaling={false}
          style={[styles.badge, { color: colors.warningFill, backgroundColor: colors.warning }]}>
          !
        </Text>
      )}
      {totalMinutes > 0 && (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          style={[styles.total, totalSize(totalMinutes), { color: totalColor }]}>
          {formatDuration(totalMinutes)}
        </Text>
      )}
    </Pressable>
  );
}

/** The more hours, the bigger the number */
function totalSize(minutes: number) {
  if (minutes <= 2 * 60) return { fontSize: 16, fontWeight: '400' } as const;
  if (minutes <= 4 * 60) return { fontSize: 19, fontWeight: '600' } as const;
  if (minutes <= 6 * 60) return { fontSize: 22, fontWeight: '700' } as const;
  // Five characters are tightened to fit the Day; on a narrow phone they also shrink
  const letterSpacing = minutes >= 10 * 60 ? -1 : 0;
  return { fontSize: 25, fontWeight: '700', letterSpacing } as const;
}

const styles = StyleSheet.create({
  // Months beside the shown one don't stick out of it
  calendar: { overflow: 'hidden' },
  room: { height: HEIGHT },
  week: { flexDirection: 'row', gap: 4, paddingHorizontal: 12 },
  weekday: {
    ...fonts.running,
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    paddingBottom: 5,
  },
  outside: { flex: 1 },
  day: { flex: 1, height: ROW, justifyContent: 'space-between', borderBottomWidth: 1 },
  future: { opacity: 0.38 },
  date: { ...fonts.condensed, fontSize: 13, lineHeight: 17, paddingLeft: 3, paddingTop: 1 },
  badge: {
    ...fonts.running,
    position: 'absolute',
    top: 2,
    right: 2,
    width: 15,
    height: 15,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  total: { ...fonts.condensed, lineHeight: 28, textAlign: 'center' },
});
