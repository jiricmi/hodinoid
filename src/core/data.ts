/** The data file's format, shared with the Backup. See "Data and storage" in the spec (#12). */

/** `YYYY-MM-DD` */
export type Day = string;
/** `YYYY-MM` */
export type MonthId = string;

export type Language = 'cs' | 'en';

export type Currency = 'CZK' | 'EUR' | 'USD';

export type Settings = {
  language: Language;
  currency: Currency;
  timeStep: 1 | 5 | 15;
  timesheetHeader: string;
};

export type Month = {
  month: MonthId;
  /** Decimal string, e.g. `650.00` */
  hourlyRate: string | null;
  invoiced: boolean;
};

export type Entry = { id: string; day: Day; description: string; minutes: number };

export const FORMAT_VERSION = 1;

export type Data = {
  formatVersion: typeof FORMAT_VERSION;
  installId: string;
  /** UTC, `YYYY-MM-DDTHH:MM:SSZ` */
  writtenAt: string;
  settings: Settings;
  months: Month[];
  entries: Entry[];
};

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
