import type { Currency, Day, ExpenseOrDeduction, MonthId, TimerView } from '../core';
import { dayOf, weekdayOf } from '../core/calendar';
import { signedAmount } from '../core/money';
import type { Texts } from './index';

/** `90` → `1:30` */
export const formatDuration = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

/** `2026-12` → `December 2026` */
export const formatMonth = (t: Texts, month: MonthId) =>
  t.month(Number(month.slice(5)), Number(month.slice(0, 4)));

/** `2026-12-28` → `Mon 28 Dec` */
export const formatDay = (t: Texts, day: Day) =>
  t.day(weekdayOf(day), Number(day.slice(8)), Number(day.slice(5, 7)));

/** When a Timer started: `08:12`, or `Mon 28 Dec 08:12` when it wasn't today */
export const formatStart = (t: Texts, { day, start }: Pick<TimerView, 'day' | 'start'>, today: Day) =>
  day === today ? start : `${formatDay(t, day)} ${start}`;

/** `2026-12-28T17:20:00Z` → `Mon 28 Dec 18:20`, in the phone's time zone */
export function formatMoment(t: Texts, moment: string) {
  const date = new Date(moment);
  return `${formatDay(t, dayOf(date))} ${formatTime(date)}`;
}

const formatTime = (date: Date) =>
  `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;

/** `2026-12-28T17:20:00Z` → `Mon 28 Dec 2026 18:20`; where it may be long ago */
export function formatLongMoment(t: Texts, moment: string) {
  const date = new Date(moment);
  return `${formatDay(t, dayOf(date))} ${date.getFullYear()} ${formatTime(date)}`;
}

/** `30764.50` → `CZK 30,764.50`, `-371.00` → `−CZK 371.00`; for the Hourly Rate too */
export function formatAmount(t: Texts, amount: string, currency: Currency) {
  const below = amount.startsWith('-');
  return `${below ? '−' : ''}${t.money(formatDecimal(t, below ? amount.slice(1) : amount), currency)}`;
}

/** Above zero with a `+`: `6200.00` → `+CZK 6,200.00`. Never for the Amount to Invoice. */
export function formatSignedAmount(t: Texts, amount: string, currency: Currency) {
  const above = !amount.startsWith('-') && /[1-9]/.test(amount);
  return `${above ? '+' : ''}${formatAmount(t, amount, currency)}`;
}

/** An Expense with a `+`, a Deduction with a `−` */
export const formatExpenseOrDeduction = (
  t: Texts,
  expenseOrDeduction: Pick<ExpenseOrDeduction, 'kind' | 'amount'>,
  currency: Currency,
) => formatSignedAmount(t, signedAmount(expenseOrDeduction), currency);

/** `30764.50` → `30,764.50`; never below zero, the sign goes before the Currency */
export function formatDecimal(t: Texts, decimal: string) {
  const [whole, fraction] = decimal.split('.') as [string, string];
  return t.decimal(whole.split(/(?=(?:\d{3})+$)/), fraction);
}

/** `1650.00` → `1650`, `1650.50` → `1650.50`: the way it is typed; for the Hourly Rate, Expenses and Deductions */
export function formatTypedAmount(t: Texts, amount: string) {
  const [whole, fraction] = amount.split('.') as [string, string];
  return fraction === '00' ? whole : t.decimal([whole], fraction);
}
