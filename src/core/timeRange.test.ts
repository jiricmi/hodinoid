import { expect, test } from 'vitest';
import { startApp } from './testing';

const range = (start: string, end: string, day = '2026-12-28') => ({
  day,
  description: 'server backend',
  start,
  end,
});

test('a Time Range Entry is stored by its start and end, its Duration is derived', async () => {
  const { app, files } = await startApp();
  await app.saveEntry(range('09:00', '11:30'));

  expect(files.json('hodinoid.json').entries).toEqual([
    { id: 'id-2', day: '2026-12-28', description: 'server backend', start: '09:00', end: '11:30' },
  ]);
  const { app: restarted } = await startApp({ files });
  for (const a of [app, restarted]) {
    expect(a.month('2026-12')).toMatchObject({
      totalMinutes: 150,
      days: [
        {
          day: '2026-12-28',
          totalMinutes: 150,
          entries: [{ start: '09:00', end: '11:30', minutes: 150, endDay: '2026-12-28' }],
        },
      ],
    });
  }
});

test('an end earlier than the start is on the next day, the Entry counts whole to the first', async () => {
  const { app } = await startApp({ now: new Date(2027, 0, 5, 12, 0) });
  await app.saveEntry(range('23:00', '01:00', '2026-12-31'));

  expect(app.month('2026-12')).toMatchObject({ totalMinutes: 120 });
  expect(app.month('2026-12').days).toMatchObject([
    { day: '2026-12-31', entries: [{ minutes: 120, endDay: '2027-01-01' }] },
  ]);
  expect(app.month('2027-01')).toMatchObject({ opened: false, totalMinutes: 0 });
});

test('the Duration is the difference on the clock, daylight saving changes included', async () => {
  const { app } = await startApp();
  // Clocks went forward on 29 March 2026 and back on 25 October 2026
  for (const day of ['2026-03-28', '2026-10-24', '2026-12-10']) {
    await app.saveEntry(range('23:00', '06:00', day));
    expect(app.month(day.slice(0, 7)).totalMinutes).toBe(7 * 60);
  }
});

test('an end equal to the start is an error, as is anything but a time on the clock', async () => {
  const { app } = await startApp();
  const problems = (start: string, end: string) => app.checkEntry(range(start, end));

  expect(problems('14:15', '14:15')).toEqual(['endEqualsStart']);
  expect(problems('00:00', '00:00')).toEqual(['endEqualsStart']);
  for (const time of ['24:00', '9:00', '12:60', '', '12:00:00']) {
    expect(problems(time, '10:00')).toEqual(['timeInvalid']);
    expect(problems('10:00', time)).toEqual(['timeInvalid']);
  }
  // The shortest and the longest
  expect(problems('00:00', '00:01')).toEqual([]);
  expect(problems('00:01', '00:00')).toEqual([]);
});

test("today's Entry may end later than now", async () => {
  const { app } = await startApp();
  expect(app.checkEntry(range('18:00', '20:00'))).toEqual([]);
  expect(app.checkEntry(range('22:00', '02:00'))).toEqual([]);
});

test('a draft shows its Duration and the Day it ends on before it is saved', async () => {
  const { app } = await startApp();

  expect(app.previewTime(range('14:15', '16:45'))).toEqual({ minutes: 150, endDay: '2026-12-28' });
  expect(app.previewTime(range('23:00', '01:00'))).toEqual({ minutes: 120, endDay: '2026-12-29' });
  expect(app.previewTime(range('14:15', '14:15'))).toBeNull();
  expect(app.previewTime({ day: '2026-12-28', description: '', minutes: 90 })).toEqual({
    minutes: 90,
    endDay: '2026-12-28',
  });
});

test('Entries of a Day are ordered by start, Duration-only ones last', async () => {
  const { app } = await startApp();
  const day = '2026-12-28';
  await app.saveEntry({ day, description: 'call', minutes: 10 });
  await app.saveEntry({ ...range('22:00', '01:00'), description: 'night' });
  await app.saveEntry({ ...range('08:00', '09:00'), description: 'morning' });
  await app.saveEntry({ day, description: 'mail', minutes: 5 });
  await app.saveEntry({ ...range('13:00', '14:00'), description: 'noon' });

  const order = ['morning', 'noon', 'night', 'call', 'mail'];
  const month = app.month('2026-12');
  expect(month.days[0]?.entries.map((e) => e.description)).toEqual(order);
  const inCalendar = month.weeks.flat().find((d) => d?.day === day);
  expect(inCalendar?.entries.map((e) => e.description)).toEqual(order);
});
