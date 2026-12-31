import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { monthOf, type CalendarDay, type Day, type MonthId, type MonthView } from '../core';
import { formatDay, formatDuration } from '../texts/format';
import { useTune } from '../prototype/tune';
import { useApp, useTexts } from './AppContext';
import { Page, type Kind, type Show } from './pagers';
import { fonts, useColors } from './theme';

const ROW = 53;
const GAP = 4;
const SIDE = 12;
export const ROOM = 6 * ROW + SIDE;

export type MonthPage = { slot: number; month: MonthView };
/** Where the selected Day is when the Days are at that slot */
export type Stop = { slot: number; day: Day; show: Show };

type Props = {
  pages: MonthPage[];
  stops: Stop[];
  /** The slot of the current Month */
  slot: number;
  width: number;
  stride: number;
  posM: SharedValue<number>;
  posD: SharedValue<number>;
  mode: SharedValue<Kind>;
  height: 'room' | 'adapt';
  selected: Day;
  onSelect: (day: Day) => void;
};

export function Weekdays() {
  const t = useTexts();
  const colors = useColors();
  return (
    <View style={[styles.week, styles.weekdays]}>
      {[0, 1, 2, 3, 4, 5, 6].map((weekday) => (
        <Text key={weekday} maxFontSizeMultiplier={1.2} style={[styles.weekday, { color: colors.muted }]}>
          {t.weekday(weekday)}
        </Text>
      ))}
    </View>
  );
}

/** The Month's Days in weeks from Monday, with its neighbours at the sides */
export function Calendar({ pages, stops, slot, width, stride, posM, posD, mode, height, selected, onSelect }: Props) {
  const heights = Object.fromEntries(pages.map((p) => [p.slot, p.month.weeks.length * ROW + SIDE]));
  const area = useAnimatedStyle(() => {
    if (height === 'room') return { height: ROOM };
    const left = Math.floor(posM.value);
    const a = heights[left] ?? heights[slot] ?? ROOM;
    const b = heights[left + 1] ?? heights[slot] ?? ROOM;
    return { height: a + (b - a) * (posM.value - left) };
  });
  return (
    <Animated.View style={area}>
      {pages.map((page) => (
        <Page
          key={`${page.slot}:${page.month.month}`}
          slot={page.slot}
          pos={posM}
          mode={mode}
          stride={stride}
          current={page.slot === slot}>
          <MonthGrid month={page.month} selected={page.slot === slot ? selected : null} onSelect={onSelect} />
          <Selection
            month={page.month}
            stops={stops.filter((stop) => monthOf(stop.day) === page.month.month)}
            width={width}
            posD={posD}
            mode={mode}
          />
        </Page>
      ))}
    </Animated.View>
  );
}

type GridProps = { month: MonthView; selected: Day | null; onSelect: (day: Day) => void };

const MonthGrid = memo(function MonthGrid({ month, selected, onSelect }: GridProps) {
  const today = useApp().today();
  return (
    <View style={styles.grid}>
      {month.weeks.map((week, row) => (
        <View key={row} style={styles.week}>
          {week.map((day, column) =>
            day ? (
              <DayCell key={column} day={day} today={day.day === today} selected={day.day === selected} onSelect={onSelect} />
            ) : (
              <View key={column} style={styles.outside} />
            ),
          )}
        </View>
      ))}
    </View>
  );
});

type SelectionProps = { month: MonthView; stops: Stop[]; width: number; posD: SharedValue<number>; mode: SharedValue<Kind> };

/**
 * The accent square, over the calendar. It is a window into a copy of the Days in the accent's colours,
 * so a number it covers halfway stays readable. Within a week it glides, into another one it fades.
 */
