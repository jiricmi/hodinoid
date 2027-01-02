import {
  canCarryOn, describeFolder, findBackups, goodText, isUnchanged, keepBackup, PREVIOUS_FILE,
  type BackupFile, type BackupFolders, type DayStart, type FolderBackups, type FoundFiles,
} from './backup';
import { dayOf, isDay, isMonth, lastDayOf, monthAfter, monthOf, weeksOf } from './calendar';
import { emptyData, isEmpty, type Data, type Day, type Entry, type EntryTime, type ExpenseOrDeduction, type Kind, type Month, type MonthId, type Settings, type Time } from './data';
import { findDescriptionProblem, findProblems, findTimeProblem, normalize, type EntryDraft, type EntryProblem } from './entry';
import { amountForHours, amountToInvoice, parseAmount } from './money';
import {
  findExpenseOrDeductionProblems, isSameExpenseOrDeduction, normalizeExpenseOrDeduction,
  type ExpenseOrDeductionDraft, type ExpenseOrDeductionProblem,
} from './expenseOrDeduction';
import { withExpenseOrDeduction, withHourlyRate, withInvoiced, withMonthOpened, withoutExpenseOrDeduction } from './month';
import { defaultTimes, timesOf, type FormTimes } from './entryForm';
import { readPhoneState, writePhoneState, type BackupRecord, type EntryMode, type PhoneState, type PickedFolder } from './phone';
import { overlappingDays, overlapsOf } from './overlap';
import { recentDescriptions } from './recentDescriptions';
import { makeQueue, type Queue } from './queue';
import { readData, readDayStart, writeData, writeDayStart, type AppFiles } from './store';
import { endDayOf, minutesOf } from './time';
import { timerView, type Timer, type TimerView } from './timer';
import { headerLines, MAX_HEADER_LINES, timesheetFileName, timesheetHtml } from './timesheet';
import { openUndo } from './undo';

/** Everything the core gets from outside. */
export type Edges = {
  files: AppFiles;
  folders: BackupFolders;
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

/** A Day in the calendar. `future`: after today, whatever the time. `overlapping`: one of its Entries overlaps another. */
export type CalendarDay = DayView & { future: boolean; overlapping: boolean };

export type MonthView = {
  month: MonthId;
  opened: boolean;
  /** The calendar months around, opened or not; `next` is `null` in the last reachable one */
  previous: MonthId;
  next: MonthId | null;
  /** The Day to select on entering the Month */
  initialDay: Day;
  totalMinutes: number;
  /** Decimal string, e.g. `650.00`; `null` when there is none */
  hourlyRate: string | null;
  /** What the total Duration alone makes, a decimal string; `null` without an Hourly Rate */
  amountForHours: string | null;
  /** The Amount to Invoice, a decimal string, below zero e.g. `-371.00`; `null` without an Hourly Rate */
  amount: string | null;
  invoiced: boolean;
  /** Whether there is anything for a Timesheet: an Entry, an Expense or a Deduction */
  hasTimesheet: boolean;
  /** In the order they were added, across both kinds */
  expensesAndDeductions: ExpenseOrDeduction[];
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

export type ExpenseOrDeductionResult =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'expenseOrDeductionNotFound' | 'notStored' };

export type DeleteExpenseOrDeductionResult =
  | { ok: true }
  | { ok: false; reason: 'expenseOrDeductionNotFound' | 'notStored' };

export type RateProblem = 'amountInvalid';

export type RateResult =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'monthNotOpened' | 'notStored' };

/**
 * A change about to be made: what goes to `saveEntry`, `deleteEntry`, `setHourlyRate`, `saveExpenseOrDeduction`
 * or `deleteExpenseOrDeduction`
 */
export type Change =
  | { save: EntryDraft; id?: string }
  | { delete: string }
  | { month: MonthId; hourlyRate: string }
  | { month: MonthId; expenseOrDeduction: ExpenseOrDeductionDraft; id?: string }
  | { month: MonthId; deleteExpenseOrDeduction: string };

export type InvoicedResult = { ok: true } | { ok: false; reason: 'monthNotOpened' | 'notStored' };

