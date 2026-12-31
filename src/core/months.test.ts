import { expect, test } from 'vitest';
import { startApp } from './testing';

test('a Month opens with its first Entry', async () => {
  const { app, files } = await startApp();
  expect(app.month('2026-12')).toMatchObject({ opened: false, totalMinutes: 0, days: [] });

  await app.saveEntry({ day: '2026-12-28', description: 'meeting', minutes: 90 });
  await app.saveEntry({ day: '2026-12-27', description: 'meeting', minutes: 30 });

  expect(app.month('2026-12')).toMatchObject({ opened: true, totalMinutes: 120 });
  expect(app.month('2026-12').days.map((d) => d.day)).toEqual(['2026-12-27', '2026-12-28']);
  expect(app.month('2026-11').opened).toBe(false);
  expect(files.json('hodinoid.json').months).toHaveLength(1);
});

test('the calendar has every Day of the Month in weeks from Monday', async () => {
  const { app } = await startApp();
  await app.saveEntry({ day: '2026-12-07', description: 'meeting', minutes: 90 });
  const dates = (month: string) =>
    app.month(month).weeks.map((week) => week.map((d) => d?.day.slice(8) ?? '--').join(' '));

  expect(dates('2026-12')).toEqual([
    '-- 01 02 03 04 05 06',
    '07 08 09 10 11 12 13',
    '14 15 16 17 18 19 20',
    '21 22 23 24 25 26 27',
    '28 29 30 31 -- -- --',
  ]);
  // Starts on a Sunday
  expect(dates('2026-11')[0]).toBe('-- -- -- -- -- -- 01');
  // Exactly four weeks, from Monday
  expect(dates('2021-02')).toHaveLength(4);
  expect(dates('2024-02').at(-1)).toBe('26 27 28 29 -- -- --');

  const [first, second] = app.month('2026-12').weeks;
  expect(first?.[1]).toMatchObject({ day: '2026-12-01', totalMinutes: 0, entries: [] });
  expect(second?.[0]).toMatchObject({ day: '2026-12-07', totalMinutes: 90, entries: [{ minutes: 90 }] });
});

test('Days after today are in the future', async () => {
  const { app, clock } = await startApp();
  const future = () =>
    app.month('2026-12').weeks.flat().filter((d) => d?.future).map((d) => d?.day.slice(8));

  expect(future()).toEqual(['29', '30', '31']);
  clock.now = new Date(2026, 11, 31, 0, 1);
  expect(future()).toEqual([]);
});

test('earlier Months are always reachable, later ones up to the next one', async () => {
  const { app, files, clock } = await startApp();
  const around = (month: string) => [app.month(month).previous, app.month(month).next];

  expect(around('2027-01')).toEqual(['2026-12', null]);
  expect(around('2026-12')).toEqual(['2026-11', '2027-01']);
  expect(around('2026-11')).toEqual(['2026-10', '2026-12']);
  expect(around('2026-01')).toEqual(['2025-12', '2026-02']);
  expect(around('2025-12')).toEqual(['2025-11', '2026-01']);

  // Looking opens nothing
  for (const month of ['2026-11', '2027-01']) {
    expect(app.month(month)).toMatchObject({ opened: false, totalMinutes: 0 });
  }
  expect(files.log).toEqual([]);

  clock.now = new Date(2027, 0, 1);
  expect(around('2027-01')).toEqual(['2026-12', '2027-02']);
});

test('entering a Month selects today, else the last Day with an Entry, in a future one the first, else the 1st', async () => {
  const { app, clock } = await startApp();
  expect(app.month('2027-01').initialDay).toBe('2027-01-01');
  for (const day of ['2026-12-07', '2026-12-30', '2026-11-20', '2026-11-05', '2027-01-20', '2027-01-05']) {
    await app.saveEntry({ day, description: 'meeting', minutes: 60 });
  }

  expect(app.month('2026-12').initialDay).toBe('2026-12-28');
  expect(app.month('2026-11').initialDay).toBe('2026-11-20');
  expect(app.month('2026-10').initialDay).toBe('2026-10-01');
  expect(app.month('2027-01').initialDay).toBe('2027-01-05');

  clock.now = new Date(2027, 1, 1);
  expect(app.month('2027-01').initialDay).toBe('2027-01-20');
});

test('an Entry on a future Day opens its Month, takes the rate over and counts at once', async () => {
  const { app } = await startApp();
  await app.saveEntry({ day: '2026-12-07', description: 'meeting', minutes: 60 });
  await app.setHourlyRate('2026-12', '500');
  await app.saveEntry({ day: '2026-12-31', description: 'inventory', minutes: 60 });
  const saved = await app.saveEntry({ day: '2027-01-15', description: 'factory visit', minutes: 90 });

  expect(app.month('2026-12')).toMatchObject({ totalMinutes: 120, amount: '1000.00' });
  expect(app.month('2027-01')).toMatchObject({
    opened: true,
    hourlyRate: '500.00',
    totalMinutes: 90,
    amount: '750.00',
  });
  expect(app.monthList().map((m) => m.month)).toEqual(['2027-01', '2026-12']);
  expect(app.timesheet('2027-01')?.html).toContain('factory visit');

  // Edited and deleted like any other
  const id = saved.ok ? saved.entry.id : '';
  await app.saveEntry({ day: '2027-01-31', description: 'factory visit', minutes: 60 }, id);
  expect(app.month('2027-01')).toMatchObject({ totalMinutes: 60, amount: '500.00' });
  await app.deleteEntry(id);
  expect(app.month('2027-01')).toMatchObject({ opened: true, totalMinutes: 0 });
});
