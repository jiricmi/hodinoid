import { useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { monthOf, type MonthId } from '../core';
import { formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BottomBar } from './BottomBar';
import { BottomSheet } from './BottomSheet';
import { Calendar } from './Calendar';
import { DayEntries } from './DayEntries';
import { EntryForm } from './EntryForm';
import { IconButton } from './IconButton';
import { TimesheetSheet } from './TimesheetSheet';
import { fonts, useColors } from './theme';

/** The one screen; everything else is a bottom sheet over it */
export function MonthScreen() {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  // The Month shown is always the selected Day's
  const [selected, setSelected] = useState(app.today);
  const [adding, setAdding] = useState(false);
  const [timesheetOpen, setTimesheetOpen] = useState(false);
  useRenderOnReturn();

  const month = app.month(monthOf(selected));
  const day = month.weeks.flat().find((d) => d?.day === selected);
  const enter = (id: MonthId) => setSelected(app.month(id).initialDay);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.title, { color: colors.text }]}>
          {formatMonth(t, month.month)}
        </Text>
        <IconButton
          icon="left"
          color={colors.text}
          label={t.previousMonth}
          onPress={() => enter(month.previous)}
        />
        <IconButton
          icon="right"
          color={colors.text}
          label={t.nextMonth}
          disabled={!month.next}
          onPress={() => month.next && enter(month.next)}
        />
      </View>
      <ScrollView style={styles.body}>
        <Calendar month={month} selected={selected} onSelect={setSelected} />
        {day && <DayEntries day={day} onAdd={() => setAdding(true)} />}
      </ScrollView>
      <BottomBar month={month} onTimesheet={() => setTimesheetOpen(true)} />
      {timesheetOpen && <TimesheetSheet month={month} onClose={() => setTimesheetOpen(false)} />}
      {adding && (
        <BottomSheet title={t.addEntry} onClose={() => setAdding(false)}>
          <EntryForm
            day={selected}
            onSaved={(entry) => {
              setSelected(entry.day);
              setAdding(false);
            }}
          />
        </BottomSheet>
      )}
    </View>
  );
}

/** The date may have changed while the app was in the background */
function useRenderOnReturn() {
  const [, setReturns] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', () => setReturns((n) => n + 1));
    return () => subscription.remove();
  }, []);
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 6, paddingVertical: 8 },
  title: { ...fonts.condensed, flex: 1, fontSize: 34, fontWeight: '700' },
});
