/**
 * Two linked pagers: a row of Months and a row of Days, swiped and animated together.
 *
 * Every page has a fixed slot number and lies at (slot - position) pages, so a change of the selection moves
 * nothing on screen. Only the position animates, on the UI thread; React puts pages around it.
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

/** One of the pagers, to be drawn by `Pages` or `Blends` */
export type Row<Id> = {
  pages: PageOf<Id>[];
  /** The slot of the current page; the others are hidden from touches and the screen reader */
  slot: number;
  position: SharedValue<number>;
  swipedBy: SharedValue<Kind>;
  /** How far apart the pages lie */
  stride: number;
};

type Selection = {
  day: Day;
  slots: Slots;
  /** While animating, what was on screen when it began and the new page: adding or removing more drops frames */
  moving: { months: PageOf<MonthId>[]; days: PageOf<Day>[] } | null;
  /** Changes when the pagers have to be sent to `slots` from here, not by the finger */
  push: number;
};

/** What the UI thread knows about the neighbours; pairs are for [earlier, later] */
type Around = { slots: Slots; reach: Record<Kind, [boolean, boolean]>; crosses: [boolean, boolean] };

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
    day: start, slots: { month: 0, day: 0 }, moving: null, push: 0,
  }));
  /** Ahead of the render, for taps and swipes that come quickly one after another */
  const latest = useRef(selection);
  const latestStep = useRef(step);

  const monthPosition = useSharedValue(0);
  const dayPosition = useSharedValue(0);
  /** Where the positions are or are on the way to */
  const target = useSharedValue<Slots>({ month: 0, day: 0 });
  const swipedBy = useSharedValue<Kind>('month');
  const around = useSharedValue<Around>({
    slots: { month: 0, day: 0 },
    reach: { month: [false, false], day: [false, false] },
    crosses: [false, false],
  });
  /** The running swipe: the offset where it began, and whether it moves the Months */
  const from = useSharedValue(0);
  const movesMonths = useSharedValue(false);

  const update = useCallback((next: Selection) => setSelection((latest.current = next)), []);

  /** `sent`: the slots a swipe already sent the pagers to */
  const select = useCallback((day: Day, sent?: Slots) => {
    const now = latest.current;
    if (day === now.day) return false;
    const direction = day > now.day ? 1 : -1;
    const month = monthOf(day);
    const slots = {
      month: now.slots.month + (month === monthOf(now.day) ? 0 : direction),
      day: now.slots.day + direction,
    };
    const { months, days } = pagesOf(now, latestStep.current);
    const inPlace = sent?.month === slots.month && sent.day === slots.day;
    update({
      day,
      slots,
      moving: { months: withPage(months, slots.month, month), days: withPage(days, slots.day, day) },
      push: inPlace ? now.push : now.push + 1,
    });
    return true;
  }, [update]);

  /** Selects the Day and animates there, by one page however far; false when it is selected already */
  const go = useCallback((day: Day) => select(day), [select]);

  /** Goes where a swipe would and returns that Day, `null` at the end of the range */
  const turn = useCallback((by: Kind, direction: Direction) => {
    const day = latestStep.current(latest.current.day, by, direction);
    if (day) select(day);
    return day;
  }, [select]);

  const onSwipe = useCallback((by: Kind, direction: Direction, sent: Slots) => {
    const day = latestStep.current(latest.current.day, by, direction);
    // Nowhere to go: the UI thread guessed wrong, so send it back
    if (!day || !select(day, sent)) update({ ...latest.current, push: latest.current.push + 1 });
  }, [select, update]);

  /** The neighbours get their pages; the ones kept for the animation go */
  const onStill = useCallback(() => {
    if (latest.current.moving) update({ ...latest.current, moving: null });
  }, [update]);
  const onSettled = useCallback((daySlot: number) => {
    // Another tap may have come meanwhile
    if (daySlot === latest.current.slots.day) onStill();
  }, [onStill]);

  // Stable, so that a render during a swipe doesn't configure the gestures anew
  const { sendTo, byMonth, byDay } = useMemo(() => {
    /** Both positions always end together, so the Days' one reports */
    const settle = (kind: Kind, velocity = 0) => {
      'worklet';
      const slot = target.value[kind];
      const position = kind === 'month' ? monthPosition : dayPosition;
      // Without a velocity it keeps the one of the running animation
      position.value = withSpring(slot, velocity ? { ...SPRING, velocity } : SPRING, (finished) => {
        if (finished && kind === 'day') scheduleOnRN(onSettled, slot);
      });
    };

    const sendTo = (slots: Slots) => {
      'worklet';
      target.value = slots;
      for (const kind of ['month', 'day'] as const) {
        const position = kind === 'month' ? monthPosition : dayPosition;
        // After many quick taps never more than a page and a half behind
        const behind = slots[kind] - position.value;
        if (Math.abs(behind) > 1.5) position.value = slots[kind] - Math.sign(behind) * 1.5;
        settle(kind);
      }
    };

    /** `null` until React catches up with the last swipe */
    const known = () => {
      'worklet';
      const { slots } = around.value;
      return slots.month === target.value.month && slots.day === target.value.day ? around.value : null;
    };
    /** A guess while not known; React corrects a wrong one */
    const canGo = (by: Kind, offset: number) => {
      'worklet';
      return known()?.reach[by][offset > 0 ? 1 : 0] ?? true;
    };
    const crosses = (offset: number) => {
      'worklet';
      // While not known: the Months still coming along go on doing so on the side they come from
      return offset !== 0 && (known()?.crosses[offset > 0 ? 1 : 0] ?? (movesMonths.value && offset * from.value > 0));
    };

    const swipe = (by: Kind) => ({
      activeOffsetX: [-10, 10] as [number, number],
      failOffsetY: [-12, 12] as [number, number],
      maxPointers: 1,
      onActivate: () => {
        'worklet';
        cancelAnimation(monthPosition);
        cancelAnimation(dayPosition);
        // The other kind of swipe may show other pages, and may not move the Months: let it end first
        if (swipedBy.value !== by) {
          monthPosition.value = target.value.month;
          dayPosition.value = target.value.day;
          swipedBy.value = by;
        }
        from.value = clamp(dayPosition.value - target.value.day);
        movesMonths.value = by === 'month' || monthPosition.value !== target.value.month;
        scheduleOnRN(onStill);
      },
      onUpdate: (e: { translationX: number }) => {
        'worklet';
        let offset = from.value - e.translationX / stride;
        if (!canGo(by, offset)) {
          const most = (GIVE * width) / stride;
          const pulled = Math.abs(offset);
          offset = Math.sign(offset) * most * (1 - 1 / ((pulled * 0.6) / most + 1));
        }
        offset = clamp(offset);
        dayPosition.value = target.value.day + offset;
        if (by === 'month' || crosses(offset)) {
          movesMonths.value = true;
          monthPosition.value = target.value.month + offset;
        } else if (movesMonths.value) {
          movesMonths.value = false;
          monthPosition.value = target.value.month;
        }
      },
      onDeactivate: (e: { translationX: number; velocityX: number; canceled: boolean }) => {
        'worklet';
        const direction = e.translationX < 0 ? 1 : -1;
        const counts =
          Math.abs(e.velocityX) >= FLICK
            ? e.velocityX * e.translationX > 0
            : Math.abs(e.translationX) >= DISTANCE * width;
        const free = canGo(by, direction);
        if (!e.canceled && counts && free) {
          const crossed = by === 'month' || crosses(direction);
          target.value = {
            month: target.value.month + (crossed ? direction : 0),
            day: target.value.day + direction,
          };
          movesMonths.value ||= crossed;
          scheduleOnRN(onSwipe, by, direction, target.value);
        }
        // At the end the content is slower than the finger, whose speed would pull it out further
        const velocity = e.canceled || !free ? 0 : -e.velocityX / stride;
        settle('day', velocity);
        if (movesMonths.value) settle('month', velocity);
      },
    });

    return { sendTo, byMonth: swipe('month'), byDay: swipe('day') };
    // The rest never changes
  }, [stride, width]);
  const swipeMonths = usePanGesture(byMonth);
  const swipeDays = usePanGesture(byDay);

  const { day, slots, moving, push } = selection;
  useLayoutEffect(() => {
    latestStep.current = step;
    const reach = (by: Kind): [boolean, boolean] => [step(day, by, -1) !== null, step(day, by, 1) !== null];
    const crossing = (direction: Direction) => {
      const next = step(day, 'day', direction);
      return next !== null && monthOf(next) !== monthOf(day);
    };
    around.value = {
      slots,
      reach: { month: reach('month'), day: reach('day') },
      crosses: [crossing(-1), crossing(1)],
    };
  }, [around, day, slots, step]);
  useLayoutEffect(() => {
    if (push > 0) scheduleOnUI(sendTo, latest.current.slots);
    // Only a push sends them; a swipe is there already
  }, [push]);

  const pages = pagesOf({ day, slots, moving }, step);
  const row = { swipedBy, stride };
  return {
    /** The selected Day */
    day,
    /** False while it animates to another Day */
    still: moving === null,
    months: { ...row, pages: pages.months, slot: slots.month, position: monthPosition } satisfies Row<MonthId>,
    days: { ...row, pages: pages.days, slot: slots.day, position: dayPosition } satisfies Row<Day>,
    /** For the `GestureDetector`s around the areas */
    swipeMonths,
    swipeDays,
    go,
    turn,
  };
}

