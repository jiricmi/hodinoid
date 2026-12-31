import { dayOf } from './calendar';

const HOUR = 60 * 60 * 1000;

/** Whether the screen goes to today when the app, left at `left`, is back at `now` */
export function returnsToToday(left: Date, now: Date): boolean {
  return now.getTime() - left.getTime() >= HOUR || dayOf(left) !== dayOf(now);
}
