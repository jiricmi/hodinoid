import type { ExpenseOrDeduction, Month, MonthId } from './data';

/** A new Month takes the Hourly Rate of the closest earlier one, or none */
export function withMonthOpened(months: Month[], month: MonthId): Month[] {
  if (months.some((m) => m.month === month)) return months;
  const earlier = months.filter((m) => m.month < month).sort(byMonth).at(-1);
  const hourlyRate = earlier?.hourlyRate ?? null;
  const opened: Month = { month, hourlyRate, invoiced: false, expensesAndDeductions: [] };
  return [...months, opened].sort(byMonth);
}

export const byMonth = (a: Month, b: Month) => (a.month < b.month ? -1 : 1);

/**
 * Also changes the next opened Month if it has not begun yet and still has the rate taken over; no rate
 * counts as one too. A Month that has begun never changes by itself.
 */
export function withHourlyRate(
  months: Month[],
  month: MonthId,
  hourlyRate: string | null,
  current: MonthId,
): Month[] {
  const changed = months.find((m) => m.month === month);
  if (!changed) return months;
  const next = months.filter((m) => m.month > month).sort(byMonth).at(0);
  const carriesOver = next && next.month > current && next.hourlyRate === changed.hourlyRate;
  return months.map((m) => (m === changed || (carriesOver && m === next) ? { ...m, hourlyRate } : m));
}

export const withInvoiced = (months: Month[], month: MonthId, invoiced: boolean) =>
  months.map((m) => (m.month === month ? { ...m, invoiced } : m));

/** In a Month already opened; one with a stored `id` takes its place, a new one comes last */
export const withExpenseOrDeduction = (months: Month[], month: MonthId, saved: ExpenseOrDeduction) =>
  months.map((m) => {
    if (m.month !== month) return m;
    const list = m.expensesAndDeductions;
    const expensesAndDeductions = list.some(({ id }) => id === saved.id)
      ? list.map((old) => (old.id === saved.id ? saved : old))
      : [...list, saved];
    return { ...m, expensesAndDeductions };
  });

export const withoutExpenseOrDeduction = (months: Month[], month: MonthId, id: string) =>
  months.map((m) =>
    m.month === month
      ? { ...m, expensesAndDeductions: m.expensesAndDeductions.filter((old) => old.id !== id) }
      : m,
  );
