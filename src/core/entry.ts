import { isDay } from './calendar';
import type { Day, Entry } from './data';

export type EntryDraft = Omit<Entry, 'id'>;

export type EntryProblem =
  | 'dayInvalid'
  | 'dayInFuture'
  | 'descriptionMissing'
  | 'descriptionTooLong'
  | 'durationOutOfRange';

const MAX_DESCRIPTION = 100;
const DAY_MINUTES = 24 * 60;

export function normalize(draft: EntryDraft): EntryDraft {
  return { day: draft.day, description: draft.description.trim(), minutes: draft.minutes };
}

/** Expects a normalized draft */
export function findProblems({ day, description, minutes }: EntryDraft, today: Day): EntryProblem[] {
  const problems: EntryProblem[] = [];
  if (!isDay(day)) problems.push('dayInvalid');
  else if (day > today) problems.push('dayInFuture');
  if (!description) problems.push('descriptionMissing');
  else if ([...description].length > MAX_DESCRIPTION) problems.push('descriptionTooLong');
  if (!Number.isInteger(minutes) || minutes < 1 || minutes >= DAY_MINUTES) {
    problems.push('durationOutOfRange');
  }
  return problems;
}
