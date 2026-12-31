import { describe, expect, test } from 'vitest';
import { FOLDER_A, FOLDER_B, MemoryFiles, MemoryFolders, NOW, settle, startApp } from './testing';

const CURRENT = 'hodinoid-backup.json';
const PREVIOUS = 'hodinoid-backup-previous.json';

const meeting = { day: '2026-12-28', description: 'meeting', minutes: 90 };
const entry = (description: string) => ({ ...meeting, description });
const NEXT_DAY = new Date(2026, 11, 29, 9, 0);

const descriptions = (backup: { entries: { description: string }[] }) =>
  backup.entries.map((e) => e.description);

/** An app that backs up to folder A */
async function startWithFolder(options: Parameters<typeof startApp>[0] = {}) {
  const started = await startApp(options);
  expect(await started.app.pickBackupFolder(FOLDER_A)).toEqual({ ok: true });
  await settle();
  const { folders } = started;
  const current = () => folders.json('uri:a', CURRENT);
  const previous = () => folders.json('uri:a', PREVIOUS);
  return { ...started, current, previous };
}

/** What another install, or this one, left in a folder */
const backupOf = (installId: string, days: string[] = ['2026-11-02']) =>
  JSON.stringify({
    formatVersion: 2,
    installId,
    writtenAt: '2026-11-02T10:00:00Z',
    settings: { language: 'cs', currency: 'CZK', timeStep: 5, timesheetHeader: '' },
    months: days.map((day) => ({ month: day.slice(0, 7), hourlyRate: null, invoiced: false, expensesAndDeductions: [] })),
    entries: days.map((day) => ({ id: `${installId}-${day}`, day, description: 'old', minutes: 60 })),
  });

describe('first run', () => {
  test('asks for a folder until one is picked', async () => {
    const { app, files, folders } = await startApp();
    expect(app.backup()).toEqual({ state: 'off', ask: true, folder: null, lastBackup: null });

    await app.pickBackupFolder(FOLDER_A);
    await settle();
    const on = { state: 'on', ask: false, folder: 'Documents/A', lastBackup: '2026-12-28T17:20:00Z' };
    expect(app.backup()).toEqual(on);
    const { app: restarted } = await startApp({ files, folders });
    expect(restarted.backup()).toEqual(on);
  });

  test('"Not now" is remembered; the Backup stays off', async () => {
    const { app, files } = await startApp();
    await app.skipBackup();

    const { app: restarted } = await startApp({ files });
    for (const a of [app, restarted]) expect(a.backup()).toMatchObject({ state: 'off', ask: false });
  });

  test('a folder without a Backup gets one at once, next to files that are not ours', async () => {
    const folders = new MemoryFolders();
    folders.folders.get('uri:a')!.set('photo.jpg', 'x').set('hodinoid-backup (1).json', 'y');
    const { files, current } = await startWithFolder({ folders });

    expect(current()).toEqual(files.json('hodinoid.json'));
    expect([...folders.folders.get('uri:a')!.keys()]).toEqual(['photo.jpg', 'hodinoid-backup (1).json', CURRENT]);
  });

  test('the install ID is the same after a restart before the first Entry', async () => {
    const { files, folders } = await startWithFolder();
    const { app } = await startApp({ files, folders, ids: 'later' });
    await app.saveEntry(meeting);
    await settle();
    expect(folders.json('uri:a', CURRENT).installId).toBe('id-1');
    expect(await app.pickBackupFolder(FOLDER_A)).toEqual({ ok: true });
  });
});