export type StartTimerResult = { ok: true } | { ok: false; reason: 'notStored' };

export type TimerResult = { ok: true } | { ok: false; reason: 'timerNotRunning' | 'notStored' };

export type HeaderProblem = 'timesheetHeaderTooLong';

export type SettingsResult = { ok: true } | { ok: false; reason: 'invalid' | 'notStored' };

/** The Timesheet as HTML to print, and the name of the PDF */
export type Timesheet = { fileName: string; html: string };

export type BackupView = {
  /** `off` without a folder, `pending` before the first write into it ends, `failed` until a write succeeds again */
  state: 'off' | 'pending' | 'on' | 'failed';
  /** Whether the first run still has to ask for a folder */
  ask: boolean;
  /** The folder's label */
  folder: string | null;
  /** The last successful write into this folder, `YYYY-MM-DDTHH:MM:SSZ` */
  lastBackup: string | null;
};

export type PickFolderResult =
  | { ok: true }
  /** Nothing is written there before a `restore` or `keepData` */
  | { ok: false; reason: 'holdsBackup'; found: FolderBackups }
  | { ok: false; reason: 'unreachable' | 'notStored' };

export type FolderBackupsResult =
  | { ok: true; found: FolderBackups }
  | { ok: false; reason: 'unreachable' };

/** When not `ok`, nothing was replaced */
export type ReplaceResult =
  | { ok: true }
  /** The folder no longer holds what was shown, or it can't be used: choose again */
  | { ok: false; reason: 'changed'; found: FolderBackups }
  /** `notSaved`: the side to be replaced could not be saved as the previous Backup */
  | { ok: false; reason: 'unreachable' | 'notSaved' | 'notStored' };

export type App = {
  /** Calls back after every stored change and Backup; returns the unsubscribe function */
  subscribe(listener: () => void): () => void;
  /** Changes whenever subscribers are called */
  revision(): number;

  today(): Day;
  /** On the clock `today` goes by */
  now(): Date;
  /**
   * The last Month to look at and the last Day an Entry can have: the end of the next calendar month.
   * There is no first one. Moves with today, so don't keep it.
   */
  lastReachable(): { month: MonthId; day: Day };
  settings(): Settings;
  changeSettings(changed: Partial<Settings>): Promise<SettingsResult>;
  /** What is wrong with the Timesheet header as typed; `null` when it can be saved */
  checkTimesheetHeader(header: string): HeaderProblem | null;
  month(month: MonthId): MonthView;
  /** In the UI language; `null` when the Month's `hasTimesheet` is false */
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
  /**
   * Up to 6 Descriptions containing what is typed, most recently used first; without the very one typed.
   * Those of Entries, or with a `kind` those of Expenses or of Deductions, the latest Month first.
   */
  recentDescriptions(typed: string, kind?: Kind): string[];
  /** Adds a new Entry, or with an `id` replaces everything but the UUID of a stored one */
  saveEntry(draft: EntryDraft, id?: string): Promise<SaveResult>;
  deleteEntry(id: string): Promise<DeleteResult>;

  /** The running Timer, `null` when there is none. Its running time follows the clock, without calling subscribers. */
  timer(): TimerView | null;
  /** From now, without a Description. Changes nothing while one runs. */
  startTimer(): Promise<StartTimerResult>;
  /** What keeps the Description as typed out of an Entry; an empty one is fine while the Timer runs */
  checkTimerDescription(description: string): 'descriptionTooLong' | null;
  /** Takes any Description, kept as typed */
  changeTimer(changed: Partial<Pick<Timer, 'description'>>): Promise<TimerResult>;
  /** Ends the Timer without an Entry */
  discardTimer(): Promise<TimerResult>;

  /** What is wrong with the draft; empty when it can be saved */
  checkExpenseOrDeduction(draft: ExpenseOrDeductionDraft): ExpenseOrDeductionProblem[];
  /**
   * Adds a new one as the Month's last, and opens the Month if it isn't yet, at the latest the last reachable one.
   * With an `id` changes the Description and amount of a stored one, in its place; its kind can't be changed.
   */
  saveExpenseOrDeduction(month: MonthId, draft: ExpenseOrDeductionDraft, id?: string): Promise<ExpenseOrDeductionResult>;
  /** The Month stays open even after its last one */
  deleteExpenseOrDeduction(month: MonthId, id: string): Promise<DeleteExpenseOrDeductionResult>;

  /** What is wrong with the rate as typed; `null` when it can be saved */
  checkHourlyRate(rate: string): RateProblem | null;
  /**
   * Takes the rate as typed, with a comma or a point; an empty one clears it. Carries over to the next
   * Month if that has not begun yet and still has the rate taken over.
   */
  setHourlyRate(month: MonthId, rate: string): Promise<RateResult>;

  setInvoiced(month: MonthId, invoiced: boolean): Promise<InvoicedResult>;
  /**
   * The Invoiced Months the change affects, in order; ask before making it unless empty.
   * The mark is no lock: the commands themselves don't check it.
   */
  invoicedAffected(change: Change): MonthId[];

  backup(): BackupView;
  /** Answers the first run's question with "Not now" */
  skipBackup(): Promise<void>;
  /** Backs up to the folder from now on, unless it holds a Backup that needs a decision first */
  pickBackupFolder(folder: PickedFolder): Promise<PickFolderResult>;
  /** Done when the attempt is over; `backup()` tells how it went */
  retryBackup(): Promise<void>;
  /** The Backups in the folder in use, to Restore from */
  folderBackups(): Promise<FolderBackupsResult>;
  /** Replaces everything in the app with a Backup from the folder and backs up there from now on */
  restore(shown: FolderBackups, file: BackupFile['file']): Promise<ReplaceResult>;
  /** Backs up the app's data to the folder from now on, over another install's Backup */
  keepData(shown: FolderBackups): Promise<ReplaceResult>;
  /** How many Restores there were since the start; what was on screen before one is out of date */
  restores(): number;
};

