import { useMemo } from 'react';
import { AccessibilityInfo } from 'react-native';
import { monthOf, type Day, type MonthId, type MonthView } from '../core';
import { formatMonth } from '../texts/format';
import { useApp, useTexts } from './AppContext';
import type { Direction, Kind } from './pagers';

type Months = (id: MonthId) => MonthView;

/** `app.month`, but the same object until a stored change or another date, so that memoized pages don't render again */
export function useMonths(): Months {
  const app = useApp();
  const revision = app.revision();
  const today = app.today();
  return useMemo(() => {
    const known = new Map<MonthId, MonthView>();
    return (id) => {
      const month = known.get(id) ?? app.month(id);
      known.set(id, month);
      return month;
    };
    // `revision` and `today` stand for what the Months are made of
  }, [app, revision, today]);
}

/** The Day selected on entering the Month next to this Day's one, `null` at the end of the range */
export function stepByMonth(months: Months, from: Day, direction: Direction): Day | null {
  const { previous, next } = months(monthOf(from));
  const id = direction > 0 ? next : previous;
  return id && months(id).initialDay;
}

/** For ‹ › and the Month list: the screen reader says which Month they led to. `turn` is the pagers'. */
export function useMonthTurn(turn: (by: Kind, direction: Direction) => Day | null) {
  const t = useTexts();
  const announce = (day: Day) => AccessibilityInfo.announceForAccessibility(formatMonth(t, monthOf(day)));
  function turnMonth(direction: Direction) {
    const day = turn('month', direction);
    if (day) announce(day);
  }
  return { turnMonth, announce };
}