describe('after every change', () => {
  test('the Backup is a full copy of the data file', async () => {
    const { app, files, current } = await startWithFolder();

    await app.saveEntry(meeting);
    await app.setHourlyRate('2026-12', '650');
    await app.changeSettings({ currency: 'EUR' });
    await settle();

    expect(current()).toEqual(files.json('hodinoid.json'));
    expect(current()).toMatchObject({ settings: { currency: 'EUR' }, months: [{ hourlyRate: '650.00' }] });
  });

  test('the picked folder and the Backup time are never in the data', async () => {
    const { app, files, current } = await startWithFolder();
    await app.saveEntry(meeting);
    await settle();
    for (const data of [files.json('hodinoid.json'), current()]) {
      expect(Object.keys(data)).toEqual(['formatVersion', 'installId', 'writtenAt', 'settings', 'months', 'entries']);
    }
  });

  test('a change that was not stored is not backed up', async () => {
    const { app, files, current } = await startWithFolder();
    files.failing = 'write';
    await app.saveEntry(meeting);
    files.failing = null;
    await settle();
    expect(current().entries).toEqual([]);
  });

  test('rapid changes during a slow Backup are not held up, and the last one gets there', async () => {
    const { app, folders, current } = await startWithFolder();
    const release = folders.hold('uri:a');

    for (const d of ['a', 'b', 'c']) expect((await app.saveEntry(entry(d))).ok).toBe(true);
    expect(app.month('2026-12').totalMinutes).toBe(270);
    release();
    await settle();

    expect(descriptions(current())).toEqual(['a', 'b', 'c']);
  });

  test('a change lost between the app’s own file and the Backup is backed up on the next start', async () => {
    const { app, files, folders, current } = await startWithFolder();
    folders.hold('uri:a');
    await app.saveEntry(meeting);
    await settle();

    const other = new MemoryFolders();
    other.folders.get('uri:a')!.set(CURRENT, '{"form');
    await startApp({ files, folders: other });
    await settle();
    expect(descriptions(other.json('uri:a', CURRENT))).toEqual(['meeting']);
    expect(current().entries).toEqual([]);
  });
});

describe('the previous Backup', () => {
  test('gets the data as it was before the first change of a day', async () => {
    const { app, clock, previous } = await startWithFolder();
    await app.saveEntry(entry('monday'));
    await app.saveEntry(entry('monday 2'));
    await settle();
    expect(descriptions(previous())).toEqual([]);

    clock.now = NEXT_DAY;
    await settle();
    expect(descriptions(previous())).toEqual([]);
    await app.saveEntry(entry('tuesday'));
    await app.saveEntry(entry('tuesday 2'));
    await settle();
    expect(descriptions(previous())).toEqual(['monday', 'monday 2']);
  });

  test('a day starts at local midnight', async () => {
    const { app, clock, previous } = await startWithFolder();
    clock.now = new Date(2026, 11, 28, 23, 59, 59);
    await app.saveEntry(entry('before'));
    clock.now = new Date(2026, 11, 29, 0, 0, 0);
    await app.saveEntry(entry('after'));
    await settle();
    expect(descriptions(previous())).toEqual(['before']);
  });

  test('app starts during the day change nothing about it', async () => {
    const { app, files, folders, clock, previous } = await startWithFolder();
    await app.saveEntry(entry('monday'));
    clock.now = NEXT_DAY;
    await app.saveEntry(entry('tuesday'));
    await settle();

    for (const d of ['tuesday 2', 'tuesday 3']) {
      const { app: restarted } = await startApp({ files, folders, now: NEXT_DAY });
      await restarted.saveEntry(entry(d));
      await settle();
    }
    expect(descriptions(previous())).toEqual(['monday']);
    expect(folders.log.filter((line) => line.endsWith(PREVIOUS))).toHaveLength(2);
  });

  test('is written before the Backup; when it fails the Backup is left as it was', async () => {
    const { app, folders, clock, current, previous } = await startWithFolder();
    await app.saveEntry(entry('monday'));
    await settle();
    clock.now = NEXT_DAY;
    folders.failing.add(PREVIOUS);

    expect((await app.saveEntry(entry('tuesday'))).ok).toBe(true);
    await settle();
    expect(app.backup().state).toBe('failed');
    expect(descriptions(current())).toEqual(['monday']);

    folders.failing.clear();
    await app.saveEntry(entry('tuesday 2'));
    await settle();
    expect(app.backup().state).toBe('on');
    expect(descriptions(previous())).toEqual(['monday']);
    expect(descriptions(current())).toEqual(['monday', 'tuesday', 'tuesday 2']);
  });

  test('a failed copy is made up for after a restart, still from before the first change', async () => {
    const { app, files, folders, clock, previous } = await startWithFolder();
    await app.saveEntry(entry('monday'));
    await settle();
    clock.now = NEXT_DAY;
    folders.failing.add(PREVIOUS);
    await app.saveEntry(entry('tuesday'));
    await settle();

    folders.failing.clear();
    await startApp({ files, folders, now: NEXT_DAY });
    await settle();
    expect(descriptions(previous())).toEqual(['monday']);
  });

  test('a first change that could not be stored does not use up the day', async () => {
    const { app, files, clock, previous } = await startWithFolder();
    await app.saveEntry(entry('monday'));
    clock.now = NEXT_DAY;
    files.failingName = 'hodinoid.json';
    expect((await app.saveEntry(entry('lost'))).ok).toBe(false);
    files.failingName = null;
    await app.saveEntry(entry('tuesday'));
    await settle();
    expect(descriptions(previous())).toEqual(['monday']);
  });

  test('when its private copy can’t be stored, the change and the Backup still go through', async () => {
    const { app, files, clock, current, previous } = await startWithFolder();
    await app.saveEntry(entry('monday'));
    clock.now = NEXT_DAY;
    files.failingName = 'day-start.json';
    expect((await app.saveEntry(entry('tuesday'))).ok).toBe(true);
    await settle();
    expect(descriptions(previous())).toEqual(['monday']);
    expect(descriptions(current())).toEqual(['monday', 'tuesday']);
  });
});

