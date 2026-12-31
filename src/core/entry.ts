import { isDay } from './calendar';
import type { Day, EntryTime } from './data';
import { DAY_MINUTES, isTime } from './time';

export type EntryDraft = { day: Day; description: string } & EntryTime;

export type EntryProblem = 'dayInvalid' | 'dayTooLate' | DescriptionProblem | TimeProblem;

export type DescriptionProblem = 'descriptionMissing' | 'descriptionTooLong';

export const TIME_PROBLEMS = ['durationOutOfRange', 'timeInvalid', 'endEqualsStart'] as const;

export type TimeProblem = (typeof TIME_PROBLEMS)[number];

const MAX_DESCRIPTION = 100;

export function normalize(draft: EntryDraft): EntryDraft {
  const { day, description } = draft;
  const time =
    'start' in draft ? { start: draft.start, end: draft.end } : { minutes: draft.minutes };
  return { day, description: description.trim(), ...time };
}

/** Expects a normalized draft; `lastDay` is the last Day it may have */
export function findProblems(draft: EntryDraft, lastDay: Day): EntryProblem[] {
  const { day, description } = draft;
  const problems: EntryProblem[] = [];
  if (!isDay(day)) problems.push('dayInvalid');
  else if (day > lastDay) problems.push('dayTooLate');
  const descriptionProblem = findDescriptionProblem(description);
  if (descriptionProblem) problems.push(descriptionProblem);
  const timeProblem = findTimeProblem(draft);
  if (timeProblem) problems.push(timeProblem);
  return problems;
}

/** Of an Entry, Expense or Deduction; expects it trimmed */
export function findDescriptionProblem(description: string): DescriptionProblem | null {
  if (!description) return 'descriptionMissing';
  return [...description].length > MAX_DESCRIPTION ? 'descriptionTooLong' : null;
}

export function findTimeProblem(time: EntryTime): TimeProblem | null {
  if ('minutes' in time) {
    const { minutes } = time;
    const inRange = Number.isInteger(minutes) && minutes > 0 && minutes < DAY_MINUTES;
    return inRange ? null : 'durationOutOfRange';
  }
  if (!isTime(time.start) || !isTime(time.end)) return 'timeInvalid';
  return time.start === time.end ? 'endEqualsStart' : null;
}
