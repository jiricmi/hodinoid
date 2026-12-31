/**
 * Two linked pagers: a row of Months and a row of Days, swiped and animated together.
 *
 * Every page has a fixed slot number and lies at (slot - position) pages, so a change of the selection moves
 * nothing on screen. Only the position animates, on the UI thread; React puts pages around it.
 *
 * A page that may be on screen is never replaced. After a jump from the 5th to the 20th the page before the 20th is
 * the 5th's; when a swipe back comes before that one is gone, the 19th lies behind it.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { monthOf, type Day, type MonthId } from '../core';

/** Between two pages, px */
const GAP = 24;
/** A released swipe counts from this part of the width, or from this speed in px/s */
const DISTANCE = 0.35;
const FLICK = 250;
/** How much the end of the range gives at most, a part of the width */
const GIVE = 0.12;
/** Critically damped at 22 rad/s. With reduced motion Reanimated goes to the end at once by itself. */
const SPRING = { mass: 1, stiffness: 22 * 22, damping: 2 * 22, overshootClamping: true };

/** What a swipe goes by */
export type Kind = 'month' | 'day';
export type Direction = 1 | -1;
type Slots = Record<Kind, number>;

/** `by`: where a swipe by Month and one by Day lead to different Days, a page is seen only during that one */
type PageOf<Id> = { slot: number; id: Id; by?: Kind };

/** One of the two, to be drawn by `Pages` or `Blends` */
export type Pager<Id> = {
  pages: PageOf<Id>[];
  /** The slot of the current page; the others are hidden from touches and the screen reader */
  slot: number;
  position: SharedValue<number>;
  swipedBy: SharedValue<Kind>;
  /** How far apart the pages lie */
  stride: number;
};

/** Where one swipe [earlier, later] leads, `null` at the end of the range */
type Ways = Record<Kind, [Slots | null, Slots | null]>;
type Layout = { months: PageOf<MonthId>[]; days: PageOf<Day>[]; ways: Ways };
/** What is on screen: the positions, and which of two pages in one slot is the visible one */
type View = { at: Slots; swipedBy: Kind };

type Selection = {
  day: Day;
  slots: Slots;
  /** Until the pagers settle: what may be on screen and where they go. Adding or removing more drops frames. */
  moving: Layout | null;
  /** How many times the pagers had to be sent to `slots` from here, not by the finger */
  sends: number;
};

type Step = (from: Day, by: Kind, direction: Direction) => Day | null;

type Options = {
  /** The Day selected at first; the Month is always that Day's */
  start: Day;
  /** The width of a page */
  width: number;
  /** The Day one swipe leads to, `null` at the end of the range */
  step: Step;
};

