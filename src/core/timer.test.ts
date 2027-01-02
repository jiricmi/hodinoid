import { afterEach, describe, expect, test } from 'vitest';
import { FOLDER_A, FOLDER_B, MemoryFiles, settle, startApp } from './testing';

test('a started Timer runs from now, without a Description', async () => {
  const { app, clock } = await startApp();
  expect(app.timer()).toBeNull();

  expect(await app.startTimer()).toEqual({ ok: true });
  expect(app.timer()).toEqual({ description: '', day: '2026-12-28', start: '18:20', minutes: 0 });

  clock.now = new Date(2026, 11, 28, 20, 5, 59);
  expect(app.timer()?.minutes).toBe(105);
});

test('a second Start while a Timer runs changes nothing', async () => {
  const { app, files, clock } = await startApp();
  await Promise.all([app.startTimer(), app.startTimer()]);
  const stored = files.json('phone.json').timer;

  clock.now = new Date(2026, 11, 28, 19, 0);
  expect(await app.startTimer()).toEqual({ ok: true });
  expect(app.timer()).toMatchObject({ start: '18:20', minutes: 40 });
  expect(files.json('phone.json').timer).toEqual(stored);
});

test.each(['write', 'rename'] as const)('when the %s of a Start fails no Timer runs', async (operation) => {
  const { app, files } = await startApp();
  files.failing = operation;
  expect(await app.startTimer()).toEqual({ ok: false, reason: 'notStored' });

  files.failing = null;
  expect(app.timer()).toBeNull();
  expect((await startApp({ files })).app.timer()).toBeNull();
});

const TIMER = { start: '2026-12-28T17:20:00Z', description: 'server backend', entryId: 'future' };

/** Private storage with this `timer` in the phone's state */
function filesWith(timer: unknown) {
  const files = new MemoryFiles();
  files.contents.set('phone.json', JSON.stringify({ entryMode: 'duration', folderAsked: true, backup: null, timer }));
  return files;
}

test('a Timer survives a restart of the app', async () => {
  const { app, files } = await startApp();
  await app.startTimer();
  // The install ID takes the first UUID, the Timer the second one for its future Entry
  expect(files.json('phone.json').timer).toEqual({ start: '2026-12-28T17:20:00Z', description: '', entryId: 'id-2' });

  const { app: restarted } = await startApp({ files, now: new Date(2026, 11, 29, 8, 0) });
  expect(restarted.timer()).toEqual({ description: '', day: '2026-12-28', start: '18:20', minutes: 820 });
});

test.each([
  ['missing', undefined],
  ['not an object', 'running'],
  ['without a start', { ...TIMER, start: undefined }],
  ['with a start that is no moment', { ...TIMER, start: '2026-02-30T17:20:00Z' }],
  ['with a start without a time zone', { ...TIMER, start: '2026-12-28T17:20:00' }],
  ['without a Description', { ...TIMER, description: null }],
  ['without a UUID', { ...TIMER, entryId: '' }],
])('a Timer %s means none, the rest of the phone’s state stays', async (_, timer) => {
  const { app } = await startApp({ files: filesWith(timer) });
  expect(app.timer()).toBeNull();
  expect(app.newEntry('2026-12-28').mode).toBe('duration');
  expect(app.backup().ask).toBe(false);

  expect(await app.startTimer()).toEqual({ ok: true });
  expect(app.timer()).toMatchObject({ minutes: 0 });
});

test('a damaged state of the phone means no Timer', async () => {
  const files = new MemoryFiles();
  files.contents.set('phone.json', '{"timer": {"sta');
  expect((await startApp({ files })).app.timer()).toBeNull();
});

test('the Description can be changed while the Timer runs, and is kept as typed', async () => {
  const { app, files, clock } = await startApp();
  await app.startTimer();
  const { start, entryId } = files.json('phone.json').timer;
  clock.now = new Date(2026, 11, 28, 18, 50);

  for (const description of ['server ', 'x'.repeat(101), '']) {
    expect(await app.changeTimer({ description })).toEqual({ ok: true });
    expect(app.timer()).toMatchObject({ description, start: '18:20', minutes: 30 });
    expect(files.json('phone.json').timer).toEqual({ start, description, entryId });
  }
});

test('changes made quickly one after another end with the last one', async () => {
  const { app, files } = await startApp();
  await app.startTimer();
  await Promise.all(['s', 'se', 'ser'].map((description) => app.changeTimer({ description })));
  expect(app.timer()?.description).toBe('ser');
  expect((await startApp({ files })).app.timer()?.description).toBe('ser');
});

test('a Description is too long over 100 characters, an empty one is fine', async () => {
  const { app } = await startApp();
  expect(app.checkTimerDescription('')).toBeNull();
  expect(app.checkTimerDescription(` ${'ř'.repeat(100)} `)).toBeNull();
  expect(app.checkTimerDescription('ř'.repeat(101))).toBe('descriptionTooLong');
});

test('a discarded Timer leaves nothing behind, and another one can start', async () => {
  const { app, files, clock } = await startApp();
  await app.startTimer();
  await app.changeTimer({ description: 'mistake' });

  expect(await app.discardTimer()).toEqual({ ok: true });
  expect(app.timer()).toBeNull();
  expect(app.month('2026-12').opened).toBe(false);
  expect((await startApp({ files })).app.timer()).toBeNull();

  clock.now = new Date(2026, 11, 28, 19, 0);
  await app.startTimer();
  expect(app.timer()).toEqual({ description: '', day: '2026-12-28', start: '19:00', minutes: 0 });
});