/** Both rows' pages; when still, the current one and where one swipe leads */
function pagesOf({ day, slots, moving }: Omit<Selection, 'push'>, step: Step) {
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
  return { months, days };
}

/** Puts the page into its slot; ones too far to be seen go */
const withPage = <Id,>(pages: PageOf<Id>[], slot: number, id: Id): PageOf<Id>[] => [
  ...pages.filter((page) => page.slot !== slot && Math.abs(page.slot - slot) <= 2),
  { slot, id },
];

function clamp(offset: number): number {
  'worklet';
  return Math.max(-1, Math.min(1, offset));
}

type RowProps<Id> = { row: Row<Id>; style?: StyleProp<ViewStyle>; children: (id: Id, current: boolean) => ReactNode };

/** The row's pages side by side. The current one gives the area its height, its neighbours lie over it. */
export function Pages<Id extends string>({ row, style, children }: RowProps<Id>) {
  return row.pages.map((page) => (
    <Page key={`${page.slot}:${page.id}`} row={row} page={page} style={style}>
      {children(page.id, page.slot === row.slot)}
    </Page>
  ));
}

/** The row's texts all in one place, filling it: the old one is gone by halfway, then the new one appears */
export function Blends<Id extends string>({ row, style, children }: RowProps<Id>) {
  return row.pages.map((page) => (
    <Blend key={`${page.slot}:${page.id}`} row={row} page={page} style={style}>
      {children(page.id, page.slot === row.slot)}
    </Blend>
  ));
}

type PageProps<Id> = { row: Row<Id>; page: PageOf<Id>; style: StyleProp<ViewStyle>; children: ReactNode };

function Page<Id>({ row, page: { slot, by }, style, children }: PageProps<Id>) {
  const { position, swipedBy, stride } = row;
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: (slot - position.value) * stride }],
    opacity: by === undefined || by === swipedBy.value ? 1 : 0,
  }));
  return (
    <Animated.View {...only(slot === row.slot)} style={[slot !== row.slot && styles.neighbour, style, moved]}>
      {children}
    </Animated.View>
  );
}

function Blend<Id>({ row, page: { slot }, style, children }: PageProps<Id>) {
  const { position } = row;
  const blended = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - 2 * Math.abs(slot - position.value)) }));
  return (
    <Animated.View {...only(slot === row.slot)} style={[StyleSheet.absoluteFill, style, blended]}>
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