export function usePagers({ start, width, step }: Options) {
  const stride = width + GAP;
  const [selection, setSelection] = useState<Selection>(() => ({
    day: start, slots: { month: 0, day: 0 }, moving: null, sends: 0,
  }));
  /** Ahead of the render, for taps and swipes that come quickly one after another */
  const latest = useRef(selection);
  const latestStep = useRef(step);

  const monthPosition = useSharedValue(0);
  const dayPosition = useSharedValue(0);
  /** Where the positions are or are on the way to */
  const target = useSharedValue<Slots>({ month: 0, day: 0 });
  const swipedBy = useSharedValue<Kind>('month');
  /** What React knows: the slots it has got to, and where a swipe leads from there */
  const known = useSharedValue<{ slots: Slots; ways: Ways } | null>(null);
  /** The running swipe: the Days' position where it began */
  const from = useSharedValue(0);
  /** While the Months go along with it: how far ahead of the Days they are */
  const monthsAhead = useSharedValue<number | null>(null);

  const update = useCallback((next: Selection) => setSelection((latest.current = next)), []);

  /** Selects the Day, whose pages get these slots. `sent`: the slots a swipe already sent the pagers to. */
  const select = useCallback((day: Day, slots: Slots, view: View, sent?: Slots) => {
    const now = latest.current;
    const { months, days } = layoutOf(now, latestStep.current);
    const next = {
      months: withPage(months, { slot: slots.month, id: monthOf(day) }, view.at.month),
      days: withPage(days, { slot: slots.day, id: day }, view.at.day),
    };
    update({
      day,
      slots,
      moving: { ...next, ways: waysFrom({ day, slots }, next, view, latestStep.current) },
      sends: sent && isSame(sent, slots) ? now.sends : now.sends + 1,
    });
  }, [update]);

  /** Selects the Day and animates there, by one page however far; false when it is selected already */
  const go = useCallback((day: Day) => {
    const now = latest.current;
    if (day === now.day) return false;
    const view = { at: { month: monthPosition.value, day: dayPosition.value }, swipedBy: swipedBy.value };
    select(day, slotsFor(day, now, layoutOf(now, latestStep.current), view), view);
    return true;
  }, [dayPosition, monthPosition, select, swipedBy]);

  /** Goes where a swipe would and returns that Day, `null` at the end of the range */
  const turn = useCallback((by: Kind, direction: Direction) => {
    const day = latestStep.current(latest.current.day, by, direction);
    if (day) go(day);
    return day;
  }, [go]);

  /** A swipe begins: when the pages around are not the ones it leads to, they get their places */
  const onGrab = useCallback((by: Kind, view: View) => {
    const now = latest.current;
    if (!now.moving && view.swipedBy === by) return;
    let { months, days } = layoutOf(now, latestStep.current);
    const ways = waysFrom(now, { months, days }, view, latestStep.current);
    for (const direction of [-1, 1] as const) {
      const slots = ways[by][side(direction)];
      const day = latestStep.current(now.day, by, direction);
      if (!slots || !day) continue;
      if (slots.month !== now.slots.month) {
        months = withPage(months, { slot: slots.month, id: monthOf(day) }, view.at.month);
      }
      days = withPage(days, { slot: slots.day, id: day }, view.at.day);
    }
    update({ ...now, moving: { months, days, ways } });
  }, [update]);

  const onSwipe = useCallback((by: Kind, direction: Direction, sent: Slots, view: View) => {
    const now = latest.current;
    const day = latestStep.current(now.day, by, direction);
    const slots = layoutOf(now, latestStep.current).ways[by][side(direction)];
    if (day && slots) select(day, slots, view, sent);
    // Nowhere to go: the UI thread guessed wrong, so send it back
    else update({ ...now, sends: now.sends + 1 });
  }, [select, update]);

  /** The neighbours get their pages; the ones kept for the animation go */
  const onSettled = useCallback((slots: Slots) => {
    const now = latest.current;
    // Another tap may have come meanwhile
    if (now.moving && isSame(slots, now.slots)) update({ ...now, moving: null });
  }, [update]);

  // Stable, so that a render during a swipe doesn't configure the gestures anew
  const { sendTo, byMonth, byDay } = useMemo(() => {
    const positions = { month: monthPosition, day: dayPosition };

    const settle = (kind: Kind, velocity = 0) => {
      'worklet';
      // Without a velocity it keeps the one of the running animation
      const spring = velocity ? { ...SPRING, velocity } : SPRING;
      positions[kind].value = withSpring(target.value[kind], spring, (finished) => {
        const { month, day } = target.value;
        // The later of the two reports
        if (finished && monthPosition.value === month && dayPosition.value === day) {
          scheduleOnRN(onSettled, target.value);
        }
      });
    };

    const sendTo = (slots: Slots) => {
      'worklet';
      target.value = slots;
      settle('month');
      settle('day');
    };

    /** `null` until React catches up with the last swipe */
    const ways = () => {
      'worklet';
      return known.value && isSame(known.value.slots, target.value) ? known.value.ways : null;
    };

    const viewNow = (): View => {
      'worklet';
      return { at: { month: monthPosition.value, day: dayPosition.value }, swipedBy: swipedBy.value };
    };

    const swipe = (by: Kind) => ({
      activeOffsetX: [-10, 10] as [number, number],
      failOffsetY: [-12, 12] as [number, number],
      maxPointers: 1,
      onActivate: () => {
        'worklet';
        cancelAnimation(dayPosition);
        // The other kind of swipe may lead to other pages: they change places only while neither is seen
        if (ways() && dayPosition.value === target.value.day) swipedBy.value = by;
        from.value = dayPosition.value;
        monthsAhead.value = null;
        scheduleOnRN(onGrab, by, viewNow());
      },
      onUpdate: (e: { translationX: number }) => {
        'worklet';
        const { month, day } = target.value;
        const before = dayPosition.value - day;
        let offset = from.value - day - e.translationX / stride;
        const to = ways()?.[by][side(offset)];
        if (to === null) {
          const most = (GIVE * width) / stride;
          offset = Math.sign(offset) * most * (1 - 1 / ((Math.abs(offset) * 0.6) / most + 1));
        } else if (to) {
          // Not past the page it leads to, unless it began there
          const farthest = Math.max(Math.abs(to.day - day), Math.abs(from.value - day));
          offset = Math.sign(offset) * Math.min(Math.abs(offset), farthest);
        }
        dayPosition.value = day + offset;

        // The Months go along from where they are; otherwise they are left to their own animation
        if (by === 'month' || (to && to.month !== month)) {
          monthsAhead.value ??= monthPosition.value - month - (before * offset > 0 ? before : 0);
          monthPosition.value = month + monthsAhead.value + offset;
        } else if (monthsAhead.value !== null) {
          monthsAhead.value = null;
          settle('month');
        }
      },
      onDeactivate: (e: { translationX: number; velocityX: number; canceled: boolean }) => {
        'worklet';
        // The translation counts from the activation, so after a very short flick there is none
        const moved = e.translationX || e.velocityX;
        const direction = moved < 0 ? 1 : -1;
        const counts =
          Math.abs(e.velocityX) >= FLICK
            ? e.velocityX * moved > 0
            : Math.abs(e.translationX) >= DISTANCE * width;
        const { month, day } = target.value;
        const around = ways();
        // A guess while not known; React corrects a wrong one
        const to = around
          ? around[by][side(direction)]
          : { month: month + (by === 'month' ? direction : 0), day: day + direction };
        if (!e.canceled && counts && to) {
          target.value = to;
          scheduleOnRN(onSwipe, by, direction, to, viewNow());
        }
        // At the end the content is slower than the finger, whose speed would pull it out further
        const velocity = e.canceled || !to ? 0 : -e.velocityX / stride;
        if (monthsAhead.value !== null || target.value.month !== month) settle('month', velocity);
        settle('day', velocity);
      },
    });

    return { sendTo, byMonth: swipe('month'), byDay: swipe('day') };
    // The rest never changes
  }, [stride, width]);
  const swipeMonths = usePanGesture(byMonth);
  const swipeDays = usePanGesture(byDay);

  const { day, slots, moving, sends } = selection;
  const layout = useMemo(() => layoutOf({ day, slots, moving }, step), [day, slots, moving, step]);
  useLayoutEffect(() => {
    latestStep.current = step;
    known.value = { slots, ways: layout.ways };
  }, [known, layout, slots, step]);
  useLayoutEffect(() => {
    if (sends > 0) scheduleOnUI(sendTo, latest.current.slots);
    // A swipe has sent them itself
  }, [sends]);

  const months = useMemo<Pager<MonthId>>(
    () => ({ pages: layout.months, slot: slots.month, position: monthPosition, swipedBy, stride }),
    [layout, slots, monthPosition, swipedBy, stride],
  );
  const days = useMemo<Pager<Day>>(
    () => ({ pages: layout.days, slot: slots.day, position: dayPosition, swipedBy, stride }),
    [layout, slots, dayPosition, swipedBy, stride],
  );
  return {
    /** The selected Day */
    day,
    /** False until it settles on another Day */
    still: moving === null,
    months,
    days,
    /** For the `GestureDetector`s around the areas */
    swipeMonths,
    swipeDays,
    go,
    turn,
  };
}

