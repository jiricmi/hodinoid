import { useCallback, useState } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { dayAfter, monthOf, type Day } from '../core';
import { formatDay, formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { SHEET_PADDING } from './BottomSheet';
import { Calendar, MonthDays } from './Calendar';
import { Chip } from './Chip';
import { IconButton } from './IconButton';
import { Blends, Pages, usePagers, type Direction, type Kind } from './pagers';
import { fonts, useColors } from './theme';
import { useMonths } from './useMonths';

/** The calendar has its own side padding, so it takes that much of the sheet's back */
const CALENDAR_PADDING = 12;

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

/** Swiping and ‹ › only show another Month; the Entry's Day changes by a tap */
function DayPicker({ day, onPick }: { day: Day; onPick: (day: Day) => void }) {
  const t = useTexts();
  const colors = useColors();
  const months = useMonths();
  const { width } = useWindowDimensions();
  const step = useCallback((from: Day, by: Kind, direction: Direction) => {
    if (by === 'day') return null;
    const { previous, next } = months(monthOf(from));
    const id = direction > 0 ? next : previous;
    return id && months(id).initialDay;
  }, [months]);
  // The pagers' own Day only stands for the Month shown
  const pagers = usePagers({ start: day, width: width - 2 * (SHEET_PADDING - CALENDAR_PADDING), step });

  function turnMonth(direction: Direction) {
    const shown = pagers.turn('month', direction);
    if (shown) AccessibilityInfo.announceForAccessibility(formatMonth(t, monthOf(shown)));
  }

  return (
    <View style={styles.picker}>
      <View style={styles.month}>
        <View style={styles.titles}>
          <Blends row={pagers.months} style={styles.titleRow}>
            {(id) => (
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.title, { color: colors.text }]}>
                {formatMonth(t, id)}
              </Text>
            )}
          </Blends>
        </View>
        <IconButton icon="left" color={colors.text} label={t.previousMonth} onPress={() => turnMonth(-1)} />
        <IconButton
          icon="right"
          color={colors.text}
          label={t.nextMonth}
          disabled={!months(monthOf(pagers.day)).next}
          onPress={() => turnMonth(1)}
        />
      </View>
      <GestureDetector gesture={pagers.swipeMonths}>
        <View collapsable={false}>
          <Calendar>
            <Pages row={pagers.months}>
              {(id) => <MonthDays month={months(id)} selected={day} onSelect={onPick} />}
            </Pages>
          </Calendar>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  picker: { marginHorizontal: -CALENDAR_PADDING, marginTop: 6 },
  month: { flexDirection: 'row', alignItems: 'center', paddingLeft: CALENDAR_PADDING },
  titles: { flex: 1, height: 48 },
  titleRow: { justifyContent: 'center' },
  title: { ...fonts.condensed, fontSize: 22, fontWeight: '700' },
});
