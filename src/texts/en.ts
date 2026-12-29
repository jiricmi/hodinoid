import type { Currency } from '../core';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const CURRENCIES = { CZK: 'CZK\u00a0', EUR: '€', USD: 'US$' };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const en = {
  /** Months are 1 to 12, weekdays 0 (Monday) to 6; see `formatMonth` and `formatDay` */
  month: (month: number, year: number) => `${MONTHS[month - 1]} ${year}`,
  weekday: (weekday: number) => WEEKDAYS[weekday]!,
  day: (weekday: number, date: number, month: number) =>
    `${WEEKDAYS[weekday]} ${date} ${MONTHS[month - 1]!.slice(0, 3)}`,
  today: 'Today',
  previousMonth: 'Previous Month',
  nextMonth: 'Next Month',
  close: 'Close',

  addEntry: 'Add Entry',
  description: 'Description',
  duration: 'Duration',
  hours: 'Hours',
  minutes: 'Minutes',
  save: 'Save',

  dayInvalid: 'This Day does not exist.',
  dayInFuture: 'This Day has not come yet.',
  descriptionMissing: 'Enter a Description.',
  descriptionTooLong: 'The Description can have at most 100 characters.',
  durationOutOfRange: 'The Duration must be from 0:01 to 23:59.',

  /** `whole` comes in groups of three digits; see `formatAmount` */
  decimal: (whole: string[], fraction: string) => `${whole.join(',')}.${fraction}`,
  money: (amount: string, currency: Currency) => `${CURRENCIES[currency]}${amount}`,
  perHour: (currency: Currency) => `${CURRENCIES[currency].trim()}/h`,

  timesheet: 'Timesheet',
  timesheetOf: (month: string) => `Timesheet: ${month}`,
  hourlyRate: 'Hourly Rate',
  enterRate: 'Enter rate',
  hourlyRateInvalid: 'Enter a number above 0 with at most 2 decimals.',

  notStored: 'The change could not be stored. Nothing was saved, try again.',
  dataUnreadable: 'The app’s data can’t be read. The file was left as it is.',
};