function Selection({ month, stops, width, posD, mode }: SelectionProps) {
  const cell = (width - 2 * SIDE - 6 * GAP) / 7;
  const days = new Map<Day, { day: CalendarDay; x: number; y: number }>();
  month.weeks.forEach((week, row) =>
    week.forEach((day, column) => {
      if (day && stops.some((s) => s.day === day.day))
        days.set(day.day, { day, x: SIDE + column * (cell + GAP), y: row * ROW });
    }),
  );
  const places = stops.map((s) => ({ slot: s.slot, show: s.show, x: days.get(s.day)!.x, y: days.get(s.day)!.y }));

  const now = useDerivedValue(() => {
    const seen = places.filter((p) => p.show === 'any' || p.show === mode.value);
    const p = posD.value;
    const left = Math.floor(p + 1e-6);
    const t = Math.max(0, p - left);
    const a = seen.find((s) => s.slot === left);
    const b = t > 0 ? seen.find((s) => s.slot === left + 1) : undefined;
    const off = { x: 0, y: 0, o: 0 };
    if (a && b) {
      if (a.y === b.y) return { a: { x: a.x + (b.x - a.x) * t, y: a.y, o: 1 }, b: off };
      return { a: { x: a.x, y: a.y, o: 1 - t }, b: { x: b.x, y: b.y, o: t } };
    }
    // Its neighbour is in another Month, so it stays
    const only = a ?? b ?? seen.reduce<(typeof seen)[number] | undefined>(
      (best, s) => (!best || Math.abs(s.slot - p) < Math.abs(best.slot - p) ? s : best), undefined);
    return { a: only ? { x: only.x, y: only.y, o: 1 } : off, b: off };
  });

  const lit = [...days.values()];
  return (
    <>
      <Window which="a" now={now} cell={cell} lit={lit} />
      <Window which="b" now={now} cell={cell} lit={lit} />
    </>
  );
}

type Place = { x: number; y: number; o: number };
type WindowProps = {
  which: 'a' | 'b';
  now: SharedValue<{ a: Place; b: Place }>;
  cell: number;
  lit: { day: CalendarDay; x: number; y: number }[];
};

function Window({ which, now, cell, lit }: WindowProps) {
  const colors = useColors();
  const today = useApp().today();
  const outer = useAnimatedStyle(() => {
    const { x, y, o } = now.value[which];
    return { opacity: o, transform: [{ translateX: x }, { translateY: y }] };
  });
  const inner = useAnimatedStyle(() => {
    const { x, y } = now.value[which];
    return { transform: [{ translateX: -x }, { translateY: -y }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[styles.window, { width: cell, backgroundColor: colors.accent }, outer]}>
      <Animated.View style={[styles.copy, inner]}>
        {lit.map(({ day, x, y }) => (
          <View key={day.day} style={[styles.lit, { left: x, top: y, width: cell }]}>
            <DayContent day={day} today={day.day === today} lit />
          </View>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

type DayCellProps = { day: CalendarDay; today: boolean; selected: boolean; onSelect: (day: Day) => void };

const DayCell = memo(function DayCell({ day: view, today, selected, onSelect }: DayCellProps) {
  const { day, totalMinutes, future, overlapping } = view;
  const t = useTexts();
  const colors = useColors();
  const opacity = Number(useTune().future) / 100;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[formatDay(t, day), formatDuration(totalMinutes), overlapping && t.overlapping]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ selected }}
      onPress={() => onSelect(day)}
      style={[styles.day, { borderColor: colors.line }, future && { opacity }]}>
      <DayContent day={view} today={today} />
    </Pressable>
  );
});

function DayContent({ day: { day, totalMinutes, overlapping }, today, lit = false }: { day: CalendarDay; today: boolean; lit?: boolean }) {
  const colors = useColors();
  const dateColor = lit ? colors.onAccent : today ? colors.text : colors.muted;
  const totalColor = lit ? colors.onAccent : totalMinutes > 4 * 60 ? colors.accent : colors.text;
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
      {totalMinutes > 0 && (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          style={[styles.total, totalSize(totalMinutes), { color: totalColor }]}>
          {formatDuration(totalMinutes)}
        </Text>
      )}
    </>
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
  grid: { paddingHorizontal: SIDE },
  week: { flexDirection: 'row', gap: GAP },
  weekdays: { paddingHorizontal: SIDE },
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
  window: { position: 'absolute', left: 0, top: 0, height: ROW, overflow: 'hidden' },
  copy: { position: 'absolute', left: 0, top: 0, width: 1000, height: 6 * ROW },
  lit: { position: 'absolute', height: ROW, justifyContent: 'space-between', borderBottomWidth: 1, borderColor: 'transparent' },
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
