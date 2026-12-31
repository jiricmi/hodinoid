import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  type AppStateStatus,
  type HostInstance,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { monthOf, returnsToToday, type Day, type MonthId, type MonthView } from '../core';
import { formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BackupBanner } from './BackupBanner';
import { BottomBar } from './BottomBar';
import { Calendar, MonthDays } from './Calendar';
import { DayEntries } from './DayEntries';
import { EntryForm } from './EntryForm';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { MonthList } from './MonthList';
import { Blends, Pages, usePagers, type Direction, type Kind } from './pagers';
import { SettingsSheet } from './SettingsSheet';
import { TimesheetSheet } from './TimesheetSheet';
import { fonts, useColors } from './theme';
import { useMonths } from './useMonths';

/** The one screen; everything else is a bottom sheet over it */
export function MonthScreen() {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const months = useMonths();
  const step = useCallback((from: Day, by: Kind, direction: Direction) => {
    if (by === 'day') return null; // Days aren't swiped yet
    const { previous, next } = months(monthOf(from));
    const id = direction > 0 ? next : previous;
    return id && months(id).initialDay;
  }, [months]);
  const pagers = usePagers({ start: app.today(), width, step });
  const { day: selected, still, go, turn } = pagers;
  /** The Entry form: a new Entry or the UUID of a stored one */
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [timesheetOpen, setTimesheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const heading = useRef<HostInstance>(null);
  useReturn((left) => {
    if (!form && !timesheetOpen && returnsToToday(left, new Date())) go(app.today());
  });

  const month = months(monthOf(selected));
  /** The Day selected in a Month on screen, also in one beside or on its way out */
  const selectedIn = (id: MonthId) =>
    id === month.month
      ? selected
      : (pagers.days.pages.findLast((page) => page.by !== 'day' && monthOf(page.id) === id)?.id ?? null);

  const announce = (day: Day) => AccessibilityInfo.announceForAccessibility(formatMonth(t, monthOf(day)));
  function turnMonth(direction: Direction) {
    const day = turn('month', direction);
    if (day) announce(day);
  }

  // Stable, so that the pages don't render again
  const select = useCallback((day: Day) => {
    // A tap on the Day already selected adds an Entry to it
    if (!go(day)) setForm({});
  }, [go]);
  const add = useCallback(() => setForm({}), []);
  const edit = useCallback((id: string) => setForm({ id }), []);

  const focusDay = useRef(false);
  function goToToday() {
    // The button disappears, so the screen reader goes on from the Day
    focusDay.current = true;
    go(app.today());
  }
  useEffect(() => {
    // Not sooner: the heading can't be focused until it is on screen
    if (!still || !focusDay.current) return;
    focusDay.current = false;
    if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
  }, [still]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={formatMonth(t, month.month)}
          accessibilityHint={t.months}
          onPress={() => setListOpen(true)}
          style={styles.titleButton}>
          <Blends row={pagers.months} style={styles.titleRow}>
            {(id) => (
              <>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.title, { color: colors.text }]}>
                  {formatMonth(t, id)}
                </Text>
                <Icon name="down" color={colors.text} />
              </>
            )}
          </Blends>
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
          onPress={() => turnMonth(-1)}
        />
        <IconButton
          icon="right"
          color={colors.text}
          label={t.nextMonth}
          disabled={!month.next}
          onPress={() => turnMonth(1)}
        />
      </View>
      <BackupBanner />
      <ScrollView style={styles.body}>
        <GestureDetector gesture={pagers.swipeMonths}>
          <View collapsable={false}>
            <Calendar>
              <Pages row={pagers.months}>
                {(id) => <MonthDays month={months(id)} selected={selectedIn(id)} onSelect={select} />}
              </Pages>
            </Calendar>
          </View>
        </GestureDetector>
        <View style={[styles.line, { backgroundColor: colors.text }]} />
        <View>
          <Pages row={pagers.days}>
            {(id) => (
              <DayEntries
                day={dayIn(months(monthOf(id)), id)}
                headingRef={id === selected ? heading : null}
                onAdd={add}
                onEdit={edit}
              />
            )}
          </Pages>
        </View>
      </ScrollView>
      <BottomBar
        months={pagers.months}
        view={months}
        onSettings={() => setSettingsOpen(true)}
        onTimesheet={() => setTimesheetOpen(true)}
      />
      {listOpen && (
        <MonthList
          onSelect={(id) => {
            const day = months(id).initialDay;
            go(day);
            setListOpen(false);
            // Not before the list's window is gone: the screen reader would talk over it
            setTimeout(announce, 500, day);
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
            go(entry.day);
            setForm(null);
          }}
          onClose={() => setForm(null)}
        />
      )}
    </View>
  );
}

const dayIn = (month: MonthView, day: Day) => month.weeks.flat().find((d) => d?.day === day)!;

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
  titleButton: { flex: 1, height: 48 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  today: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  todayText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
  line: { height: 4, marginHorizontal: 14 },
  title: { ...fonts.condensed, flexShrink: 1, fontSize: 34, fontWeight: '700' },
});