/** Reads the stored data. Rejects when there is some but it can't be read. */
export async function openApp({ files, folders, clock, newId, phoneLanguage }: Edges): Promise<App> {
  const stored = await readData(files);
  const undo = await openUndo(files, folders, stored?.text ?? null);
  let data = stored?.data ?? emptyData(newId(), phoneLanguage);
  let dayStart = await readDayStart(files);
  let phone = await readPhoneState(files);
  // The data got lost: a Backup may be all that is left of it, so its folder has to be checked again
  if (!stored) phone = { ...phone, backup: null };
  let revision = 0;
  let restores = 0;
  const listeners = new Set<() => void>();
  /** One write at a time in private storage */
  const enqueue = makeQueue();
  const folderQueues = new Map<string, Queue>();

  /** One task at a time in a folder. Rejects if it can't be done, or an unfinished Restore can't be undone first. */
  function inFolder<T>(uri: string, task: () => Promise<T>): Promise<T> {
    const queue = folderQueues.get(uri) ?? makeQueue();
    folderQueues.set(uri, queue);
    return queue(async () => {
      await undo.putBack(uri);
      return task();
    });
  }

  function notify() {
    revision++;
    listeners.forEach((listener) => listener());
  }

  const now = () => clock().toISOString().replace(/\.\d+Z$/, 'Z');

  /** Not worth failing or reporting anything: at worst the next start doesn't know it */
  async function remember(changed: Partial<PhoneState>): Promise<void> {
    phone = { ...phone, ...changed };
    await enqueue(() => writePhoneState(files, phone)).catch(() => {});
  }

  const backUp = keepBackup({
    folders,
    inFolder,
    now,
    latest: () => ({ data, dayStart }),
    record: () => phone.backup,
    onProgress(backup) {
      void remember({ backup });
      notify();
    },
  });

  /** Before the first change of a day, sets the data aside for the previous Backup */
  async function keepDayStart(): Promise<void> {
    if (dayStart?.day === today()) return;
    dayStart = { day: today(), data: data.writtenAt ? data : null };
    // The Backup must not stop the change; without this file a restart forgets the day's start
    await writeDayStart(files, dayStart).catch(() => {});
  }

  /** Before a side is replaced: it is the previous Backup then, not to be overwritten by the day's copy */
  async function skipDayStart(): Promise<DayStart> {
    const skipped = { day: today(), data: null };
    await writeDayStart(files, skipped);
    return skipped;
  }

  /** Every write of the app's own file */
  async function writeOwn(next: Data): Promise<void> {
    await undo.forgetDone();
    await writeData(files, next);
  }

  /**
   * Stores a change, or returns why it can't be made any more: the data may have changed since it was
   * asked for. The state moves on only once the file is written.
   */
  function store<R extends string = never>(
    change: (data: Data) => Data | R,
  ): Promise<{ ok: true } | { ok: false; reason: R | 'notStored' }> {
    return enqueue(async () => {
      const changed = change(data);
      if (typeof changed === 'string') return { ok: false, reason: changed };
      await keepDayStart();
      const next = { ...changed, writtenAt: now() };
      try {
        await writeOwn(next);
      } catch {
        return { ok: false, reason: 'notStored' };
      }
      data = next;
      notify();
      void backUp();
      return { ok: true };
    });
  }

  /** Unlike what `remember` stores, the Timer moves on only once the file is written */
  function storeTimer<R extends string = never>(
    change: (timer: Timer | null) => Timer | null | R,
  ): Promise<{ ok: true } | { ok: false; reason: R | 'notStored' }> {
    return enqueue(async () => {
      const timer = change(phone.timer);
      if (typeof timer === 'string') return { ok: false, reason: timer };
      if (timer === phone.timer) return { ok: true };
      try {
        await writePhoneState(files, { ...phone, timer });
      } catch {
        return { ok: false, reason: 'notStored' };
      }
      phone = { ...phone, timer };
      notify();
      return { ok: true };
    });
  }

  /** The phone state with the folder in use */
  function phoneWith(folder: PickedFolder): PhoneState {
    const inUse = phone.backup?.folder.uri === folder.uri ? phone.backup : null;
    // A failure is over only after a successful write, in whichever folder
    const failed = phone.backup?.failed ?? false;
    const fresh: Omit<BackupRecord, 'folder'> = { lastBackup: null, failed, previousFrom: null };
    return { ...phone, folderAsked: true, backup: { ...(inUse ?? fresh), folder } };
  }

  /**
   * Stores the folder for good, and the data if there is no file yet, so the install ID stays.
   * `replaces`: another install's Backup, just saved as the previous one.
   */
  function storeFolder(folder: PickedFolder, { replaces = false } = {}): Promise<boolean> {
    return enqueue(async () => {
      let skipped: DayStart | null = null;
      try {
        if (!data.writtenAt) {
          const first = { ...data, writtenAt: now() };
          await writeOwn(first);
          data = first;
        }
        if (replaces) skipped = await skipDayStart();
        await writePhoneState(files, phoneWith(folder));
      } catch {
        if (skipped) await writeDayStart(files, dayStart).catch(() => {});
        return false;
      }
      dayStart = skipped ?? dayStart;
      phone = phoneWith(folder);
      notify();
      return true;
    });
  }

  /** The last step of a Restore, all or nothing */
  async function replaceData(next: Data, folder: PickedFolder): Promise<boolean> {
    let skipped: DayStart;
    try {
      skipped = await skipDayStart();
      await writeOwn(next);
    } catch {
      await writeDayStart(files, dayStart).catch(() => {});
      return false;
    }
    [data, dayStart, phone] = [next, skipped, phoneWith(folder)];
    restores++;
    await undo.done(folder.uri);
    // The data is replaced already: at worst the next start still backs it up to the old folder
    await writePhoneState(files, phone).catch(() => {});
    notify();
    void backUp();
    return true;
  }

  function backupState(): BackupView['state'] {
    if (!phone.backup) return 'off';
    if (phone.backup.failed) return 'failed';
    return phone.backup.lastBackup ? 'on' : 'pending';
  }

  const lookInto = (folder: PickedFolder) => findBackups(folders, folder.uri);

  /** Does it unless the folder changed since it was shown; `replace` gets what is in it */
  function replaceShown(
    shown: FolderBackups,
    replace: (found: FoundFiles) => Promise<ReplaceResult | 'notOffered'>,
  ): Promise<ReplaceResult> {
    return inFolder(shown.folder.uri, async (): Promise<ReplaceResult> => {
      const found = await lookInto(shown.folder);
      const view = describeFolder(shown.folder, found, data);
      const result = isUnchanged(view, shown) && !view.blocked ? await replace(found) : 'notOffered';
      return result === 'notOffered' ? { ok: false, reason: 'changed', found: view } : result;
    }).catch(() => ({ ok: false, reason: 'unreachable' }));
  }

  const today = () => dayOf(clock());
  const lastReachable = () => {
    const month = monthAfter(monthOf(today()), 1);
    return { month, day: lastDayOf(month) };
  };
  const findEntry = (id: string) => data.entries.find((entry) => entry.id === id);
  const checkEntry = (draft: EntryDraft) => findProblems(normalize(draft), lastReachable().day);
  const checkExpenseOrDeduction = (draft: ExpenseOrDeductionDraft) =>
    findExpenseOrDeductionProblems(normalizeExpenseOrDeduction(draft));
  const findMonth = (month: MonthId) => data.months.find((m) => m.month === month);
  const findExpenseOrDeduction = (month: MonthId, id: string) =>
    findMonth(month)?.expensesAndDeductions.find((stored) => stored.id === id);
  const entriesOf = (month: MonthId) =>
    data.entries.filter((entry) => monthOf(entry.day) === month).map(viewOf);
  const checkHourlyRate = (text: string) =>
    text.trim() === '' || parseAmount(text) ? null : 'amountInvalid';

  const withRateTyped = (months: Month[], month: MonthId, text: string) =>
    withHourlyRate(months, month, parseAmount(text), monthOf(today()));

  const checkTimesheetHeader = (text: string) =>
    headerLines(text).length > MAX_HEADER_LINES ? 'timesheetHeaderTooLong' : null;

  /** Unsorted, and empty when the change changes nothing */
  function affectedMonths(change: Change): MonthId[] {
    if ('hourlyRate' in change) {
      const { month, hourlyRate } = change;
      return withRateTyped(data.months, month, hourlyRate)
        .filter((m) => m.hourlyRate !== findMonth(m.month)?.hourlyRate)
        .map((m) => m.month);
    }
    if ('expenseOrDeduction' in change) {
      const { month, expenseOrDeduction, id } = change;
      const old = id === undefined ? undefined : findExpenseOrDeduction(month, id);
      return old && isSameExpenseOrDeduction(old, expenseOrDeduction) ? [] : [month];
    }
    if ('deleteExpenseOrDeduction' in change) {
      const { month, deleteExpenseOrDeduction: id } = change;
      return findExpenseOrDeduction(month, id) ? [month] : [];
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

  for (const uri of undo.uris()) void inFolder(uri, async () => {}).catch(() => {});
  // Also makes up for a change the app didn't live to back up
  void backUp();

  const app: App = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    revision: () => revision,

    today,
    now: clock,
    lastReachable,
    settings: () => data.settings,

    async changeSettings(changed) {
      const { timesheetHeader } = changed;
      if (timesheetHeader !== undefined) {
        if (checkTimesheetHeader(timesheetHeader)) return { ok: false, reason: 'invalid' };
        changed = { ...changed, timesheetHeader: headerLines(timesheetHeader).join('\n') };
      }
      return store<never>((data) => ({ ...data, settings: { ...data.settings, ...changed } }));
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
      const currentMonth = monthOf(today());
      const stored = findMonth(month);
      const hourlyRate = stored?.hourlyRate ?? null;
      const expensesAndDeductions = stored?.expensesAndDeductions ?? [];
      return {
        month,
        opened: stored !== undefined,
        previous: monthAfter(month, -1),
        next: month < lastReachable().month ? monthAfter(month, 1) : null,
        initialDay:
          month === currentMonth
            ? today()
            : (days.at(month > currentMonth ? 0 : -1)?.day ?? `${month}-01`),
        hourlyRate,
        ...totalsOf(entries, hourlyRate, expensesAndDeductions),
        invoiced: stored?.invoiced ?? false,
        hasTimesheet: days.length > 0 || expensesAndDeductions.length > 0,
        expensesAndDeductions,
        days,
        weeks,
      };
    },

    timesheet(month) {
      const view = app.month(month);
      if (!view.hasTimesheet) return null;
      return {
        fileName: timesheetFileName(month, data.settings),
        html: timesheetHtml(view, data.settings),
      };
    },

    monthList: () =>
      data.months
        .map(({ month, hourlyRate, invoiced, expensesAndDeductions }) => {
          const { totalMinutes, amount } = totalsOf(entriesOf(month), hourlyRate, expensesAndDeductions);
          return { month, totalMinutes, amount, invoiced };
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

    recentDescriptions: (typed, kind) => recentDescriptions(data, typed, kind),

    async saveEntry(draft, id) {
      const problems = checkEntry(draft);
      if (problems.length > 0) return { ok: false, reason: 'invalid', problems };
      const entry = { id: id ?? newId(), ...normalize(draft) };
      const stored = await store((data) => {
        if (id !== undefined && !findEntry(id)) return 'entryNotFound';
        return {
          ...data,
          months: withMonthOpened(data.months, monthOf(entry.day)),
          entries:
            id === undefined
              ? [...data.entries, entry]
              : data.entries.map((old) => (old.id === id ? entry : old)),
        };
      });
      if (!stored.ok) return stored;
      // Correcting an old Entry says nothing about how the next one will be logged
      if (id === undefined) await remember({ entryMode: modeOf(entry) });
      return { ok: true, entry };
    },

    deleteEntry: (id) =>
      store((data) =>
        findEntry(id)
          ? { ...data, entries: data.entries.filter((entry) => entry.id !== id) }
          : 'entryNotFound',
      ),

    timer: () => phone.timer && timerView(phone.timer, clock()),

    async startTimer() {
      const start = now();
      return storeTimer<never>((timer) => timer ?? ({ start, description: '', entryId: newId() }));
    },

    checkTimerDescription: (description) =>
      findDescriptionProblem(description.trim()) === 'descriptionTooLong' ? 'descriptionTooLong' : null,

    changeTimer: (changed) => storeTimer((timer) => (timer ? { ...timer, ...changed } : 'timerNotRunning')),

    discardTimer: () => storeTimer((timer) => (timer ? null : 'timerNotRunning')),

    checkExpenseOrDeduction,

    async saveExpenseOrDeduction(month, draft, id) {
      const reachable = isMonth(month) && month <= lastReachable().month;
      if (!reachable || checkExpenseOrDeduction(draft).length > 0) return { ok: false, reason: 'invalid' };
      const saved = { id: id ?? newId(), ...normalizeExpenseOrDeduction(draft) };
      return store((data) => {
        if (id !== undefined) {
          const old = findExpenseOrDeduction(month, id);
          if (!old) return 'expenseOrDeductionNotFound';
          if (old.kind !== saved.kind) return 'invalid';
        }
        const months = withExpenseOrDeduction(withMonthOpened(data.months, month), month, saved);
        return { ...data, months };
      });
    },

    deleteExpenseOrDeduction: (month, id) =>
      store((data) =>
        findExpenseOrDeduction(month, id)
          ? { ...data, months: withoutExpenseOrDeduction(data.months, month, id) }
          : 'expenseOrDeductionNotFound',
      ),

    checkHourlyRate,

    async setHourlyRate(month, text) {
      if (checkHourlyRate(text)) return { ok: false, reason: 'invalid' };
      return store((data) =>
        findMonth(month)
          ? { ...data, months: withRateTyped(data.months, month, text) }
          : 'monthNotOpened',
      );
    },

    setInvoiced: (month, invoiced) =>
      store((data) =>
        findMonth(month)
          ? { ...data, months: withInvoiced(data.months, month, invoiced) }
          : 'monthNotOpened',
      ),

    invoicedAffected: (change) =>
      [...new Set(affectedMonths(change))].filter((month) => findMonth(month)?.invoiced).sort(),

    backup: () => ({
      state: backupState(),
      ask: !phone.backup && !phone.folderAsked,
      folder: phone.backup?.folder.label ?? null,
      lastBackup: phone.backup?.lastBackup ?? null,
    }),

    async skipBackup() {
      const remembered = remember({ folderAsked: true });
      notify();
      await remembered;
    },

    async pickBackupFolder(folder) {
      let found;
      try {
        // Not behind a write stuck there, unless an unfinished Restore has to be undone first
        if (undo.uris().includes(folder.uri)) await inFolder(folder.uri, async () => {});
        found = await lookInto(folder);
      } catch {
        return { ok: false, reason: 'unreachable' };
      }
      const inUse = phone.backup?.folder.uri === folder.uri;
      if (!canCarryOn(found, data, inUse)) {
        return { ok: false, reason: 'holdsBackup', found: describeFolder(folder, found, data) };
      }
      if (!(await storeFolder(folder))) return { ok: false, reason: 'notStored' };
      void backUp();
      return { ok: true };
    },

    retryBackup: backUp,

    async folderBackups() {
      const folder = phone.backup?.folder;
      if (!folder) return { ok: false, reason: 'unreachable' };
      try {
        // Behind a running Backup, so as not to see it half written
        const found = await inFolder(folder.uri, () => lookInto(folder));
        return { ok: true, found: describeFolder(folder, found, data) };
      } catch {
        return { ok: false, reason: 'unreachable' };
      }
    },

    restore: (shown, file) =>
      replaceShown(shown, async (found) => {
        const { folder } = shown;
        const chosen = found[file]?.backup;
        if (typeof chosen !== 'object') return 'notOffered';
        const overwritten = goodText(found.previous);

        // From the start again when the data changed meanwhile: a slow folder doesn't hold up changes
        while (true) {
          const replaced = data;
          const next = { ...chosen, installId: replaced.installId, writtenAt: now() };
          if (!isEmpty(replaced)) {
            try {
              if (overwritten !== null) {
                await undo.start({ uri: folder.uri, text: overwritten, next: JSON.stringify(next) });
              }
              await folders.write(folder.uri, PREVIOUS_FILE, JSON.stringify(replaced));
            } catch {
              await undo.putBack(folder.uri).catch(() => {});
              return { ok: false, reason: 'notSaved' };
            }
          }
          const done = await enqueue(async () => data === replaced && { ok: await replaceData(next, folder) });
          if (!done) continue;
          if (done.ok) return { ok: true };
          await undo.putBack(folder.uri).catch(() => {});
          return { ok: false, reason: 'notStored' };
        }
      }),

    keepData: (shown) =>
      replaceShown(shown, async ({ current, previous }) => {
        if (isEmpty(data)) return 'notOffered';
        const { folder } = shown;
        const replaced = goodText(current);
        const overwritten = goodText(previous);
        async function putBack() {
          if (replaced === null || overwritten === null) return;
          await folders.write(folder.uri, PREVIOUS_FILE, overwritten).catch(() => {});
        }
        // Without a good current Backup the previous one is the replaced side, and in its place already
        if (replaced !== null) {
          try {
            await folders.write(folder.uri, PREVIOUS_FILE, replaced);
          } catch {
            await putBack();
            return { ok: false, reason: 'notSaved' };
          }
        }
        if (!(await storeFolder(folder, { replaces: true }))) {
          await putBack();
          return { ok: false, reason: 'notStored' };
        }
        void backUp();
        return { ok: true };
      }),

    restores: () => restores,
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

/** A Month's total Duration, the amount for it and the Amount to Invoice */
function totalsOf(
  entries: EntryView[],
  hourlyRate: string | null,
  expensesAndDeductions: ExpenseOrDeduction[],
) {
  const minutes = totalMinutes(entries);
  const forHours = hourlyRate && amountForHours(minutes, hourlyRate);
  return {
    totalMinutes: minutes,
    amountForHours: forHours,
    amount: forHours && amountToInvoice(forHours, expensesAndDeductions),
  };
}
