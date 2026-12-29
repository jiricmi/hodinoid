import { dayOf, isDay, monthAfter, monthOf, weeksOf } from './calendar';
import { emptyData, type Data, type Day, type Entry, type MonthId, type Settings, type Time } from './data';
import { findProblems, findTimeProblem, normalize, type EntryDraft, type EntryProblem } from './entry';
import { withMonthOpened } from './month';
import { defaultTimes } from './newEntry';
import { readPhoneState, writePhoneState, type EntryMode } from './phone';
import { endDayOf, minutesOf } from './time';
import { readData, writeData, type AppFiles } from './store';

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

export type DayView = { day: Day; totalMinutes: number; entries: EntryView[] };

/** A Day in the calendar; no Entry can be added to a future one */
export type CalendarDay = DayView & { future: boolean };

export type MonthView = {
  month: MonthId;
  opened: boolean;
  /** The calendar months around, opened or not; `next` is `null` in the current one */
  previous: MonthId;
  next: MonthId | null;
  /** The Day to select on entering the Month */
  initialDay: Day;
  totalMinutes: number;
  /** Only Days with Entries, in order */
  days: DayView[];
  /** The calendar: every Day, in weeks from Monday; `null` is outside the Month */
  weeks: (CalendarDay | null)[][];
};

export type SaveResult =
  | { ok: true; entry: Entry }
  | { ok: false; reason: 'invalid'; problems: EntryProblem[] }
  | { ok: false; reason: 'notStored' };

/** What the form for a new Entry starts with */
export type NewEntry = { mode: EntryMode; start: Time; end: Time; minutes: number };

export type App = {
  /** Calls back after every stored change; returns the unsubscribe function */
  subscribe(listener: () => void): () => void;
  /** Changes with every stored change */
  revision(): number;

  today(): Day;
  settings(): Settings;
  month(month: MonthId): MonthView;

  newEntry(day: Day): NewEntry;
  /** What is wrong with the draft; empty when it can be saved */
  checkEntry(draft: EntryDraft): EntryProblem[];
  /** The draft's Duration and the Day it ends on; `null` when its times or Day are invalid */
  previewTime(draft: EntryDraft): { minutes: number; endDay: Day } | null;
  saveEntry(draft: EntryDraft): Promise<SaveResult>;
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
  const checkEntry = (draft: EntryDraft) => findProblems(normalize(draft), today());

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    revision: () => revision,

    today,
    settings: () => data.settings,

    month(month) {
      const entries = data.entries.filter((entry) => monthOf(entry.day) === month).map(viewOf);
      const days = [...new Set(entries.map((entry) => entry.day))].sort().map((day) => {
        const ofDay = entries.filter((entry) => entry.day === day);
        return { day, totalMinutes: totalMinutes(ofDay), entries: ofDay.sort(byStart) };
      });
      const weeks = weeksOf(month).map((week) =>
        week.map((day) => {
          if (!day) return null;
          const view = days.find((d) => d.day === day) ?? { day, totalMinutes: 0, entries: [] };
          return { ...view, future: day > today() };
        }),
      );
      const opened = data.months.some((m) => m.month === month);
      return {
        month,
        opened,
        previous: monthAfter(month, -1),
        next: month < monthOf(today()) ? monthAfter(month, 1) : null,
        initialDay:
          month === monthOf(today()) ? today() : (days.at(-1)?.day ?? `${month}-01`),
        totalMinutes: totalMinutes(entries),
        days,
        weeks,
      };
    },

    newEntry: (day) => ({
      mode: phone.entryMode,
      ...defaultTimes(data.entries, day, clock(), data.settings.timeStep),
    }),

    checkEntry,

    previewTime(draft) {
      if (!isDay(draft.day) || findTimeProblem(draft)) return null;
      const endDay = 'start' in draft ? endDayOf(draft.day, draft) : draft.day;
      return { minutes: minutesOf(draft), endDay };
    },

    async saveEntry(draft) {
      const problems = checkEntry(draft);
      if (problems.length > 0) return { ok: false, reason: 'invalid', problems };
      const entry = { id: newId(), ...normalize(draft) };
      const stored = await store((data) => ({
        ...data,
        months: withMonthOpened(data.months, monthOf(entry.day)),
        entries: [...data.entries, entry],
      }));
      if (!stored) return { ok: false, reason: 'notStored' };
      await rememberMode('start' in entry ? 'timeRange' : 'duration');
      return { ok: true, entry };
    },
  };
}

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
