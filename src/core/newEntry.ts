import { dayOf } from './calendar';
import type { Day, Entry, Time } from './data';
import { isOvernight, timeOf, minutesOfTime } from './time';

const DEFAULT_START: Time = '08:00';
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
