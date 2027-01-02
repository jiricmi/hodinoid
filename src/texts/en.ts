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
  yesterday: 'Yesterday',
  otherDay: 'Other',
  previousMonth: 'Previous Month',
  nextMonth: 'Next Month',
  months: 'Months',
  close: 'Close',
  yes: 'Yes',
  no: 'No',

  pickBackupFolder: 'Pick a Backup folder',
  backupExplained: 'After every change, Hodinoid saves a copy of all your data there.',
  pickFolder: 'Pick a folder',
  notNow: 'Not now',
  backupIsOff: 'Backup is off',
  /** `last` is the time of the last successful one, if any */
  backupFailed: (last: string | null) =>
    last ? `Backup failed, last backed up on ${last}` : 'Backup failed, nothing is backed up in this folder yet',
  tryAgain: 'Try again',
  pickAnotherFolder: 'Pick another folder',
  unreachable: 'The folder can’t be read. Try again or pick another one.',

  folderHoldsBackup: 'This folder holds a Backup',
  restoreFrom: 'Restore from Backup…',
  restoreTitle: 'Restore from Backup',
  restore: 'Restore',
  backupFile_current: 'Backup',
  backupFile_previous: 'Previous Backup',
  backupFile_unreadable: 'Damaged, can’t be read',
  backupFile_newer: 'From a newer version of the app',
  entries: (count: number): string => (count === 1 ? '1 Entry' : `${count} Entries`),
  dataInApp: 'In the app',
  noBackupInFolder: 'There is no Backup in this folder.',
  /** Instead of anything that would overwrite the folder */
  blocked_newer: 'This Backup is from a newer version of the app. Update the app first, or pick another folder.',
  blocked_unreadable: 'No Backup in this folder can be read. It was left as it is, pick another folder.',
  keepData: 'Keep the app’s data',
  keepDataExplained: 'The folder’s Backup will be kept as the previous Backup.',
  restoreQuestion: 'Restore this Backup?',
  restoreExplained: 'It replaces everything in the app, Settings included.',
  replacedIsKept: 'The app’s data will be kept as the previous Backup.',
  /** `current` is its date and Entry count */
  restoreLoses: (current: string) =>
    `It also overwrites the Backup from ${current}, which holds data found nowhere else.`,
  folderChanged: 'The folder has changed meanwhile. Nothing was replaced, choose again.',
  notSaved: 'The data to be replaced could not be saved as the previous Backup. Nothing was replaced.',

  settings: 'Settings',
  backup: 'Backup',
  backupState_on: 'OK',
  backupState_pending: 'Waiting',
  backupState_off: 'Off',
  backupState_failed: 'Failed',
  lastBackup: (last: string) => `Last backed up on ${last}`,
  noBackupYet: 'Nothing backed up yet',
  changeFolder: 'Change folder',
  currency: 'Currency',
  timesheetHeader: 'Timesheet header',
  /** In place of a setting that has no value */
  noValue: '—',
  timesheetHeaderTooLong: 'The Timesheet header can have at most 2 lines.',
  timeStep: 'Time step',
  timeStepOf: (minutes: number) => `${minutes} min`,
  language: 'Language',
  /** In its own language, so it can be found from any other */
  languageName: 'English',

  addEntry: 'Add Entry',
  newEntry: 'New Entry',
  editEntry: 'Edit Entry',
  description: 'Description',
  time: 'Time',
  timeRange: 'From – to',
  durationOnly: 'Duration only',
  start: 'Start',
  end: 'End',
  duration: 'Duration',
  hours: 'Hours',
  minutes: 'Minutes',
  save: 'Save',
  delete: 'Delete',
  cancel: 'Cancel',
  deleteEntry: 'Delete this Entry?',
  overnight: (endDay: string, end: string, day: string) =>
    `Ends ${endDay} at ${end}, counts to ${day}`,
  /** Said by the screen reader for the `!` badge in the calendar */
  overlapping: 'overlapping',
  overlaps: 'Overlaps (you can still save):',

  timer: 'Timer',
  startTimer: 'Start Timer',
  noDescription: 'No Description',
  /** `start` is its time, with the Day when it isn't today */
  since: (start: string) => `since ${start}`,
  discard: 'Discard',
  discardTimer: 'Discard the Timer?',
  discardTimerExplained: 'The measured time will not be saved.',

  dayInvalid: 'This Day does not exist.',
  dayTooLate: 'An Entry can be at the latest at the end of the next Month.',
  descriptionMissing: 'Enter a Description.',
  descriptionTooLong: 'The Description can have at most 100 characters.',
  timeInvalid: 'This time does not exist.',
  endEqualsStart: 'The end is the same as the start.',
  durationOutOfRange: 'The Duration must be from 0:01 to 23:59.',

  /** `whole` comes in groups of three digits; see `formatAmount` */
  decimal: (whole: string[], fraction: string) => `${whole.join(',')}.${fraction}`,
  money: (amount: string, currency: Currency) => `${CURRENCIES[currency]}${amount}`,
  currencySymbol: (currency: Currency) => CURRENCIES[currency].trim(),
  perHour: (currency: Currency) => `${CURRENCIES[currency].trim()}/h`,

  /** In the PDF; the rest of its texts are the UI's own */
  timesheetTitle: 'Timesheet',
  timesheetFile: (month: string) => `timesheet-${month}.pdf`,
  date: 'Date',
  range: 'From–to',
  totalDuration: 'Total duration',
  amountToInvoice: 'Amount to Invoice',
  /** The section's name when the Month has only this kind */
  only_expense: 'Expenses',
  only_deduction: 'Deductions',

  timesheet: 'Timesheet',
  timesheetOf: (month: string) => `Timesheet: ${month}`,
  hourlyRate: 'Hourly Rate',
  enterRate: 'Enter rate',
  /** Of the Hourly Rate, an Expense or a Deduction */
  amountInvalid: 'Enter a number above 0 with at most 2 decimals.',

  expensesAndDeductions: 'Expenses and Deductions',
  forHours: 'For the hours',
  kind_expense: 'Expense',
  kind_deduction: 'Deduction',
  add_expense: 'Add Expense',
  add_deduction: 'Add Deduction',
  new_expense: 'New Expense',
  new_deduction: 'New Deduction',
  edit_expense: 'Edit Expense',
  edit_deduction: 'Edit Deduction',
  delete_expense: 'Delete this Expense?',
  delete_deduction: 'Delete this Deduction?',
  amount: 'Amount',

  invoiced: 'Invoiced',
  /** For 1 or 2 Months, named below it */
  saveInvoiced: (count: number): string =>
    count > 1 ? 'These Months are invoiced, save anyway?' : 'This Month is invoiced, save anyway?',
  monthInvoiced: 'This Month is invoiced.',

  sharePdf: 'Share PDF',
  notShared: 'The PDF could not be shared. Try again.',

  notStored: 'The change could not be stored. Nothing was saved, try again.',
  dataUnreadable: 'The app’s data can’t be read. The file was left as it is.',
  dataUnreadableHint:
    'If you have a Backup, clear the app’s data in the phone’s settings, start the app again and pick the Backup folder.',
};