/** Of a pair for [earlier, later] */
function side(offset: number): 0 | 1 {
  'worklet';
  return offset > 0 ? 1 : 0;
}

function isSame(a: Slots, b: Slots): boolean {
  'worklet';
  return a.month === b.month && a.day === b.day;
}

type Current = Pick<Selection, 'day' | 'slots'>;
type Rows = Pick<Layout, 'months' | 'days'>;

/** When nothing moves: the current pages and where one swipe leads */
function layoutOf({ day, slots, moving }: Omit<Selection, 'sends'>, step: Step): Layout {
  if (moving) return moving;
  const months: PageOf<MonthId>[] = [{ slot: slots.month, id: monthOf(day) }];
  const days: PageOf<Day>[] = [{ slot: slots.day, id: day }];
  for (const direction of [-1, 1] as const) {
    const byMonth = step(day, 'month', direction);
    const byDay = step(day, 'day', direction);
    const slot = slots.day + direction;
    if (byMonth) months.push({ slot: slots.month + direction, id: monthOf(byMonth) });
    if (byMonth && byMonth === byDay) days.push({ slot, id: byDay });
    else {
      if (byMonth) days.push({ slot, id: byMonth, by: 'month' });
      if (byDay) days.push({ slot, id: byDay, by: 'day' });
    }
  }
  // At rest only the current pages are seen, so every swipe leads to the slots next to them
  const ways = waysFrom({ day, slots }, { months: [], days: [] }, { at: slots, swipedBy: 'day' }, step);
  return { months, days, ways };
}

