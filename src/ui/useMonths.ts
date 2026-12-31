import { useMemo } from 'react';
import type { MonthId, MonthView } from '../core';
import { useApp } from './AppContext';

/** `app.month`, but the same object until a stored change or another date, so that memoized pages don't render again */
export function useMonths(): (id: MonthId) => MonthView {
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
