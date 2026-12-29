import { dayOf, isDay, monthAfter, monthOf, weeksOf } from './calendar';
import { emptyData, type Data, type Day, type Entry, type EntryTime, type MonthId, type Settings, type Time } from './data';
import { findProblems, findTimeProblem, normalize, type EntryDraft, type EntryProblem } from './entry';
import { amountToInvoice, parseHourlyRate } from './money';
import { withHourlyRate, withInvoiced, withMonthOpened } from './month';
import { defaultTimes, timesOf, type FormTimes } from './entryForm';
import { readPhoneState, writePhoneState, type EntryMode } from './phone';
import { overlappingDays, overlapsOf } from './overlap';
import { recentDescriptions } from './recentDescriptions';
import { readData, writeData, type AppFiles } from './store';
import { endDayOf, minutesOf } from './time';
import { headerLines, MAX_HEADER_LINES, timesheetFileName, timesheetHtml } from './timesheet';

/** Everything the core gets from outside. */
export type Edges = {
  files: AppFiles;
  clock: () => Date;
  newId: () => string;
  /** Language tag, picks the language while nothing is stored */
  phoneLanguage: string;
};

/** An Entry as shown: with its Duration, and for a Time Range the Day it ends on */
export type EntryView = { id: string; day: Day; description: string; minutes: number } & (
  | { start: Time; end: Time; endDay: Day }
  | { start?: undefined }
);

export type TimeRangeView = Extract<EntryView, { start: Time }>;

export type DayView = { day: Day; totalMinutes: number; entries: EntryView[] };

/** A Day in the calendar; no Entry can be added to a future one. `overlapping`: one of its Entries overlaps another. */
export type CalendarDay = DayView & { future: boolean; overlapping: boolean };

export type MonthView = {
  month: MonthId;
  opened: boolean;
  /** The calendar months around, opened or not; `next` is `null` in the current one */
  previous: MonthId;
  next: MonthId | null;
  /** The Day to select on entering the Month */
  initialDay: Day;
  totalMinutes: number;
  /** Decimal string, e.g. `650.00`; `null` when there is none */
  hourlyRate: string | null;
  /** The Amount to Invoice, a decimal string; `null` without an Hourly Rate */
  amount: string | null;
  invoiced: boolean;
  /** Only Days with Entries, in order */
  days: DayView[];
  /** The calendar: every Day, in weeks from Monday; `null` is outside the Month */
  weeks: (CalendarDay | null)[][];
};

/** A row of the Month list */
export type MonthSummary = Pick<MonthView, 'month' | 'totalMinutes' | 'amount' | 'invoiced'>;

export type SaveResult =
  | { ok: true; entry: Entry }
  | { ok: false; reason: 'invalid'; problems: EntryProblem[] }
  | { ok: false; reason: 'entryNotFound' | 'notStored' };

export type DeleteResult = { ok: true } | { ok: false; reason: 'entryNotFound' | 'notStored' };

export type RateProblem = 'hourlyRateInvalid';

export type RateResult =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'monthNotOpened' | 'notStored' };

/** A change about to be made: what goes to `saveEntry`, `deleteEntry` or `setHourlyRate` */
export type Change =
  | { save: EntryDraft; id?: string }
  | { delete: string }
  | { month: MonthId; hourlyRate: string };

export type InvoicedResult = { ok: true } | { ok: false; reason: 'monthNotOpened' | 'notStored' };

export type HeaderProblem = 'timesheetHeaderTooLong';

export type SettingsResult = { ok: true } | { ok: false; reason: 'invalid' | 'notStored' };

/** The Timesheet as HTML to print, and the name of the PDF */
export type Timesheet = { fileName: string; html: string };

export type App = {
  /** Calls back after every stored change; returns the unsubscribe function */
  subscribe(listener: () => void): () => void;
  /** Changes with every stored change */
  revision(): number;

  today(): Day;
  settings(): Settings;
  changeSettings(changed: Partial<Settings>): Promise<SettingsResult>;
  /** What is wrong with the Timesheet header as typed; `null` when it can be saved */
  checkTimesheetHeader(header: string): HeaderProblem | null;
  month(month: MonthId): MonthView;
  /** In the UI language; `null` when the Month has no Entries */
  timesheet(month: MonthId): Timesheet | null;
  /** Opened Months only, newest first */
  monthList(): MonthSummary[];

  /** What the form for a new Entry starts with */
  newEntry(day: Day): FormTimes;
  /** What the form for a stored Entry starts with; `null` when there is no such Entry */
  editEntry(id: string): ({ day: Day; description: string } & FormTimes) | null;
  /** What is wrong with the draft; empty when it can be saved */
  checkEntry(draft: EntryDraft): EntryProblem[];
  /** The draft's Duration and the Day it ends on; `null` when its times or Day are invalid */
  previewTime(draft: EntryDraft): { minutes: number; endDay: Day } | null;
  /** The stored Entries the draft's Time Range overlaps, in time order. With an `id`, that one is left out. */
  overlaps(draft: EntryDraft, id?: string): TimeRangeView[];
  /** Up to 6 Descriptions containing what is typed, most recently used first; without the very one typed */
  recentDescriptions(typed: string): string[];
  /** Adds a new Entry, or with an `id` replaces everything but the UUID of a stored one */
  saveEntry(draft: EntryDraft, id?: string): Promise<SaveResult>;
  deleteEntry(id: string): Promise<DeleteResult>;

  /** What is wrong with the rate as typed; `null` when it can be saved */
  checkHourlyRate(rate: string): RateProblem | null;
  /** Takes the rate as typed, with a comma or a point; an empty one clears it */
  setHourlyRate(month: MonthId, rate: string): Promise<RateResult>;

  setInvoiced(month: MonthId, invoiced: boolean): Promise<InvoicedResult>;
  /**
   * The Invoiced Months the change affects, in order; ask before making it unless empty.
   * The mark is no lock: the commands themselves don't check it.
   */
  invoicedAffected(change: Change): MonthId[];
};

