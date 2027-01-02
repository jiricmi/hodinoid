import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  type AppStateStatus,
  type HostInstance,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  ToastAndroid,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayAfter, monthOf, returnsToToday, type Day, type MonthView } from '../core';
import { formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BackupBanner } from './BackupBanner';
import { BottomBar } from './BottomBar';
import { Calendar, GlidingSquare, MonthDays } from './Calendar';
import { DayEntries } from './DayEntries';
import { EntryForm } from './EntryForm';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { MonthList } from './MonthList';
import { Blends, Pages, usePagers, type Direction, type Kind } from './pagers';
import { SettingsSheet } from './SettingsSheet';
import { SplashClock, type SplashParts } from './splashClock';
import { TimerSheet } from './TimerSheet';
import { TimerStrip } from './TimerStrip';
import { TimesheetSheet } from './TimesheetSheet';
import { fonts, useColors } from './theme';
import { stepByMonth, useMonths, useMonthTurn } from './useMonths';

/** The one screen; everything else is a bottom sheet over it */
export function MonthScreen({ splash }: { splash: SplashParts | null }) {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const months = useMonths();
  const step = useCallback((from: Day, by: Kind, direction: Direction) => {
    if (by === 'day') {
      const day = dayAfter(from, direction);
      return day <= app.lastReachable().day ? day : null;
    }
    return stepByMonth(months, from, direction);
  }, [app, months]);
  const pagers = usePagers({ start: app.today(), width, step });
  const { day: selected, still, go, turn } = pagers;
  /** The Entry form: a new Entry or the UUID of a stored one */
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [timesheetOpen, setTimesheetOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const heading = useRef<HostInstance>(null);
  useReturn((left) => {
    if (!form && !timesheetOpen && !timerOpen && returnsToToday(left, app.now())) go(app.today());
  });

  const month = months(monthOf(selected));

  const scroll = useRef<ScrollViewInstance>(null);
  const reducedMotion = useReducedMotion();
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: !reducedMotion }), [selected, reducedMotion]);
  /** Of the area with the Days, which doesn't shrink while they move: that would cut the way to the top short */
  const daysHeight = useRef(0);

  const { turnMonth, announce } = useMonthTurn(turn);

  // Stable, so that the pages don't render again
  const select = useCallback((day: Day) => {
    // A tap on the Day already selected adds an Entry to it
    if (!go(day)) setForm({});
  }, [go]);
  const add = useCallback(() => setForm({}), []);
  const edit = useCallback((id: string) => setForm({ id }), []);
  const startTimer = useCallback(async () => {
    const result = await app.startTimer();
    if (!result.ok) ToastAndroid.show(t[result.reason], ToastAndroid.LONG);
  }, [app, t]);

  const isToday = selected === app.today();
  /** "Today" was pressed: it can't be seen any more, but keeps the screen reader's focus until the heading takes it */
  const [pressedToday, setPressedToday] = useState(false);
  function goToToday() {
    setPressedToday(true);
    go(app.today());
  }
  useEffect(() => {
    // Not sooner: the heading can't be focused until it is on screen
    if (!still || !pressedToday) return;
    if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    setPressedToday(false);
  }, [still, pressedToday]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={formatMonth(t, month.month)}
          accessibilityHint={t.months}
          onPress={() => setListOpen(true)}
          style={styles.titleButton}>
          <Blends pager={pagers.months} style={styles.titleRow}>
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
        {(!isToday || pressedToday) && (
          <Pressable
            accessibilityRole="button"
            pointerEvents={isToday ? 'none' : 'auto'}
            onPress={goToToday}
            style={styles.today}>
            <Text style={[styles.todayText, { color: colors.accent, opacity: isToday ? 0 : 1 }]}>{t.today}</Text>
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
      <ScrollView ref={scroll} style={styles.body} contentContainerStyle={styles.content}>
        <GestureDetector gesture={pagers.swipeMonths}>
          <View collapsable={false}>
            <Calendar>
              <Pages pager={pagers.months}>
                {(id, current) => (
                  <SplashClock value={current && splash ? splash.clock : null}>
                    <MonthDays month={months(id)} selected={current ? selected : null} onSelect={select} gliding />
                    <GlidingSquare month={months(id)} days={pagers.days} width={width} />
                  </SplashClock>
                )}
              </Pages>
            </Calendar>
          </View>
        </GestureDetector>
        <GestureDetector gesture={pagers.swipeDays}>
          <View
            collapsable={false}
            onLayout={(e) => {
              daysHeight.current = e.nativeEvent.layout.height;
            }}
            style={[styles.days, !still && { minHeight: daysHeight.current }]}>
            <View style={[styles.line, { backgroundColor: colors.text }]} />
            <View>
              <Pages pager={pagers.days}>
                {(id, current) => (
                  <DayEntries
                    day={dayIn(months(monthOf(id)), id)}
                    headingRef={current ? heading : null}
                    onAdd={add}
                    onEdit={edit}
                    onStartTimer={startTimer}
                  />
                )}
              </Pages>
            </View>
          </View>
        </GestureDetector>
      </ScrollView>
      {app.timer() && <TimerStrip onOpen={() => setTimerOpen(true)} />}
      <BottomBar
        months={pagers.months}
        view={months}
        splash={splash}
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
      {timerOpen && <TimerSheet onClose={() => setTimerOpen(false)} />}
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
  const app = useApp();
  const [, setReturns] = useState(0);
  const left = useRef<Date | null>(null);
  const onChange = useEffectEvent((state: AppStateStatus) => {
    if (state !== 'active') {
      left.current ??= app.now();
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
  // The Days' area goes down to the bottom bar
  content: { flexGrow: 1 },
  days: { flexGrow: 1, paddingBottom: 16 },
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 6, paddingVertical: 8 },
  titleButton: { flex: 1, height: 48 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  today: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  todayText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
  line: { height: 4, marginHorizontal: 14 },
  title: { ...fonts.condensed, flexShrink: 1, fontSize: 34, fontWeight: '700' },
});
