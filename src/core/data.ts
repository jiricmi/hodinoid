/** The data file's format, shared with the Backup. See "Data and storage" in the spec (#12), changed by "Data and Backup" in #59. */

/** `YYYY-MM-DD` */
export type Day = string;
/** `YYYY-MM` */
export type MonthId = string;

/** The values a setting can have, in the order they are offered */
export const LANGUAGES = ['cs', 'en'] as const;
export const CURRENCIES = ['CZK', 'EUR', 'USD'] as const;
export const TIME_STEPS = [1, 5, 15] as const;

export const KINDS = ['expense', 'deduction'] as const;

export type Kind = (typeof KINDS)[number];
export type Language = (typeof LANGUAGES)[number];
export type Currency = (typeof CURRENCIES)[number];
export type TimeStep = (typeof TIME_STEPS)[number];

export type Settings = {
  language: Language;
  currency: Currency;
  timeStep: TimeStep;
  timesheetHeader: string;
};

/** The kind alone gives the sign */
export type ExpenseOrDeduction = {
  id: string;
  kind: Kind;
  description: string;
  /** Decimal string like the Hourly Rate, always more than zero */
  amount: string;
};

export type Month = {
  month: MonthId;
  /** Decimal string, e.g. `650.00` */
  hourlyRate: string | null;
  invoiced: boolean;
  /** In the order they were added, across both kinds */
  expensesAndDeductions: ExpenseOrDeduction[];
};

/** `HH:MM` on a 24-hour clock */
export type Time = string;

/** Either a Time Range, where an end before the start is on the next day, or a Duration alone */
export type EntryTime = { start: Time; end: Time } | { minutes: number };

export type Entry = { id: string; day: Day; description: string } & EntryTime;

export const FORMAT_VERSION = 2;

export type Data = {
  formatVersion: typeof FORMAT_VERSION;
  installId: string;
  /** UTC, `YYYY-MM-DDTHH:MM:SSZ` */
  writtenAt: string;
  settings: Settings;
  months: Month[];
  entries: Entry[];
};

/** Nothing in it that a Restore or an overwrite could lose, Settings aside */
export const isEmpty = (data: Data) => data.entries.length === 0 && data.months.length === 0;

export const languageFor = (phoneLanguage: string): Language =>
  /^cs(-|$)/.test(phoneLanguage) ? 'cs' : 'en';

export function emptyData(installId: string, phoneLanguage: string): Data {
  return {
    formatVersion: FORMAT_VERSION,
    installId,
    writtenAt: '',
    settings: {
      language: languageFor(phoneLanguage),
      currency: 'CZK',
      timeStep: 5,
      timesheetHeader: '',
    },
    months: [],
    entries: [],
  };
}
