import { dayOf } from './calendar';
import type { Day, Entry, Time } from './data';
import type { EntryMode } from './phone';
import { isOvernight, minutesOf, minutesOfTime, timeOf } from './time';

/** The form's times in both modes; only those of its `mode` are saved */
export type FormTimes = { mode: EntryMode; start: Time; end: Time; minutes: number };

const DEFAULT_START: Time = '09:00';
const DEFAULT_MINUTES = 60;

/** What the times of a new Entry on `day` start at */
export function defaultTimes(entries: Entry[], day: Day, now: Date, timeStep: number) {
  const ends = entries.flatMap((entry) =>
    entry.day === day && 'start' in entry && !isOvernight(entry) ? [entry.end] : [],
  );
  const start = ends.sort().at(-1) ?? DEFAULT_START;

  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const roundedNow = minutesNow - (minutesNow % timeStep);
  const untilNow = day === dayOf(now) && roundedNow >= minutesOfTime(start) + timeStep;
  const end = timeOf(untilNow ? roundedNow : minutesOfTime(start) + DEFAULT_MINUTES);

  return { start, end, minutes: DEFAULT_MINUTES };
}

/** The times of a stored Entry. Without a Time Range it offers one of the same Duration. */
export function timesOf(entry: Entry, entries: Entry[], now: Date, timeStep: number): FormTimes {
  if ('start' in entry) {
    return { mode: 'timeRange', start: entry.start, end: entry.end, minutes: minutesOf(entry) };
  }
  const { start, end } = defaultTimes(entries, entry.day, now, timeStep);
  const range = switchMode({ mode: 'duration', start, end, minutes: entry.minutes }, 'timeRange');
  return { ...range, mode: 'duration' };
}

/** Switches the mode of an edited Entry, keeping its Duration; a Time Range also keeps its start */
export function switchMode(times: FormTimes, mode: EntryMode): FormTimes {
  if (mode === times.mode) return times;
  const { start, end, minutes } = times;
  if (mode === 'duration') return { ...times, mode, minutes: minutesOf({ start, end }) || minutes };
  return { ...times, mode, end: minutes ? timeOf(minutesOfTime(start) + minutes) : end };
}
