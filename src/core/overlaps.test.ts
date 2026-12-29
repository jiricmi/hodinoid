import { expect, test } from 'vitest';
import type { App, EntryDraft } from './index';
import { startApp } from './testing';

const range = (day: string, start: string, end: string, description = 'server backend') => ({
  day, description, start, end,
});

/** Saves a new Entry, returns its UUID */
async function added(app: App, draft: EntryDraft) {
  const result = await app.saveEntry(draft);
  if (!result.ok) throw new Error(result.reason);
  return result.entry.id;
}

test('a draft sharing at least one minute with a Time Range overlaps it; touching it does not', async () => {
  const { app } = await startApp();
  await added(app, range('2026-12-28', '10:00', '12:00'));
  const count = (start: string, end: string) => app.overlaps(range('2026-12-28', start, end)).length;

  expect(count('11:59', '13:00')).toBe(1);
  expect(count('09:00', '10:01')).toBe(1);
  expect(count('10:30', '11:00')).toBe(1);
  expect(count('09:00', '13:00')).toBe(1);
  expect(count('10:00', '12:00')).toBe(1);
  expect(count('12:00', '13:00')).toBe(0);
  expect(count('09:00', '10:00')).toBe(0);
});

test('Duration-only Entries never overlap', async () => {
  const { app } = await startApp();
  await added(app, range('2026-12-28', '10:00', '12:00'));
  const call = { day: '2026-12-28', description: 'call', minutes: 23 * 60 };
  expect(app.overlaps(call)).toEqual([]);

  await added(app, call);
  expect(app.overlaps(range('2026-12-28', '11:00', '13:00'))).toHaveLength(1);
});

test('overlaps are found across Days, Months and years', async () => {
  const { app } = await startApp({ now: new Date(2027, 0, 5, 12, 0) });
  await added(app, range('2026-12-31', '22:00', '02:00', 'night'));
  await added(app, range('2027-01-01', '08:00', '09:00', 'morning'));
  const found = (day: string, start: string, end: string) =>
    app.overlaps(range(day, start, end)).map((entry) => entry.description);

  expect(found('2027-01-01', '01:59', '03:00')).toEqual(['night']);
  expect(found('2027-01-01', '02:00', '03:00')).toEqual([]);
  expect(found('2027-01-01', '22:00', '23:00')).toEqual([]);
  expect(found('2026-12-31', '23:00', '08:01')).toEqual(['night', 'morning']);
  expect(found('2026-12-31', '10:00', '09:59')).toEqual(['night', 'morning']);
});

test('overlapping Entries come in time order, with all that names them', async () => {
  const { app } = await startApp();
  const later = await added(app, range('2026-12-28', '10:00', '11:00', 'later'));
  await added(app, range('2026-12-28', '08:00', '09:00', 'earlier'));
  await added(app, range('2026-12-27', '23:00', '07:30', 'night'));

  const found = app.overlaps(range('2026-12-28', '07:00', '12:00'));
  expect(found.map((entry) => entry.description)).toEqual(['night', 'earlier', 'later']);
  expect(found[2]).toEqual({
    id: later, day: '2026-12-28', description: 'later', start: '10:00', end: '11:00', minutes: 60, endDay: '2026-12-28',
  });
});

test('an edited Entry never overlaps itself, only others', async () => {
  const { app } = await startApp();
  const id = await added(app, range('2026-12-28', '10:00', '12:00', 'edited'));
  expect(app.overlaps(range('2026-12-28', '11:00', '13:00'), id)).toEqual([]);

  await added(app, range('2026-12-28', '12:30', '13:30', 'other'));
  const found = app.overlaps(range('2026-12-28', '11:00', '13:00'), id);
  expect(found.map((entry) => entry.description)).toEqual(['other']);
});

test('an invalid draft overlaps nothing', async () => {
  const { app } = await startApp();
  await added(app, range('2026-12-28', '10:00', '12:00'));

  for (const [day, start, end] of [
    ['2026-12-28', '11:00', '11:00'],
    ['2026-12-28', '11:00', '25:00'],
    ['2026-02-30', '11:00', '12:00'],
  ] as const) {
    expect(app.overlaps(range(day, start, end))).toEqual([]);
  }
});

test('an overlap does not stop saving', async () => {
  const { app } = await startApp();
  await added(app, range('2026-12-28', '10:00', '12:00'));
  const draft = range('2026-12-28', '11:00', '13:00');

  expect(app.checkEntry(draft)).toEqual([]);
  expect((await app.saveEntry(draft)).ok).toBe(true);
  expect(app.month('2026-12').totalMinutes).toBe(240);
});

/** The Days with a badge in the Month's calendar */
const badged = (app: App, month: string) =>
  app.month(month).weeks.flat().flatMap((day) => (day?.overlapping ? [day.day] : []));

test('every Day holding an overlapping Entry carries a badge', async () => {
  const { app } = await startApp();
  await added(app, range('2026-12-10', '10:00', '12:00'));
  await added(app, range('2026-12-10', '12:00', '13:00'));
  await added(app, { day: '2026-12-10', description: 'call', minutes: 60 });
  await added(app, range('2026-12-15', '23:00', '02:00'));
  expect(badged(app, '2026-12')).toEqual([]);

  const inDay = await added(app, range('2026-12-10', '11:30', '11:45'));
  expect(badged(app, '2026-12')).toEqual(['2026-12-10']);
  await added(app, range('2026-12-16', '01:00', '03:00'));
  expect(badged(app, '2026-12')).toEqual(['2026-12-10', '2026-12-15', '2026-12-16']);

  await app.deleteEntry(inDay);
  expect(badged(app, '2026-12')).toEqual(['2026-12-15', '2026-12-16']);
});

test('a Day the overnight Entry only ends on carries no badge', async () => {
  const { app } = await startApp();
  await added(app, range('2026-12-15', '22:00', '02:00'));
  await added(app, range('2026-12-15', '23:00', '03:00'));
  expect(badged(app, '2026-12')).toEqual(['2026-12-15']);
});

test('an overlap over the end of a Month badges the Days in both', async () => {
  const { app } = await startApp({ now: new Date(2027, 0, 5, 12, 0) });
  await added(app, range('2026-12-31', '22:00', '02:00'));
  await added(app, range('2027-01-01', '01:00', '03:00'));
  expect(badged(app, '2026-12')).toEqual(['2026-12-31']);
  expect(badged(app, '2027-01')).toEqual(['2027-01-01']);
});