describe('a failed Backup', () => {
  test('keeps the change and stays reported, also after a restart, until a write succeeds', async () => {
    const { app, files, folders, clock, current } = await startWithFolder();
    clock.now = new Date(2026, 11, 28, 19, 0);
    folders.failing.add(CURRENT);

    expect((await app.saveEntry(entry('first'))).ok).toBe(true);
    await settle();
    const failed = { state: 'failed', ask: false, folder: 'Documents/A', lastBackup: '2026-12-28T17:20:00Z' };
    expect(app.backup()).toEqual(failed);
    expect(app.month('2026-12').totalMinutes).toBe(90);

    const { app: restarted } = await startApp({ files, folders });
    expect(restarted.backup()).toEqual(failed);
    await settle();
    expect(restarted.backup()).toEqual(failed);

    folders.failing.clear();
    await restarted.saveEntry(entry('second'));
    await settle();
    expect(restarted.backup().state).toBe('on');
    expect(descriptions(current())).toEqual(['first', 'second']);
  });

  test('is retried on app start and by "Try again"', async () => {
    const { app, files, folders, current } = await startWithFolder();
    folders.failing.add(CURRENT);
    await app.saveEntry(meeting);
    await app.retryBackup();
    expect(app.backup().state).toBe('failed');

    folders.failing.clear();
    await app.retryBackup();
    expect(app.backup().state).toBe('on');
    expect(descriptions(current())).toEqual(['meeting']);

    folders.failing.add(CURRENT);
    await app.saveEntry(meeting);
    await settle();
    folders.failing.clear();
    const { app: restarted } = await startApp({ files, folders });
    await settle();
    expect(restarted.backup().state).toBe('on');
  });

  test('a folder that vanished is noticed and never recreated; the data stays', async () => {
    const { app, files, folders } = await startWithFolder();
    folders.folders.delete('uri:a');
    await app.saveEntry(meeting);
    await settle();

    expect(app.backup().state).toBe('failed');
    expect(folders.folders.has('uri:a')).toBe(false);
    expect(files.json('hodinoid.json').entries).toHaveLength(1);
  });

  test('subscribers hear when it fails and when it recovers', async () => {
    const { app, folders } = await startWithFolder();
    const heard: string[] = [];
    app.subscribe(() => heard.push(app.backup().state));
    folders.failing.add(CURRENT);
    await app.saveEntry(meeting);
    await settle();
    expect(heard.at(-1)).toBe('failed');
    folders.failing.clear();
    await app.retryBackup();
    expect(heard.at(-1)).toBe('on');
  });

  test('routine writes overwrite a damaged file in the app’s own folder', async () => {
    const { app, folders, current } = await startWithFolder();
    folders.folders.get('uri:a')!.set(CURRENT, '{"half');
    await app.saveEntry(meeting);
    await settle();
    expect(descriptions(current())).toEqual(['meeting']);
  });
});

