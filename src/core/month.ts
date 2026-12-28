import type { Month, MonthId } from './data';

export function withMonthOpened(months: Month[], month: MonthId): Month[] {
  if (months.some((m) => m.month === month)) return months;
  return [...months, { month, hourlyRate: null, invoiced: false }].sort((a, b) =>
    a.month < b.month ? -1 : 1,
  );
}
