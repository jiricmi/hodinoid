import { useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { dayAfter, monthOf, type Day } from '../core';
import { formatDay, formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { Calendar, MonthDays } from './Calendar';
import { Chip } from './Chip';
import { IconButton } from './IconButton';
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
  const app = useApp();
  const [shown, setShown] = useState(monthOf(day));
  const month = app.month(shown);

  return (
    <View style={styles.picker}>
      <View style={styles.month}>
        <Text style={[styles.title, { color: colors.text }]}>{formatMonth(t, shown)}</Text>
        <IconButton
          icon="left"
          color={colors.text}
          label={t.previousMonth}
          onPress={() => setShown(month.previous)}
        />
        <IconButton
          icon="right"
          color={colors.text}
          label={t.nextMonth}
          disabled={!month.next}
          onPress={() => month.next && setShown(month.next)}
        />
      </View>
      <Calendar>
        <MonthDays month={month} selected={day} onSelect={onPick} />
      </Calendar>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  // The calendar has its own side padding
  picker: { marginHorizontal: -12, marginTop: 6 },
  month: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12 },
  title: { ...fonts.condensed, flex: 1, fontSize: 22, fontWeight: '700' },
});
