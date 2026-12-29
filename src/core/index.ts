/** The app core's public interface. The UI and the tests use only this. */
export { openApp } from './app';
export { monthOf } from './calendar';
export { languageFor } from './data';
export type { App, CalendarDay, DayView, Edges, MonthView, RateProblem, RateResult, SaveResult } from './app';
export type { AppFiles } from './store';
export type { Currency, Day, Entry, Language, MonthId, Settings } from './data';
export type { EntryDraft, EntryProblem } from './entry';
