import { dayAfter } from './calendar';
import type { Day, EntryTime, Time } from './data';

export const DAY_MINUTES = 24 * 60;

export const isTime = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

/** Minutes since midnight */
export const minutesOfTime = (time: Time): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** The time on the clock, starting over at midnight */
export function timeOf(minutes: number): Time {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
}

/** The Duration; of a Time Range the difference on the clock, ignoring daylight saving */
export function minutesOf(time: EntryTime): number {
  if ('minutes' in time) return time.minutes;
  return (minutesOfTime(time.end) - minutesOfTime(time.start) + DAY_MINUTES) % DAY_MINUTES;
}

export const isOvernight = ({ start, end }: { start: Time; end: Time }) => end < start;

/** The Day a Time Range starting on `day` ends on */
export const endDayOf = (day: Day, range: { start: Time; end: Time }): Day =>
  isOvernight(range) ? dayAfter(day, 1) : day;
