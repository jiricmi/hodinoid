/** PROTOTYPE: everything in memory, made-up Entries, and a fixed "today" near a Month's end. */
import { randomUUID } from 'expo-crypto';
import { getLocales } from 'expo-localization';
import type { AppFiles, Edges } from '../core';
import { dayAfter, weekdayOf } from '../core/calendar';

/** February 2027 has 4 weeks, January 5, November 2026 6 */
const TODAY = '2027-01-28';
const WHAT = ['server backend', 'factory visit', 'code review', 'planning call', 'database upgrade', 'documentation', 'bug fixing', 'test setup'];
const pad = (n: number) => String(n).padStart(2, '0');
const time = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const hash = (text: string) => {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h ^ (h >>> 13);
};

function seed() {
  const entries: object[] = [];
  let day = '2026-01-01';
  const add = (d: string, count: number, length?: number) => {
    let at = 7 * 60;
    for (let i = 0; i < count; i++) {
      const x = Math.abs(hash(d + i));
      const minutes = length ?? [45, 90, 120, 150, 180, 240][x % 6]!;
      entries.push({ id: `${d}-${i}`, day: d, description: WHAT[(x >>> 4) % WHAT.length], start: time(at), end: time(at + minutes) });
      at += minutes;
    }
  };
  for (; day <= TODAY; day = dayAfter(day, 1)) {
    if (day === '2027-01-27') add(day, 24, 30);
    else if (day === TODAY) add(day, 2);
    else if (weekdayOf(day) < 5) add(day, [0, 1, 1, 2, 2, 3, 4, 1][Math.abs(hash(day)) % 8]!);
  }
  add('2027-01-29', 1);
  add('2027-02-03', 1);
  add('2027-02-16', 2);
  const months = [...new Set(entries.map((e) => (e as { day: string }).day.slice(0, 7)))].sort();
  return {
    formatVersion: 1,
    installId: 'prototype',
    writtenAt: '2027-01-28T08:00:00Z',
    settings: { language: 'cs', currency: 'CZK', timeStep: 5, timesheetHeader: '' },
    months: months.map((month) => ({ month, hourlyRate: '650.00', invoiced: false })),
    entries,
  };
}

export function prototypeEdges(): Edges {
  const contents = new Map([
    ['hodinoid.json', JSON.stringify(seed())],
    ['phone.json', JSON.stringify({ entryMode: 'timeRange', folderAsked: true, backup: null })],
  ]);
  const files: AppFiles = {
    read: async (name) => contents.get(name) ?? null,
    write: async (name, text) => void contents.set(name, text),
    rename: async (from, to) => {
      contents.set(to, contents.get(from)!);
      contents.delete(from);
    },
  };
  const none = async () => {
    throw new Error('no folders in the prototype');
  };
  return {
    files,
    folders: new Proxy({}, { get: () => none }) as Edges['folders'],
    clock: () => new Date(`${TODAY}T10:00:00`),
    newId: randomUUID,
    phoneLanguage: getLocales()[0]?.languageTag ?? 'en',
  };
}
