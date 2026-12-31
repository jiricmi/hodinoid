import { isMonth } from './calendar';
import {
  CURRENCIES, FORMAT_VERSION, LANGUAGES, TIME_STEPS, type Data, type Entry, type Month, type Settings,
} from './data';
import { findProblems, normalize, type EntryDraft } from './entry';
import { parseHourlyRate } from './money';
import { headerLines, MAX_HEADER_LINES } from './timesheet';

/** By format version: turns the content of a file in it into the next version's. The version itself is seen to. */
type Converters = Record<number, (old: any) => object>;

/** Raising `FORMAT_VERSION` takes a converter from the last one here */
const CONVERTERS: Converters = {
  1: ({ months, ...rest }) => ({
    ...rest,
    months: months.map((month: object) => ({ ...month, expensesAndDeductions: [] })),
  }),
};

/** What a file holds, in the current format but not validated. Throws when it can't be read. */
export function convert(text: string): { from: number; content: any } | 'newer' {
  let content = JSON.parse(text);
  const from = content?.formatVersion;
  if (!Number.isInteger(from)) throw new Error('No format version');
  if (from > FORMAT_VERSION) return 'newer';
  for (let version = from; version < FORMAT_VERSION; version++) {
    const next = CONVERTERS[version];
    if (!next) throw new Error(`Unknown format version: ${from}`);
    content = { ...next(content), formatVersion: version + 1 };
  }
  return { from, content };
}

/** The Backup in a file, fully validated */
export function parseBackup(text: string): Data | 'unreadable' | 'newer' {
  try {
    const converted = convert(text);
    return converted === 'newer' ? converted : validated(converted.content);
  } catch {
    return 'unreadable';
  }
}

/** Throws unless the app itself could have written it. Takes over only what belongs in the format. */
function validated({ installId, writtenAt, settings, months, entries }: any): Data {
  check(isText(installId) && isText(writtenAt) && MOMENT.test(writtenAt) && !Number.isNaN(Date.parse(writtenAt)));
  check(Array.isArray(months) && Array.isArray(entries));
  const data = {
    formatVersion: FORMAT_VERSION,
    installId,
    writtenAt,
    settings: validSettings(settings),
    months: (months as unknown[]).map(validMonth),
    entries: (entries as unknown[]).map(validEntry),
  } satisfies Data;
  const opened = new Set(data.months.map(({ month }) => month));
  check(opened.size === months.length);
  check(new Set(data.entries.map(({ id }) => id)).size === entries.length);
  check(data.entries.every(({ day }) => opened.has(day.slice(0, 7))));
  return data;
}

const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function check(valid: boolean) {
  if (!valid) throw new Error('Not valid');
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

function validSettings({ language, currency, timeStep, timesheetHeader }: any): Settings {
  check(LANGUAGES.includes(language) && CURRENCIES.includes(currency) && TIME_STEPS.includes(timeStep));
  check(typeof timesheetHeader === 'string' && headerLines(timesheetHeader).length <= MAX_HEADER_LINES);
  return { language, currency, timeStep, timesheetHeader };
}

function validMonth({ month, hourlyRate, invoiced, expensesAndDeductions }: any): Month {
  check(typeof month === 'string' && isMonth(month) && typeof invoiced === 'boolean');
  check(hourlyRate === null || (typeof hourlyRate === 'string' && parseHourlyRate(hourlyRate) === hourlyRate));
  return { month, hourlyRate, invoiced, expensesAndDeductions };
}

function validEntry({ id, day, description, start, end, minutes }: any): Entry {
  check(isText(id) && typeof day === 'string' && typeof description === 'string');
  // Exactly one of the two, whole
  check(minutes === undefined ? isText(start) && isText(end) : start === undefined && end === undefined);
  const entry: EntryDraft = { day, description, ...(minutes === undefined ? { start, end } : { minutes }) };
  // A Day still to come here may have come where, or when, the Backup was written
  check(findProblems(normalize(entry), LAST_DAY).length === 0);
  return { id, ...entry };
}
const LAST_DAY = '9999-12-31';
