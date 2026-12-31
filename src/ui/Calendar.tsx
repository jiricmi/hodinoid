import { memo, use, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import type { CalendarDay, Day, MonthView } from '../core';
import { formatDay, formatDuration } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import type { Kind, Pager } from './pagers';
import { part, SplashClock } from './splashClock';
import { fonts, useColors } from './theme';

const ROW = 53;
const GAP = 4;
/** On each side of the weeks */
export const CALENDAR_PADDING = 12;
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

type MonthDaysProps = {
  month: MonthView;
  selected: Day | null;
  onSelect: (day: Day) => void;
  /** The selected Day's square comes from a `GlidingSquare` over the Days */
  gliding?: boolean;
};

/** The Month's Days in weeks from Monday, each with its total Duration. A page of a `Calendar`; memoized for swipes. */
export const MonthDays = memo(function MonthDays({
  month, selected, onSelect, gliding = false,
}: MonthDaysProps) {
  return month.weeks.map((week, index) => (
    <View key={index} style={styles.week}>
      {week.map((day, column) =>
        day ? (
          <DayCell
            key={column}
            day={day}
            selected={day.day === selected}
            filled={!gliding && day.day === selected}
            onSelect={onSelect}
          />
        ) : (
          <View key={column} style={styles.outside} />
        ),
      )}
    </View>
  ));
});

type GlidingSquareProps = {
  month: MonthView;
  /** The pager whose selected Day it marks */
  days: Pager<Day>;
  /** The calendar's width */
  width: number;
};

/**
 * The selected Day's square, over a page of `MonthDays`. It moves with the Days: within a week it glides, into
 * another week it fades out here and in there, and while the other Day is in another Month it stays.
 * Memoized for swipes.
 */
export const GlidingSquare = memo(function GlidingSquare({ month, days, width }: GlidingSquareProps) {
  const stops = days.pages.flatMap(({ slot, id, by }) => {
    const week = month.weeks.findIndex((days) => days.some((day) => day?.day === id));
    return week < 0 ? [] : [{ slot, by, week, column: month.weeks[week]!.findIndex((day) => day?.day === id) }];
  });
  return [...new Set(stops.map((stop) => stop.week))].map((index) => (
    <WeekSquare key={index} week={month.weeks[index]!} index={index} stops={stops} days={days} width={width} />
  ));
});

/** A Day's place in the Month, `week` counted from the first one, and its page's slot */
type Stop = { slot: number; by?: Kind; week: number; column: number };
type WeekSquareProps = { week: Week; index: number; stops: Stop[]; days: Pager<Day>; width: number };

/**
 * One week's part of the square: a window into a copy of the week in the accent's colours, so that a number
 * covered halfway stays readable
 */
function WeekSquare({ week, index, stops, days: { position, swipedBy }, width }: WeekSquareProps) {
  const colors = useColors();
  const side = (width - 2 * CALENDAR_PADDING - 6 * GAP) / 7;

  // Not a worklet called from the styles: they would not see that it reads the position
  const place = useDerivedValue(() => {
    const seen = stops.filter(({ by }) => by === undefined || by === swipedBy.value);
    const slotBefore = Math.floor(position.value + 0.001);
    const part = Math.max(0, position.value - slotBefore);
    const earlier = seen.find(({ slot }) => slot === slotBefore);
    const later = part > 0 ? seen.find(({ slot }) => slot === slotBefore + 1) : undefined;
    const at = (column: number, opacity: number) => ({ x: CALENDAR_PADDING + column * (side + GAP), opacity });
    if (earlier && later) {
      if (earlier.week === later.week) {
        return at(earlier.column + (later.column - earlier.column) * part, earlier.week === index ? 1 : 0);
      }
      if (earlier.week === index) return at(earlier.column, 1 - part);
      return at(later.column, later.week === index ? part : 0);
    }
    const [first, ...rest] = seen;
    if (!first) return at(0, 0);
    const distance = (stop: Stop) => Math.abs(stop.slot - position.value);
    const only = earlier ?? later ?? rest.reduce((best, stop) => (distance(stop) < distance(best) ? stop : best), first);
    return at(only.column, only.week === index ? 1 : 0);
  });
  const frame = useAnimatedStyle(() => {
    const { x, opacity } = place.value;
    return { opacity, transform: [{ translateX: x }] };
  });
  const content = useAnimatedStyle(() => ({ transform: [{ translateX: -place.value.x }] }));

  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[styles.square, { top: index * ROW, width: side, backgroundColor: colors.accent }, frame]}>
      <Animated.View style={[{ width }, content]}>
        <FilledWeek week={week} />
      </Animated.View>
    </Animated.View>
  );
}