/** Reads the stored data. Rejects when there is some but it can't be read. */
export async function openApp({ files, clock, newId, phoneLanguage }: Edges): Promise<App> {
  let data = (await readData(files)) ?? emptyData(newId(), phoneLanguage);
  let phone = await readPhoneState(files);
  let revision = 0;
  const listeners = new Set<() => void>();
  let queue: Promise<unknown> = Promise.resolve();

  /** One write at a time */
  function enqueue<T>(write: () => Promise<T>): Promise<T> {
    const written = queue.then(write);
    queue = written.catch(() => {});
    return written;
  }

  /** Stores a change. The state moves on only once the file is written. */
  function store(change: (data: Data) => Data): Promise<boolean> {
    return enqueue(async () => {
      const writtenAt = clock().toISOString().replace(/\.\d+Z$/, 'Z');
      const next = { ...change(data), writtenAt };
      try {
        await writeData(files, next);
      } catch {
        return false;
      }
      data = next;
      revision++;
      listeners.forEach((listener) => listener());
      return true;
    });
  }

  /** Not worth failing or reporting anything: at worst the next start forgets the mode */
  async function rememberMode(entryMode: EntryMode): Promise<void> {
    phone = { ...phone, entryMode };
    await enqueue(() => writePhoneState(files, phone)).catch(() => {});
  }

  const today = () => dayOf(clock());
  const findEntry = (id: string) => data.entries.find((entry) => entry.id === id);
  const checkEntry = (draft: EntryDraft) => findProblems(normalize(draft), today());
  const findMonth = (month: MonthId) => data.months.find((m) => m.month === month);
  const entriesOf = (month: MonthId) =>
    data.entries.filter((entry) => monthOf(entry.day) === month).map(viewOf);
  const checkHourlyRate = (text: string) =>
    text.trim() === '' || parseHourlyRate(text) ? null : 'hourlyRateInvalid';

  const checkTimesheetHeader = (text: string) =>
    headerLines(text).length > MAX_HEADER_LINES ? 'timesheetHeaderTooLong' : null;

  /** Unsorted, and empty when the change changes nothing */
  function affectedMonths(change: Change): MonthId[] {
    if ('hourlyRate' in change) {
      const { month, hourlyRate } = change;
      return parseHourlyRate(hourlyRate) === (findMonth(month)?.hourlyRate ?? null) ? [] : [month];
    }
    const id = 'delete' in change ? change.delete : change.id;
    const old = id === undefined ? undefined : findEntry(id);
    const entries: EntryDraft[] = old ? [old] : [];
    if ('save' in change) {
      if (old && isSame(old, change.save)) return [];
      entries.push(change.save);
    }
    return entries.map((entry) => monthOf(entry.day));
  }

  const app: App = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    revision: () => revision,

    today,
    settings: () => data.settings,

    async changeSettings(changed) {
      const { timesheetHeader } = changed;
      if (timesheetHeader !== undefined) {
        if (checkTimesheetHeader(timesheetHeader)) return { ok: false, reason: 'invalid' };
        changed = { ...changed, timesheetHeader: headerLines(timesheetHeader).join('\n') };
      }
      const stored = await store((data) => ({
        ...data,
        settings: { ...data.settings, ...changed },
      }));
      return stored ? { ok: true } : { ok: false, reason: 'notStored' };
    },

    checkTimesheetHeader,

    month(month) {
      const entries = entriesOf(month);
      const days = [...new Set(entries.map((entry) => entry.day))].sort().map((day) => {
        const ofDay = entries.filter((entry) => entry.day === day);
        return { day, totalMinutes: totalMinutes(ofDay), entries: ofDay.sort(byStart) };
      });
      const overlapping = overlappingDays(data.entries, month);
      const weeks = weeksOf(month).map((week) =>
        week.map((day) => {
          if (!day) return null;
          const view = days.find((d) => d.day === day) ?? { day, totalMinutes: 0, entries: [] };
          return { ...view, future: day > today(), overlapping: overlapping.has(day) };
        }),
      );
      const stored = findMonth(month);
      const minutes = totalMinutes(entries);
      const hourlyRate = stored?.hourlyRate ?? null;
      return {
        month,
        opened: stored !== undefined,
        previous: monthAfter(month, -1),
        next: month < monthOf(today()) ? monthAfter(month, 1) : null,
        initialDay:
          month === monthOf(today()) ? today() : (days.at(-1)?.day ?? `${month}-01`),
        totalMinutes: minutes,
        hourlyRate,
        amount: hourlyRate && amountToInvoice(minutes, hourlyRate),
        invoiced: stored?.invoiced ?? false,
        days,
        weeks,
      };
    },

    timesheet(month) {
      const view = app.month(month);
      if (view.days.length === 0) return null;
      return {
        fileName: timesheetFileName(month, data.settings),
        html: timesheetHtml(view, data.settings),
      };
    },

    monthList: () =>
      data.months
        .map(({ month, hourlyRate, invoiced }) => {
          const minutes = totalMinutes(entriesOf(month));
          const amount = hourlyRate && amountToInvoice(minutes, hourlyRate);
          return { month, totalMinutes: minutes, amount, invoiced };
        })
        .sort((a, b) => (a.month > b.month ? -1 : 1)),

    newEntry: (day) => ({
      mode: phone.entryMode,
      ...defaultTimes(data.entries, day, clock(), data.settings.timeStep),
    }),

    editEntry(id) {
      const entry = findEntry(id);
      if (!entry) return null;
      const { day, description } = entry;
      return { day, description, ...timesOf(entry, data.entries, clock(), data.settings.timeStep) };
    },

    checkEntry,

    previewTime(draft) {
      if (!isDay(draft.day) || findTimeProblem(draft)) return null;
      const endDay = 'start' in draft ? endDayOf(draft.day, draft) : draft.day;
      return { minutes: minutesOf(draft), endDay };
    },

    overlaps(draft, id) {
      if (!isDay(draft.day) || findTimeProblem(draft)) return [];
      return overlapsOf(draft, data.entries)
        .filter((entry) => entry.id !== id)
        .map(viewOf)
        .filter((entry): entry is TimeRangeView => entry.start !== undefined)
        .sort((a, b) => (a.day === b.day ? byStart(a, b) : a.day < b.day ? -1 : 1));
    },

    recentDescriptions: (typed) => recentDescriptions(data.entries, typed),

    async saveEntry(draft, id) {
      const problems = checkEntry(draft);
      if (problems.length > 0) return { ok: false, reason: 'invalid', problems };
      if (id !== undefined && !findEntry(id)) return { ok: false, reason: 'entryNotFound' };
      const entry = { id: id ?? newId(), ...normalize(draft) };
      const stored = await store((data) => ({
        ...data,
        months: withMonthOpened(data.months, monthOf(entry.day)),
        entries:
          id === undefined
            ? [...data.entries, entry]
            : data.entries.map((old) => (old.id === id ? entry : old)),
      }));
      if (!stored) return { ok: false, reason: 'notStored' };
      // Correcting an old Entry says nothing about how the next one will be logged
      if (id === undefined) await rememberMode(modeOf(entry));
      return { ok: true, entry };
    },

    async deleteEntry(id) {
      if (!findEntry(id)) return { ok: false, reason: 'entryNotFound' };
      const stored = await store((data) => ({
        ...data,
        entries: data.entries.filter((entry) => entry.id !== id),
      }));
      return stored ? { ok: true } : { ok: false, reason: 'notStored' };
    },

    checkHourlyRate,

    async setHourlyRate(month, text) {
      if (checkHourlyRate(text)) return { ok: false, reason: 'invalid' };
      if (!findMonth(month)) return { ok: false, reason: 'monthNotOpened' };
      const stored = await store((data) => ({
        ...data,
        months: withHourlyRate(data.months, month, parseHourlyRate(text)),
      }));
      return stored ? { ok: true } : { ok: false, reason: 'notStored' };
    },

    async setInvoiced(month, invoiced) {
      if (!findMonth(month)) return { ok: false, reason: 'monthNotOpened' };
      const stored = await store((data) => ({
        ...data,
        months: withInvoiced(data.months, month, invoiced),
      }));
      return stored ? { ok: true } : { ok: false, reason: 'notStored' };
    },

    invoicedAffected: (change) =>
      [...new Set(affectedMonths(change))].filter((month) => findMonth(month)?.invoiced).sort(),
  };
  return app;
}

const isSame = (a: EntryDraft, b: EntryDraft) =>
  JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));

const modeOf = (time: EntryTime): EntryMode => ('start' in time ? 'timeRange' : 'duration');

/** Duration-only Entries last, in the order they were added */
function byStart(a: EntryView, b: EntryView): number {
  const [first, second] = [a.start ?? LAST, b.start ?? LAST];
  return first < second ? -1 : first > second ? 1 : 0;
}
const LAST = '99:99';

const viewOf = (entry: Entry): EntryView =>
  'start' in entry
    ? { ...entry, minutes: minutesOf(entry), endDay: endDayOf(entry.day, entry) }
    : entry;

const totalMinutes = (entries: EntryView[]) => entries.reduce((sum, entry) => sum + entry.minutes, 0);
