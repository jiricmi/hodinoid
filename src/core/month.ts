import type { Month, MonthId } from './data';

/** A new Month takes the Hourly Rate of the closest earlier one, or none */
export function withMonthOpened(months: Month[], month: MonthId): Month[] {
  if (months.some((m) => m.month === month)) return months;
  const earlier = months.filter((m) => m.month < month).sort(byMonth).at(-1);
  const opened = { month, hourlyRate: earlier?.hourlyRate ?? null, invoiced: false };
  return [...months, opened].sort(byMonth);
}

const byMonth = (a: Month, b: Month) => (a.month < b.month ? -1 : 1);

export const withHourlyRate = (months: Month[], month: MonthId, hourlyRate: string | null) =>
  months.map((m) => (m.month === month ? { ...m, hourlyRate } : m));

export const withInvoiced = (months: Month[], month: MonthId, invoiced: boolean) =>
  months.map((m) => (m.month === month ? { ...m, invoiced } : m));
