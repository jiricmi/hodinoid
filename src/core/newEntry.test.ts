import { expect, test } from 'vitest';
import { startApp } from './testing';

const TODAY = '2026-12-28';
const YESTERDAY = '2026-12-27';
const at = (hours: number, minutes: number) => new Date(2026, 11, 28, hours, minutes);
const range = (day: string, start: string, end: string) => ({ day, description: 'meeting', start, end });

test('on a Day without Time Ranges the start is 9:00, the end an hour later, the Duration 1:00', async () => {
  const { app } = await startApp();
  await app.saveEntry({ day: YESTERDAY, description: 'call', minutes: 30 });

  expect(app.newEntry(YESTERDAY)).toMatchObject({ start: '09:00', end: '10:00', minutes: 60 });
});

test('the start is the latest end among the Time Ranges of that Day', async () => {
  const { app } = await startApp();
  await app.saveEntry(range(YESTERDAY, '07:00', '12:34'));
  await app.saveEntry(range(YESTERDAY, '08:00', '09:00'));
  await app.saveEntry(range('2026-12-26', '15:00', '16:00'));

  // Never rounded to the time step
  expect(app.newEntry(YESTERDAY)).toMatchObject({ start: '12:34', end: '13:34' });
});

test('Time Ranges crossing midnight are left out of the default start', async () => {
  const { app } = await startApp();
  await app.saveEntry(range(YESTERDAY, '20:00', '23:00'));
  await app.saveEntry(range(YESTERDAY, '23:00', '01:00'));
  await app.saveEntry(range('2026-12-26', '22:00', '00:00'));

  expect(app.newEntry(YESTERDAY)).toMatchObject({ start: '23:00', end: '00:00' });
  expect(app.newEntry('2026-12-26')).toMatchObject({ start: '09:00', end: '10:00' });
});

test('today the end is now rounded down to the time step', async () => {
  const { app, clock } = await startApp();
  clock.now = at(18, 24);
  expect(app.newEntry(TODAY)).toMatchObject({ start: '09:00', end: '18:20' });
  expect(app.newEntry(YESTERDAY)).toMatchObject({ start: '09:00', end: '10:00' });
});

test('today the end is an hour after the start unless now is at least one step after it', async () => {
  const { app, clock } = await startApp();
  const endAt = (hours: number, minutes: number) => {
    clock.now = at(hours, minutes);
    return app.newEntry(TODAY).end;
  };

  expect(endAt(6, 30)).toBe('10:00');
  expect(endAt(9, 4)).toBe('10:00');
  expect(endAt(9, 5)).toBe('09:05');

  // From 8:02, 8:05 is less than a step away
  await app.saveEntry(range(TODAY, '07:00', '08:02'));
  expect(endAt(8, 9)).toBe('09:02');
  expect(endAt(8, 10)).toBe('08:10');
});

test('a future Day has the same defaults as any other', async () => {
  const { app } = await startApp();
  expect(app.newEntry('2027-01-15')).toMatchObject({ start: '09:00', end: '10:00', minutes: 60 });
  await app.saveEntry(range('2027-01-15', '10:00', '12:30'));
  expect(app.newEntry('2027-01-15')).toMatchObject({ start: '12:30', end: '13:30' });
  expect(app.recentDescriptions('')).toEqual(['meeting']);
});

test('the form starts in the last used mode, From – to at first', async () => {
  const { app, files } = await startApp();
  expect(app.newEntry(TODAY).mode).toBe('timeRange');

  await app.saveEntry({ day: TODAY, description: 'call', minutes: 30 });
  expect(app.newEntry(TODAY).mode).toBe('duration');
  const { app: restarted } = await startApp({ files });
  expect(restarted.newEntry(TODAY).mode).toBe('duration');

  await restarted.saveEntry(range(TODAY, '08:00', '09:00'));
  expect(restarted.newEntry(TODAY).mode).toBe('timeRange');
});

test('the last used mode is kept outside the data file', async () => {
  const { app, files } = await startApp();
  await app.saveEntry({ day: TODAY, description: 'call', minutes: 30 });

  expect(files.json('phone.json')).toMatchObject({ entryMode: 'duration' });
  expect(files.contents.get('hodinoid.json')).not.toMatch(/mode/i);
});

test('an Entry is saved even when its mode cannot be stored', async () => {
  const { app, files } = await startApp();
  files.failingName = 'phone.json';

  expect((await app.saveEntry({ day: TODAY, description: 'call', minutes: 30 })).ok).toBe(true);
  expect(app.month('2026-12').totalMinutes).toBe(30);
  expect(app.newEntry(TODAY).mode).toBe('duration');
  expect(files.json('hodinoid.json').entries).toHaveLength(1);
});

test('an Entry that was not stored leaves the mode as it was', async () => {
  const { app, files } = await startApp();
  files.failing = 'write';
  await app.saveEntry({ day: TODAY, description: 'call', minutes: 30 });

  expect(app.newEntry(TODAY).mode).toBe('timeRange');
});

test.each(['{"entr', 'null', '{"entryMode":"other"}'])(
  'an unreadable last used mode (%s) does not stop the start',
  async (text) => {
    const { files } = await startApp();
    files.contents.set('phone.json', text);

    const { app } = await startApp({ files });
    expect(app.newEntry(TODAY).mode).toBe('timeRange');
  },
);