type Week = MonthView['weeks'][number];

/** Memoized for swipes */
const FilledWeek = memo(function FilledWeek({ week }: { week: Week }) {
  return (
    <View style={styles.week}>
      {week.map((day, column) =>
        day ? (
          <View key={column} style={[styles.day, styles.filled]}>
            <DayContent day={day} filled />
          </View>
        ) : (
          <View key={column} style={styles.outside} />
        ),
      )}
    </View>
  );
});

type DayCellProps = {
  day: CalendarDay;
  selected: boolean;
  /** Draws the selected Day's square itself */
  filled: boolean;
  onSelect: (day: Day) => void;
};

/** Memoized, so that only the Days whose selection changes render again */
const DayCell = memo(function DayCell({ day: view, selected, filled, onSelect }: DayCellProps) {
  const { day, totalMinutes, future, overlapping } = view;
  const t = useTexts();
  const colors = useColors();
  const today = useApp().today() === day;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[today && t.today, formatDay(t, day), formatDuration(totalMinutes), overlapping && t.overlapping]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ selected }}
      onPress={() => onSelect(day)}
      style={[
        styles.day,
        { borderColor: filled ? colors.accent : colors.line },
        filled && { backgroundColor: colors.accent },
        future && !filled && styles.future,
      ]}>
      <DayContent day={view} filled={filled} />
    </Pressable>
  );
});

type DayContentProps = { day: CalendarDay; filled: boolean };

/** The date, the total Duration and the overlap mark; `filled` in the colours for the selected Day's square */
function DayContent({ day: { day, totalMinutes, overlapping }, filled }: DayContentProps) {
  const colors = useColors();
  const today = useApp().today() === day;
  const splash = use(SplashClock);

  const dateColor = filled ? colors.onAccent : today ? colors.text : colors.muted;
  const totalColor = filled
    ? colors.onAccent
    : totalMinutes > 4 * 60
      ? colors.accent
      : colors.text;

  const total = totalMinutes > 0 && (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      allowFontScaling={false}
      style={[styles.total, totalSize(totalMinutes), { color: totalColor }]}>
      {formatDuration(totalMinutes)}
    </Text>
  );

  return (
    <>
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
      {total && splash ? <ComingIn clock={splash} date={Number(day.slice(8))}>{total}</ComingIn> : total}
    </>
  );
}

/** Grows in as the splash uncovers the calendar, one Day after another */
function ComingIn({ clock, date, children }: { clock: SharedValue<number>; date: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const x = part(clock.value, 1230 + date * 6, 1440 + date * 6) - 1;
    // Goes a little over its size and back
    return { opacity: x > -1 ? 1 : 0, transform: [{ scale: 1 + 0.65 * (2.2 * x ** 3 + 1.2 * x ** 2) }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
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
  week: { flexDirection: 'row', gap: GAP, paddingHorizontal: CALENDAR_PADDING },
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
  future: { opacity: 0.5 },
  square: { position: 'absolute', left: 0, height: ROW, overflow: 'hidden' },
  filled: { borderColor: 'transparent' },
  // No lineHeight: on Android it would grow past `maxFontSizeMultiplier`
  date: { ...fonts.condensed, fontSize: 13, includeFontPadding: false, paddingLeft: 3, paddingTop: 2 },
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
