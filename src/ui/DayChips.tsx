import { useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { dayAfter, monthOf, type Day } from '../core';
import { formatDay, formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { useTune } from '../prototype/tune';
import { Calendar, Weekdays } from './Calendar';
import { Chip } from './Chip';
import { IconButton } from './IconButton';
import { Blend, GAP, usePagers } from './pagers';
import { useMonths } from './useMonths';
import { fonts, useColors } from './theme';

type Props = { day: Day; disabled: boolean; onChange: (day: Day) => void };

/** Today / Yesterday / Other; Other unfolds a calendar and then shows the Day picked in it */
export function DayChips({ day, disabled, onChange }: Props) {
  const t = useTexts();
  const today = useApp().today();
  const yesterday = dayAfter(today, -1);
  const other = day !== today && day !== yesterday;
  const [picking, setPicking] = useState(false);

  function pick(picked: Day) {
    setPicking(false);
    onChange(picked);
  }

  return (
    <View>
      <View style={styles.chips}>
        <Chip text={t.today} selected={day === today} disabled={disabled} onPress={() => pick(today)} />
        <Chip
          text={t.yesterday}
          selected={day === yesterday}
          disabled={disabled}
          onPress={() => pick(yesterday)}
        />
        <Chip
          text={other ? formatDay(t, day) : t.otherDay}
          selected={other}
          disabled={disabled}
          onPress={() => {
            Keyboard.dismiss();
            setPicking(!picking);
          }}
        />
      </View>
      {picking && <DayPicker day={day} onPick={pick} />}
    </View>
  );
}

function DayPicker({ day, onPick }: { day: Day; onPick: (day: Day) => void }) {
  const t = useTexts();
  const colors = useColors();
  const months = useMonths();
  const height = useTune().formHeight === 'adapt' ? 'adapt' : 'room';
  // The sheet pads by 16, the calendar takes 12 of it back
  const width = useWindowDimensions().width - 8;
  const stride = width + GAP;
  const [nav, setNav] = useState({ slot: 0, month: monthOf(day) });
  const latest = useRef(nav);
  const still = useSharedValue(0);
  const go = (dir: 1 | -1) => {
    const { slot, month } = latest.current;
    const to = dir > 0 ? months(month).next : months(month).previous;
    if (to) setNav((latest.current = { slot: slot + dir, month: to }));
    return to !== null;
  };
  const pagers = usePagers({
    stride,
    onSwipe: (_, dir) => {
      if (!go(dir)) pagers.moveTo(latest.current.slot, latest.current.slot);
    },
    onTakeOver: () => {},
    onSettled: () => {},
  });
  const month = months(nav.month);
  useLayoutEffect(() => {
    pagers.setInfo({
      slotM: nav.slot, slotD: nav.slot, nextM: month.next !== null, nextD: true, crossPrevious: false, crossNext: false,
    });
  });
  const tap = (dir: 1 | -1) => {
    if (go(dir)) pagers.moveTo(latest.current.slot, latest.current.slot);
  };
  const pages = [
    { slot: nav.slot - 1, month: months(month.previous) },
    { slot: nav.slot, month },
    ...(month.next ? [{ slot: nav.slot + 1, month: months(month.next) }] : []),
  ];

  return (
    <View style={styles.picker}>
      <View style={styles.month}>
        <View style={styles.titles}>
          {pages.map((page) => (
            <Blend key={`${page.slot}:${page.month.month}`} slot={page.slot} pos={pagers.posM}>
              <Text style={[styles.title, { color: colors.text }]}>{formatMonth(t, page.month.month)}</Text>
            </Blend>
          ))}
        </View>
        <IconButton icon="left" color={colors.text} label={t.previousMonth} onPress={() => tap(-1)} />
        <IconButton
          icon="right"
          color={colors.text}
          label={t.nextMonth}
          disabled={!month.next}
          onPress={() => tap(1)}
        />
      </View>
      <GestureDetector gesture={pagers.swipeM}>
        <View collapsable={false} style={styles.clip}>
          <Weekdays />
          <Calendar
            pages={pages}
            stops={[{ slot: 0, day, show: 'any' }]}
            slot={nav.slot}
            width={width}
            stride={stride}
            posM={pagers.posM}
            posD={still}
            mode={pagers.mode}
            height={height}
            selected={day}
            onSelect={onPick}
          />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  // The calendar has its own side padding
  picker: { marginHorizontal: -12, marginTop: 6 },
  month: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12 },
  titles: { flex: 1, height: 48 },
  clip: { overflow: 'hidden' },
  title: { ...fonts.condensed, fontSize: 22, fontWeight: '700' },
});
