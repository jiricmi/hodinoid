import type { Day, MonthId } from '../core';
import { weekdayOf } from '../core/calendar';
import type { Texts } from './index';

/** `90` → `1:30` */
export const formatDuration = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

/** `2026-12` → `December 2026` */
export const formatMonth = (t: Texts, month: MonthId) =>
  t.month(Number(month.slice(5)), Number(month.slice(0, 4)));

/** `2026-12-28` → `Mon 28 Dec` */
export const formatDay = (t: Texts, day: Day) =>
  t.day(weekdayOf(day), Number(day.slice(8)), Number(day.slice(5, 7)));
