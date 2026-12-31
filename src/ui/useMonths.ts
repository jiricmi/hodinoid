import { useMemo } from 'react';
import type { MonthId, MonthView } from '../core';
import { useApp } from './AppContext';

/** The Months, each computed once until the next stored change */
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, revision, today]);
}
