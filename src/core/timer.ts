import { dayOf } from './calendar';
import type { Day, Time } from './data';
import { timeOf } from './time';

/** The running Timer as stored */
export type Timer = {
  /** UTC, `YYYY-MM-DDTHH:MM:SSZ` */
  start: string;
  /** As typed: may be empty or too long for an Entry */
  description: string;
  /** The UUID its Entry will get */
  entryId: string;
};

/** The running Timer as shown, in the phone's current time zone */
export type TimerView = {
  description: string;
  /** The Day it started on */
  day: Day;
  start: Time;
  /** The running time: whole minutes really elapsed, never below zero */
  minutes: number;
};

/** Whether what was stored can be used */
export function isTimer(stored: unknown): stored is Timer {
  const { start, description, entryId } = (stored ?? {}) as Partial<Record<keyof Timer, unknown>>;
  return isMoment(start) && typeof description === 'string' && typeof entryId === 'string' && entryId !== '';
}

function isMoment(text: unknown): boolean {
  if (typeof text !== 'string') return false;
  const date = new Date(text);
  return !Number.isNaN(date.getTime()) && date.toISOString() === text.replace(/Z$/, '.000Z');
}

export function timerView({ start, description }: Timer, now: Date): TimerView {
  const started = new Date(start);
  return {
    description,
    day: dayOf(started),
    start: timeOf(started.getHours() * 60 + started.getMinutes()),
    minutes: Math.max(0, Math.floor((now.getTime() - started.getTime()) / 60_000)),
  };
}