describe('picking a folder that holds a Backup', () => {
  const REFUSED = { ok: false, reason: 'holdsBackup' };

  /** Picks folder B with these files, expects it left alone, and returns the result */
  async function pickB(contents: Record<string, string>, { empty = false, unreadable = '' } = {}) {
    const { app, folders } = await startWithFolder();
    if (!empty) await app.saveEntry(meeting);
    await settle();
    folders.folders.set('uri:b', new Map(Object.entries(contents)));
    if (unreadable) folders.unreadable.add(unreadable);

    const result = await app.pickBackupFolder(FOLDER_B);
    if (!result.ok) {
      await app.saveEntry(meeting);
      await settle();
      expect(Object.fromEntries(folders.folders.get('uri:b')!)).toEqual(contents);
      expect(app.backup()).toMatchObject({ state: 'on', folder: 'Documents/A' });
    }
    await settle();
    return { result, folders };
  }

  test.each([
    ['another install’s Backup', { [CURRENT]: backupOf('other') }],
    ['only another install’s previous Backup', { [PREVIOUS]: backupOf('other') }],
    ['an empty Backup of another install', { [CURRENT]: backupOf('other', []) }],
    ['a damaged Backup', { [CURRENT]: '{"formatVersion":2,"ent' }],
    ['a zero-length Backup', { [CURRENT]: '' }],
    ['JSON that is no Backup', { [CURRENT]: '[]' }],
    ['a damaged Backup next to a good previous one', { [CURRENT]: '{', [PREVIOUS]: backupOf('id-1') }],
    ['a Backup from a newer app', { [CURRENT]: backupOf('id-1').replace('"formatVersion":2', '"formatVersion":3') }],
    ['a previous Backup from a newer app', { [CURRENT]: backupOf('id-1'), [PREVIOUS]: '{"formatVersion":3}' }],
  ])('%s is refused and left unchanged', async (_, contents) => {
    expect((await pickB(contents)).result).toMatchObject(REFUSED);
  });

  test('a Backup that can’t be read counts as a Backup', async () => {
    const { result } = await pickB({ [PREVIOUS]: backupOf('id-1') }, { unreadable: PREVIOUS });
    expect(result).toMatchObject(REFUSED);
  });

  test('this install’s Backup carries on without a question', async () => {
    const { result, folders } = await pickB({ [CURRENT]: backupOf('id-1') });
    expect(result).toEqual({ ok: true });
    expect(descriptions(folders.json('uri:b', CURRENT))).toEqual(['meeting']);
  });

  test('with another install’s data kept as the previous Backup it carries on too', async () => {
    const { result } = await pickB({ [CURRENT]: backupOf('id-1'), [PREVIOUS]: backupOf('other') });
    expect(result).toEqual({ ok: true });
  });

  test.each([
    ['another install’s', backupOf('other')],
    ['this install’s', backupOf('id-1')],
    ['a damaged', '{'],
  ])('while the app is empty %s Backup is refused', async (_, backup) => {
    expect((await pickB({ [CURRENT]: backup }, { empty: true })).result).toMatchObject(REFUSED);
    expect((await pickB({ [PREVIOUS]: backup }, { empty: true })).result).toMatchObject(REFUSED);
  });

  test('on first run it is refused, nothing is stored and the question stays', async () => {
    const folders = new MemoryFolders();
    folders.folders.get('uri:a')!.set(CURRENT, backupOf('other'));
    const { app, files } = await startApp({ folders });

    expect(await app.pickBackupFolder(FOLDER_A)).toMatchObject(REFUSED);
    await settle();
    expect(app.backup()).toMatchObject({ state: 'off', ask: true, folder: null });
    expect(folders.folders.get('uri:a')!.get(CURRENT)).toBe(backupOf('other'));
    expect(files.contents.size).toBe(0);
  });

  test('the folder in use can be picked again, even empty or after a write that failed halfway', async () => {
    const { app, folders, current } = await startWithFolder();
    expect(await app.pickBackupFolder(FOLDER_A)).toEqual({ ok: true });
    await settle();
    folders.failing.add(CURRENT);
    await app.saveEntry(meeting);
    await settle();
    expect(() => current()).toThrow();

    folders.failing.clear();
    expect(await app.pickBackupFolder(FOLDER_A)).toEqual({ ok: true });
    await settle();
    expect(app.backup().state).toBe('on');
    expect(descriptions(current())).toEqual(['meeting']);
  });
});

