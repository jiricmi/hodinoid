import { dayAfter, monthAfter, monthOf } from './calendar';
import type { Day, Entry, EntryTime, MonthId, Time } from './data';
import { minutesOf, minutesOfTime } from './time';

type Timed = { day: Day } & EntryTime;

/** The Entries whose Time Range shares at least one minute with this one */
export const overlapsOf = (timed: Timed, entries: Entry[]): Entry[] =>
  near(entries, timed.day, timed.day).filter((entry) => overlap(timed, entry));

/** The Month's Days with an Entry overlapping another one, be it in a neighbouring Month */
export function overlappingDays(entries: Entry[], month: MonthId): Set<Day> {
  const around = near(entries, `${month}-01`, dayAfter(`${monthAfter(month, 1)}-01`, -1));
  const overlapping = around.filter(
    (entry) =>
      monthOf(entry.day) === month &&
      around.some((other) => other.id !== entry.id && overlap(entry, other)),
  );
  return new Set(overlapping.map(({ day }) => day));
}

/** Those that can overlap something on these Days: a Time Range is shorter than 24 hours */
function near(entries: Entry[], first: Day, last: Day): Entry[] {
  const [from, to] = [dayAfter(first, -1), dayAfter(last, 1)];
  return entries.filter(({ day }) => day >= from && day <= to);
}

function overlap(a: Timed, b: Timed): boolean {
  if (!('start' in a) || !('start' in b)) return false;
  const [startA, startB] = [startOf(a), startOf(b)];
  return startA < startB + minutesOf(b) && startB < startA + minutesOf(a);
}

/** Minutes on the clock since 1970, ignoring daylight saving */
const startOf = ({ day, start }: { day: Day; start: Time }) =>
  Date.parse(`${day}T00:00:00Z`) / 60_000 + minutesOfTime(start);
