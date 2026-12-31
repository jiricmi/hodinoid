import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayAfter, lastDay, monthOf, type Day, type DayView, type MonthId } from '../core';
import { formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import { BackupBanner } from './BackupBanner';
import { BottomBar } from './BottomBar';
import { TuneButton, useTune } from '../prototype/tune';
import { Calendar, Weekdays, type MonthPage, type Stop } from './Calendar';
import { Blend, GAP, Page, usePagers } from './pagers';
import { useMonths } from './useMonths';
import { DayEntries } from './DayEntries';
import { EntryForm } from './EntryForm';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { MonthList } from './MonthList';
import { SettingsSheet } from './SettingsSheet';
import { TimesheetSheet } from './TimesheetSheet';
import { fonts, useColors } from './theme';

type Nav = {
  day: Day;
  /** The slots of the current Month and Day in the pagers */
  slotM: number;
  slotD: number;
  /** What was selected before, by slot, kept until the animation ends */
  oldM: Record<number, MonthId>;
  oldD: Record<number, Day>;
  /** Still animating: pages are neither added nor removed, that would drop frames */
  settling: boolean;
  /** Changes when the pagers have to be moved from here, not by the finger */
  push: number;
};

function without<T>(all: Record<number, T>, slot: number): Record<number, T> {
  const { [slot]: _, ...rest } = all;
  return rest;
}

/** The one screen; everything else is a bottom sheet over it */
export function MonthScreen() {
  const app = useApp();
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const height = useTune().height === 'adapt' ? 'adapt' : 'room';
  const stride = width + GAP;
  const months = useMonths();
  const today = app.today();
  const scroll = useRef<ScrollViewInstance>(null);
  // The Month shown is always the selected Day's
  const [nav, setNav] = useState<Nav>(() => ({ day: app.today(), slotM: 0, slotD: 0, oldM: {}, oldD: {}, settling: false, push: 0 }));
  /** Ahead of the render, for swipes and taps that come quickly one after another */
  const latest = useRef(nav);
  const rendered = useRef<{ monthPages: MonthPage[]; dayPages: Stop[] }>({ monthPages: [], dayPages: [] });
  const update = (next: Nav) => setNav((latest.current = next));
  const selected = nav.day;
  /** The Entry form: a new Entry or the UUID of a stored one */
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [timesheetOpen, setTimesheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  /** `moved`: the finger already sent the pagers there, the Months too if `movedMonth` */
  function go(day: Day, moved = false, movedMonth = false) {
    const now = latest.current;
    if (day === now.day) return;
    const dir = day > now.day ? 1 : -1;
    const crosses = monthOf(day) !== monthOf(now.day);
    const slotD = now.slotD + dir;
    const slotM = crosses ? now.slotM + dir : now.slotM;
    update({
      day,
      slotD,
      slotM,
      oldD: { ...without(now.oldD, slotD), [now.slotD]: now.day },
      oldM: crosses ? { ...without(now.oldM, slotM), [now.slotM]: monthOf(now.day) } : now.oldM,
      settling: true,
      push: moved && movedMonth === crosses ? now.push : now.push + 1,
    });
    scroll.current?.scrollTo({ y: 0, animated: true });
  }
  const enter = (id: MonthId) => go(months(id).initialDay);

  function forgetOld() {
    const now = latest.current;
    if (now.settling) update({ ...now, oldD: {}, oldM: {}, settling: false });
  }

  const pagers = usePagers({
    stride,
    onSwipe(kind, dir, crossed) {
      const { day } = latest.current;
      const month = months(monthOf(day));
      const id = dir > 0 ? month.next : month.previous;
      const to = kind === 'D' ? dayAfter(day, dir) : id && months(id).initialDay;
      if (!to || to > lastDay(app.today())) update({ ...latest.current, push: latest.current.push + 1 });
      else go(to, true, crossed);
    },
    onTakeOver: forgetOld,
    onSettled: forgetOld,
  });

  useReturn((left) => {
    if (selected === left && !form && !timesheetOpen) go(app.today());
  });

  const month = months(monthOf(selected));
  const previousDay = dayAfter(selected, -1);
  const nextDay = selected < lastDay(today) ? dayAfter(selected, 1) : null;

  let monthPages: MonthPage[] = [{ slot: nav.slotM, month }];
  for (const [slot, id] of Object.entries(nav.oldM)) monthPages.push({ slot: Number(slot), month: months(id) });
  let dayPages: Stop[] = [{ slot: nav.slotD, day: selected, show: 'any' }];
  for (const [slot, day] of Object.entries(nav.oldD)) dayPages.push({ slot: Number(slot), day, show: 'any' });
  if (nav.settling) {
    const keep = <P extends { slot: number }>(shown: P[], pages: P[], slot: number) => [
      ...pages,
      ...shown.filter((s) => Math.abs(s.slot - slot) <= 2 && !pages.some((p) => p.slot === s.slot)),
    ];
    monthPages = keep(rendered.current.monthPages, monthPages, nav.slotM).map(({ slot, month }) => ({
      slot,
      month: months(month.month),
    }));
    dayPages = keep(rendered.current.dayPages, dayPages, nav.slotD);
  }
  for (const dir of nav.settling ? [] : ([-1, 1] as const)) {
    const id = dir > 0 ? month.next : month.previous;
    if (id && !(nav.slotM + dir in nav.oldM)) monthPages.push({ slot: nav.slotM + dir, month: months(id) });
    const slot = nav.slotD + dir;
    if (slot in nav.oldD) continue;
    const near = dir > 0 ? nextDay : previousDay;
    const far = id && months(id).initialDay;
    if (near) dayPages.push({ slot, day: near, show: near === far ? 'any' : 'D' });
    if (far && far !== near) dayPages.push({ slot, day: far, show: 'M' });
  }

  useLayoutEffect(() => {
    rendered.current = { monthPages, dayPages };
    pagers.setInfo({
      slotM: nav.slotM,
      slotD: nav.slotD,
      nextM: month.next !== null,
      nextD: nextDay !== null,
      crossPrevious: monthOf(previousDay) !== month.month,
      crossNext: nextDay !== null && monthOf(nextDay) !== month.month,
    });
  });
  useLayoutEffect(() => {
    if (nav.push > 0) pagers.moveTo(nav.slotM, nav.slotD);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav.push]);

  const select = (day: Day) => {
    // A tap on the Day already selected adds an Entry to it
    if (day === latest.current.day) setForm({});
    else go(day);
  };
  // Stable, so that the pages don't render again
  const [on] = useState(() => ({
    select: (day: Day) => handlers.current.select(day),
    add: () => setForm({}),
    edit: (id: string) => setForm({ id }),
  }));
  const handlers = useRef({ select });
  handlers.current = { select };

  const dayView = (day: Day): DayView =>
    months(monthOf(day)).weeks.flat().find((d) => d?.day === day)!;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={t.months}
          accessibilityLabel={formatMonth(t, month.month)}
          onPress={() => setListOpen(true)}
          style={styles.titleButton}>
          {monthPages.map((page) => (
            <Blend key={`${page.slot}:${page.month.month}`} slot={page.slot} pos={pagers.posM} style={styles.titleRow}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.title, { color: colors.text }]}>
                {formatMonth(t, page.month.month)}
              </Text>
              <Icon name="down" color={colors.text} />
            </Blend>
          ))}
        </Pressable>
        {selected !== today && (
          <Pressable accessibilityRole="button" onPress={() => go(today)} style={styles.today}>
            <Text style={[styles.todayText, { color: colors.accent }]}>{t.today}</Text>
          </Pressable>
        )}
        <IconButton
          icon="left"
          color={colors.text}
          label={t.previousMonth}
          onPress={() => enter(months(monthOf(latest.current.day)).previous)}
        />
        <IconButton
          icon="right"
          color={colors.text}
          label={t.nextMonth}
          disabled={!month.next}
          onPress={() => {
            const { next } = months(monthOf(latest.current.day));
            if (next) enter(next);
          }}
        />
      </View>
      <BackupBanner />
      <ScrollView ref={scroll} style={styles.body} contentContainerStyle={styles.content}>
        <GestureDetector gesture={pagers.swipeM}>
          <View collapsable={false}>
            <Weekdays />
            <Calendar
              pages={monthPages}
              stops={dayPages}
              slot={nav.slotM}
              width={width}
              stride={stride}
              posM={pagers.posM}
              posD={pagers.posD}
              mode={pagers.mode}
              height={height}
              selected={selected}
              onSelect={on.select}
            />
          </View>
        </GestureDetector>
        <GestureDetector gesture={pagers.swipeD}>
          <View collapsable={false} style={styles.days}>
            {height === 'room' && <View style={[styles.line, { backgroundColor: colors.text }]} />}
            {dayPages.map((page) => (
              <Page
                key={`${page.slot}:${page.day}`}
                slot={page.slot}
                pos={pagers.posD}
                mode={pagers.mode}
                stride={stride}
                show={page.show}
                current={page.slot === nav.slotD}>
                <DayEntries day={dayView(page.day)} line={height === 'adapt'} onAdd={on.add} onEdit={on.edit} />
              </Page>
            ))}
          </View>
        </GestureDetector>
      </ScrollView>
      <BottomBar
        months={monthPages}
        pos={pagers.posM}
        onSettings={() => setSettingsOpen(true)}
        onTimesheet={() => setTimesheetOpen(true)}
      />
      <TuneButton bottom={insets.bottom + 84} />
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
            go(entry.day);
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
 * If it has, `onNewDay` gets what was today when the app was left.
 */
function useReturn(onNewDay: (left: Day) => void) {
  const app = useApp();
  const [, setReturns] = useState(0);
  const left = useRef<Day | null>(null);
  const onChange = useEffectEvent((state: AppStateStatus) => {
    if (state !== 'active') {
      left.current ??= app.today();
      return;
    }
    if (left.current && left.current !== app.today()) onNewDay(left.current);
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
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 6 },
  today: { height: 48, justifyContent: 'center', paddingHorizontal: 8 },
  todayText: { ...fonts.condensed, fontSize: 19, fontWeight: '700' },
  content: { flexGrow: 1 },
  days: { flexGrow: 1, paddingBottom: 16 },
  line: { position: 'absolute', top: 0, left: 14, right: 14, height: 4 },
  title: { ...fonts.condensed, flexShrink: 1, fontSize: 34, fontWeight: '700' },
});