describe('changing the folder', () => {
  test('a folder that can’t be listed is refused and the old one stays', async () => {
    const { app, folders } = await startWithFolder();
    folders.folders.delete('uri:b');
    expect(await app.pickBackupFolder(FOLDER_B)).toEqual({ ok: false, reason: 'unreachable' });
    expect(app.backup()).toMatchObject({ state: 'on', folder: 'Documents/A' });
  });

  test('another folder ends the failure and gets the missed previous Backup too', async () => {
    const { app, folders, clock } = await startWithFolder();
    await app.saveEntry(entry('monday'));
    await settle();
    clock.now = NEXT_DAY;
    folders.folders.delete('uri:a');
    await app.saveEntry(entry('tuesday'));
    await settle();

    expect(await app.pickBackupFolder(FOLDER_B)).toEqual({ ok: true });
    await settle();
    expect(app.backup()).toEqual({
      state: 'on', ask: false, folder: 'Documents/B', lastBackup: '2026-12-29T08:00:00Z',
    });
    expect(descriptions(folders.json('uri:b', PREVIOUS))).toEqual(['monday']);
    expect(descriptions(folders.json('uri:b', CURRENT))).toEqual(['monday', 'tuesday']);
  });

  test('a new folder that fails its first write has no last Backup to show', async () => {
    const { app, folders } = await startWithFolder();
    folders.failing.add(CURRENT);
    await app.pickBackupFolder(FOLDER_B);
    await settle();
    expect(app.backup()).toEqual({ state: 'failed', ask: false, folder: 'Documents/B', lastBackup: null });
  });

  test('a folder is on only once a write into it succeeded, also after a restart', async () => {
    const { app, files, folders } = await startApp();
    const release = folders.hold('uri:a');
    await app.pickBackupFolder(FOLDER_A);
    await settle();
    const pending = { state: 'pending', ask: false, folder: 'Documents/A', lastBackup: null };
    expect(app.backup()).toEqual(pending);
    const { app: restarted } = await startApp({ files, folders });
    expect(restarted.backup()).toEqual(pending);
    release();
    await settle();
    expect(app.backup().state).toBe('on');
  });

  test('a failure stays reported until a write into the new folder succeeds', async () => {
    const { app, folders } = await startWithFolder();
    folders.folders.delete('uri:a');
    await app.saveEntry(meeting);
    await settle();
    const release = folders.hold('uri:b');
    await app.pickBackupFolder(FOLDER_B);
    await settle();
    expect(app.backup()).toEqual({ state: 'failed', ask: false, folder: 'Documents/B', lastBackup: null });
    release();
    await settle();
    expect(app.backup().state).toBe('on');
  });

  test('a write still stuck in the old folder neither holds up nor reports on the new one', async () => {
    const { app, folders } = await startWithFolder();
    const release = folders.hold('uri:a');
    await app.saveEntry(meeting);
    await settle();

    expect(await app.pickBackupFolder(FOLDER_B)).toEqual({ ok: true });
    await settle();
    expect(app.backup()).toMatchObject({ state: 'on', folder: 'Documents/B' });
    expect(descriptions(folders.json('uri:b', CURRENT))).toEqual(['meeting']);

    folders.failing.add(CURRENT);
    release();
    await settle();
    expect(app.backup().state).toBe('on');
  });

  test('going back to a folder with a stuck write ends with the latest data there', async () => {
    const { app, folders, current } = await startWithFolder();
    const release = folders.hold('uri:a');
    await app.saveEntry(entry('a'));
    await settle();
    await app.pickBackupFolder(FOLDER_B);
    await settle();
    // Its file is half written, so only the folder in use could be picked over it
    folders.folders.get('uri:a')!.set(CURRENT, backupOf('id-1'));
    expect(await app.pickBackupFolder(FOLDER_A)).toEqual({ ok: true });
    await app.saveEntry(entry('b'));
    release();
    await settle();
    expect(descriptions(current())).toEqual(['a', 'b']);
    expect(app.backup()).toMatchObject({ state: 'on', folder: 'Documents/A' });
  });

  test('a folder that could not be remembered is not used', async () => {
    const { app, files, folders } = await startWithFolder();
    files.failingName = 'phone.json';
    expect(await app.pickBackupFolder(FOLDER_B)).toEqual({ ok: false, reason: 'notStored' });
    await settle();
    expect(app.backup().folder).toBe('Documents/A');
    expect(folders.folders.get('uri:b')!.size).toBe(0);
  });
});

test('with the data file gone the folder is not written to before it is picked and checked again', async () => {
  const { app, files, folders, current } = await startWithFolder();
  await app.saveEntry(meeting);
  await settle();
  files.contents.delete('hodinoid.json');

  const { app: restarted } = await startApp({ files, folders, ids: 'new', now: NOW });
  await restarted.saveEntry(entry('new'));
  await settle();
  expect(restarted.backup()).toMatchObject({ state: 'off', folder: null });
  expect(descriptions(current())).toEqual(['meeting']);
});

test('damaged phone settings turn the Backup off visibly', async () => {
  const files = new MemoryFiles();
  files.contents.set('phone.json', '{"entryMode":"duration","backup":{"folder":5}}');
  const { app } = await startApp({ files });
  expect(app.backup().state).toBe('off');
  expect(app.newEntry('2026-12-28').mode).toBe('duration');
});
