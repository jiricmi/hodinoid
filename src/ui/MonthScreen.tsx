import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  type AppStateStatus,
  type HostInstance,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { monthOf, returnsToToday, type MonthId } from '../core';
import { formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BackupBanner } from './BackupBanner';
import { BottomBar } from './BottomBar';
import { Calendar } from './Calendar';
import { DayEntries } from './DayEntries';
import { EntryForm } from './EntryForm';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { MonthList } from './MonthList';
import { SettingsSheet } from './SettingsSheet';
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
  /** The Entry form: a new Entry or the UUID of a stored one */
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [timesheetOpen, setTimesheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const heading = useRef<HostInstance>(null);
  useReturn((left) => {
    if (!form && !timesheetOpen && returnsToToday(left, new Date())) setSelected(app.today());
  });

  const month = app.month(monthOf(selected));
  const day = month.weeks.flat().find((d) => d?.day === selected);
  const enter = (id: MonthId) => setSelected(app.month(id).initialDay);

  function goToToday() {
    setSelected(app.today());
    // The button disappears, so the screen reader goes on from the Day, once it shows today
    requestAnimationFrame(() => {
      if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    });
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={t.months}
          onPress={() => setListOpen(true)}
          style={styles.titleButton}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.title, { color: colors.text }]}>
            {formatMonth(t, month.month)}
          </Text>
          <Icon name="down" color={colors.text} />
        </Pressable>
        {selected !== app.today() && (
          <Pressable accessibilityRole="button" onPress={goToToday} style={styles.today}>
            <Text style={[styles.todayText, { color: colors.accent }]}>{t.today}</Text>
          </Pressable>
        )}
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
      <BackupBanner />
      <ScrollView style={styles.body}>
        <Calendar
          month={month}
          selected={selected}
          onSelect={(day) => {
            // A tap on the Day already selected adds an Entry to it
            if (day === selected) setForm({});
            else setSelected(day);
          }}
        />
        {day && (
          <DayEntries
            day={day}
            headingRef={heading}
            onAdd={() => setForm({})}
            onEdit={(id) => setForm({ id })}
          />
        )}
      </ScrollView>
      <BottomBar
        month={month}
        onSettings={() => setSettingsOpen(true)}
        onTimesheet={() => setTimesheetOpen(true)}
      />
      {listOpen && (
        <MonthList
          onSelect={(id) => {
            enter(id);
            setListOpen(false);
          }}
          onClose={() => setListOpen(false)}
        />
      )}
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
      {timesheetOpen && <TimesheetSheet month={month} onClose={() => setTimesheetOpen(false)} />}
      {form && (
        <EntryForm
          day={selected}
          id={form.id}
          onSaved={(entry) => {
            setSelected(entry.day);
            setForm(null);
          }}
          onClose={() => setForm(null)}
        />
      )}
    </View>
  );
}

/**
 * Renders again when the app comes back, as the date may have changed meanwhile.
 * `onReturn` gets when the app was left.
 */
function useReturn(onReturn: (left: Date) => void) {
  const [, setReturns] = useState(0);
  const left = useRef<Date | null>(null);
  const onChange = useEffectEvent((state: AppStateStatus) => {
    if (state !== 'active') {
      left.current ??= new Date();
      return;
    }
    if (left.current) onReturn(left.current);
    left.current = null;
    setReturns((n) => n + 1);
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => onChange(state));
    return () => subscription.remove();
  }, []);
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 6, paddingVertical: 8 },
  titleButton: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  today: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  todayText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
  title: { ...fonts.condensed, flexShrink: 1, fontSize: 34, fontWeight: '700' },
});