test.each(['write', 'rename'] as const)('when the %s of a change or a discard fails the Timer runs on', async (operation) => {
  const { app, files } = await startApp();
  await app.startTimer();
  await app.changeTimer({ description: 'server' });
  const before = app.timer();

  files.failing = operation;
  expect(await app.changeTimer({ description: 'server backend' })).toEqual({ ok: false, reason: 'notStored' });
  expect(await app.discardTimer()).toEqual({ ok: false, reason: 'notStored' });

  files.failing = null;
  expect(app.timer()).toEqual(before);
  expect((await startApp({ files })).app.timer()).toEqual(before);
});

test('without a Timer there is nothing to change or discard', async () => {
  const { app } = await startApp();
  expect(await app.changeTimer({ description: 'late' })).toEqual({ ok: false, reason: 'timerNotRunning' });
  expect(await app.discardTimer()).toEqual({ ok: false, reason: 'timerNotRunning' });
  expect(app.timer()).toBeNull();
});

test('subscribers hear about stored changes of the Timer only', async () => {
  const { app, files } = await startApp();
  let calls = 0;
  app.subscribe(() => calls++);

  files.failing = 'write';
  await app.startTimer();
  expect(calls).toBe(0);

  files.failing = null;
  await app.startTimer();
  await app.startTimer();
  expect(calls).toBe(1);
  await app.changeTimer({ description: 'server' });
  await app.discardTimer();
  expect(calls).toBe(3);
});

describe('the running time', () => {
  // Assigning it moves the phone to another zone, like travelling does
  const home = process.env.TZ;
  afterEach(() => {
    process.env.TZ = home;
  });

  async function running(start: string, now: string) {
    const { app, clock } = await startApp({ now: new Date(start) });
    await app.startTimer();
    clock.now = new Date(now);
    return app;
  }

  test.each([
    ['rounds down to whole minutes', '2026-12-28T08:12:30+01:00', '2026-12-28T09:12:29+01:00', 59],
    ['goes past 24 hours', '2026-12-28T08:12:00+01:00', '2026-12-29T10:17:00+01:00', 26 * 60 + 5],
    ['skips the hour lost in spring', '2027-03-27T23:00:00+01:00', '2027-03-28T06:00:00+02:00', 6 * 60],
    ['counts the hour repeated in autumn', '2026-10-25T02:10:00+02:00', '2026-10-25T02:10:00+01:00', 60],
    ['is zero with the clock set back before the start', '2026-12-28T10:00:00+01:00', '2026-12-28T09:00:00+01:00', 0],
  ])('%s', async (_, start, now, minutes) => {
    expect((await running(start, now)).timer()?.minutes).toBe(minutes);
  });

  test('is what really elapsed in another time zone too, where the start is shown on its clock', async () => {
    const app = await running('2026-12-28T00:30:00+01:00', '2026-12-28T12:00:00+00:00');
    expect(app.timer()).toMatchObject({ day: '2026-12-28', start: '00:30', minutes: 750 });
    process.env.TZ = 'Europe/London';
    expect(app.timer()).toMatchObject({ day: '2026-12-27', start: '23:30', minutes: 750 });
  });
});

describe('beside the data', () => {
  test('a Timer is in no Month, Timesheet, data file or Backup', async () => {
    const { app, files, folders } = await startApp();
    await app.pickBackupFolder(FOLDER_A);
    await app.startTimer();
    await app.changeTimer({ description: 'measured' });
    expect(app.monthList()).toEqual([]);

    await app.saveEntry({ day: '2026-12-28', description: 'meeting', start: '18:00', end: '19:00' });
    await settle();
    expect(app.month('2026-12')).toMatchObject({ totalMinutes: 60, days: [{ entries: [{ description: 'meeting' }] }] });
    expect(app.timesheet('2026-12')?.html).not.toContain('measured');
    expect(app.recentDescriptions('')).toEqual(['meeting']);
    for (const stored of [files.json('hodinoid.json'), folders.json('uri:a', 'hodinoid-backup.json')]) {
      expect(stored).toMatchObject({ formatVersion: 2, entries: [{ description: 'meeting' }] });
      expect(stored).not.toHaveProperty('timer');
      expect(JSON.stringify(stored)).not.toContain('measured');
    }
  });

  test('a Restore and choosing a Backup folder leave it running', async () => {
    const other = await startApp({ ids: 'other' });
    await other.app.pickBackupFolder(FOLDER_A);
    await other.app.saveEntry({ day: '2026-12-01', description: 'theirs', minutes: 30 });
    await settle();

    const { app, files, folders } = await startApp({ folders: other.folders });
    await app.startTimer();
    await app.changeTimer({ description: 'measured' });
    const [shown, stored] = [app.timer(), files.json('phone.json').timer];

    expect(await app.pickBackupFolder(FOLDER_B)).toEqual({ ok: true });
    expect(app.timer()).toEqual(shown);

    const picked = await app.pickBackupFolder(FOLDER_A);
    if (picked.ok || picked.reason !== 'holdsBackup') throw new Error('no question asked');
    expect(await app.restore(picked.found, 'current')).toEqual({ ok: true });
    await settle();
    expect(app.month('2026-12').totalMinutes).toBe(30);
    expect(app.timer()).toEqual(shown);
    expect(files.json('phone.json').timer).toEqual(stored);
    expect((await startApp({ files, folders })).app.timer()).toEqual(shown);
  });
});