function waysFrom(current: Current, rows: Rows, view: View, step: Step): Ways {
  const way = (by: Kind, direction: Direction) => {
    const day = step(current.day, by, direction);
    return day === null ? null : slotsFor(day, current, rows, view);
  };
  return { month: [way('month', -1), way('month', 1)], day: [way('day', -1), way('day', 1)] };
}

/** The slots for another Day and its Month: the nearest ones in the direction of time where nothing seen is replaced */
function slotsFor(day: Day, { day: from, slots }: Current, { months, days }: Rows, { at, swipedBy }: View): Slots {
  const direction = day > from ? 1 : -1;
  function free<Id>(pages: PageOf<Id>[], id: Id, current: number, position: number) {
    let slot = current + direction;
    const isTaken = (page: PageOf<Id>) =>
      page.slot === slot && page.id !== id && (page.by ?? swipedBy) === swipedBy && isSeen(slot, current, position);
    while (pages.some(isTaken)) slot += direction;
    return slot;
  }
  const month = monthOf(day);
  return {
    month: month === monthOf(from) ? slots.month : free(months, month, slots.month, at.month),
    day: free(days, day, slots.day, at.day),
  };
}

/** Whether the slot is on screen now or on the way to the current one */
const isSeen = (slot: number, current: number, position: number) =>
  slot > Math.min(position, current) - 1 && slot < Math.max(position, current) + 1;

/** Puts the page into its slot; ones too far to be seen go */
const withPage = <Id,>(pages: PageOf<Id>[], page: PageOf<Id>, position: number): PageOf<Id>[] => [
  ...pages.filter(
    ({ slot }) => slot !== page.slot && (Math.abs(slot - page.slot) <= 2 || isSeen(slot, page.slot, position)),
  ),
  page,
];

type PagerProps<Id> = { pager: Pager<Id>; style?: StyleProp<ViewStyle>; children: (id: Id, current: boolean) => ReactNode };

/** The pager's pages side by side. The current one gives the area its height, its neighbours lie over it. */
export function Pages<Id extends string>({ pager, style, children }: PagerProps<Id>) {
  return pager.pages.map((page) => (
    <Page key={`${page.slot}:${page.id}`} pager={pager} page={page} style={style}>
      {children(page.id, page.slot === pager.slot)}
    </Page>
  ));
}

/** The pager's texts all in one place, filling it: the old one is gone by halfway, then the new one appears */
export function Blends<Id extends string>({ pager, style, children }: PagerProps<Id>) {
  return pager.pages.map((page) => (
    <Blend key={`${page.slot}:${page.id}`} pager={pager} page={page} style={style}>
      {children(page.id, page.slot === pager.slot)}
    </Blend>
  ));
}

type PageProps<Id> = { pager: Pager<Id>; page: PageOf<Id>; style: StyleProp<ViewStyle>; children: ReactNode };

function Page<Id>({ pager, page: { slot, by }, style, children }: PageProps<Id>) {
  const { position, swipedBy, stride } = pager;
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: (slot - position.value) * stride }],
    opacity: by === undefined || by === swipedBy.value ? 1 : 0,
  }));
  return (
    <Animated.View {...only(slot === pager.slot)} style={[slot !== pager.slot && styles.neighbour, style, moved]}>
      {children}
    </Animated.View>
  );
}

function Blend<Id>({ pager, page: { slot }, style, children }: PageProps<Id>) {
  const { position } = pager;
  const blended = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - 2 * Math.abs(slot - position.value)) }));
  return (
    <Animated.View {...only(slot === pager.slot)} style={[StyleSheet.absoluteFill, style, blended]}>
      {children}
    </Animated.View>
  );
}

/** Only the current page can be touched and read out, during the animation too */
const only = (current: boolean) =>
  ({
    pointerEvents: current ? 'auto' : 'none',
    importantForAccessibility: current ? 'auto' : 'no-hide-descendants',
  }) as const;

const styles = StyleSheet.create({
  neighbour: { position: 'absolute', top: 0, left: 0, right: 0 },
});
