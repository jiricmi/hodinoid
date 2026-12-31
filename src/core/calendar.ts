import type { Day, MonthId } from './data';

const pad = (n: number) => String(n).padStart(2, '0');

/** The local calendar date */
export function dayOf(date: Date): Day {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const monthOf = (day: Day): MonthId => day.slice(0, 7);

export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

export const isMonth = (text: string) => isDay(`${text}-01`);

export function dayAfter(day: Day, count: 1 | -1): Day {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** The last Day an Entry can have: the last one of the next Month */
export const lastDay = (today: Day): Day => dayAfter(`${monthAfter(monthAfter(monthOf(today), 1), 1)}-01`, -1);

/** 0 is Monday, 6 is Sunday */
export const weekdayOf = (day: Day): number =>
  (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

/** Every Day of the Month in weeks from Monday; `null` fills up the first and last one */
export function weeksOf(month: MonthId): (Day | null)[][] {
  const [year, number] = month.split('-').map(Number) as [number, number];
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const cells: (Day | null)[] = Array(weekdayOf(`${month}-01`)).fill(null);
  for (let date = 1; date <= length; date++) cells.push(`${month}-${pad(date)}`);
  while (cells.length % 7 > 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

export function monthAfter(month: MonthId, count: 1 | -1): MonthId {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + count)).toISOString().slice(0, 7);
}
