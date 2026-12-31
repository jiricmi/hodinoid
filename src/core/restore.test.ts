import { describe, expect, test } from 'vitest';
import type { FolderBackups } from './index';
import { FOLDER_A, FOLDER_B, MemoryFiles, MemoryFolders, NOW, PowerCut, settle, startApp } from './testing';

const CURRENT = 'hodinoid-backup.json';
const PREVIOUS = 'hodinoid-backup-previous.json';
const NEXT_DAY = new Date(2026, 11, 29, 9, 0);

const entry = (description: string) => ({ day: '2026-12-28', description, minutes: 90 });

type Json = { [key: string]: any };

/** A Backup left by another install, with one Entry; `change` spoils or alters it */
function backupOf(description: string, change: (backup: Json) => void = () => {}) {
  const backup: Json = {
    formatVersion: 2,
    installId: 'other',
    writtenAt: '2026-11-03T10:00:00Z',
    settings: { language: 'en', currency: 'EUR', timeStep: 15, timesheetHeader: 'Jane Doe\nLondon' },
    months: [{ month: '2026-11', hourlyRate: '650.00', invoiced: true, expensesAndDeductions: [] }],
    entries: [{ id: `other-${description}`, day: '2026-11-02', description, start: '23:00', end: '01:00' }],
  };
  change(backup);
  return JSON.stringify(backup);
}
/** Gives the only Month of a Backup these Expenses and Deductions */
const withExpenses = (...expensesAndDeductions: Json[]) => (backup: Json) =>
  Object.assign(backup.months[0], { expensesAndDeductions });
const fuel = { id: 'fuel', kind: 'expense', description: 'fuel', amount: '1240.00' };
const advance = { id: 'advance', kind: 'deduction', description: 'advance', amount: '3000.00' };
const emptied = (backup: Json) => Object.assign(backup, { months: [], entries: [] });

const descriptions = (backup: Json | null) => backup && backup.entries.map((e: Json) => e.description);

type Contents = { current?: string; previous?: string };

function folderWith(uri: string, { current, previous }: Contents, folders = new MemoryFolders()) {
  const files = folders.folders.get(uri)!;
  files.clear();
  if (current !== undefined) files.set(CURRENT, current);
  if (previous !== undefined) files.set(PREVIOUS, previous);
  return folders;
}

/** What is in the app and in a folder, by the Entries' Descriptions; `null` without a file */
const inApp = (files: MemoryFiles) => descriptions(files.json('hodinoid.json'));
const inFolder = (folders: MemoryFolders, uri: string) => ({
  current: descriptions(folders.json(uri, CURRENT)),
  previous: descriptions(folders.json(uri, PREVIOUS)),
});

/** An app that has the Entry `mine` and backs up to folder A, and what it finds when picking folder B */
async function pickB(contents: Contents, { empty = false } = {}) {
  const started = await startApp({ folders: folderWith('uri:b', contents) });
  const { app } = started;
  await app.pickBackupFolder(FOLDER_A);
  if (!empty) await app.saveEntry(entry('mine'));
  await settle();
  const picked = await app.pickBackupFolder(FOLDER_B);
  if (picked.ok || picked.reason !== 'holdsBackup') throw new Error('no question asked');
  return { ...started, found: picked.found };
}

/** An app backing up to folder A with `monday` in its previous Backup and `monday`, `tuesday` in it and the current one */
async function twoDays() {
  const started = await startApp();
  await started.app.pickBackupFolder(FOLDER_A);
  await started.app.saveEntry(entry('monday'));
  started.clock.now = NEXT_DAY;
  await started.app.saveEntry(entry('tuesday'));
  await settle();
  return started;
}

async function lookUp(app: Awaited<ReturnType<typeof startApp>>['app']): Promise<FolderBackups> {
  const looked = await app.folderBackups();
  if (!looked.ok) throw new Error(looked.reason);
  return looked.found;
}

describe('picking a folder that holds a Backup', () => {
  test('an empty app shows its date and Entry count and can Restore it', async () => {
    const { app, files, folders, found } = await pickB({ current: backupOf('theirs') }, { empty: true });
    expect(found).toMatchObject({
      folder: FOLDER_B,
      files: [{ file: 'current', state: 'readable', entries: 1, writtenAt: '2026-11-03T10:00:00Z' }],
      app: null,
      blocked: null,
    });

    expect(await app.restore(found, 'current')).toEqual({ ok: true });
    await settle();
    expect(inApp(files)).toEqual(['theirs']);
    expect(inFolder(folders, 'uri:b')).toEqual({ current: ['theirs'], previous: null });
    expect(app.backup()).toMatchObject({ state: 'on', folder: 'Documents/B' });
  });

  test('an app with data shows both sides; Restore keeps its data as the previous Backup', async () => {
    const { app, files, folders, found } = await pickB({ current: backupOf('theirs') });
    expect(found.app).toEqual({ entries: 1, writtenAt: '2026-12-28T17:20:00Z' });
    expect(inFolder(folders, 'uri:b')).toEqual({ current: ['theirs'], previous: null });

    expect(await app.restore(found, 'current')).toEqual({ ok: true });
    await settle();
    expect(inApp(files)).toEqual(['theirs']);
    expect(inFolder(folders, 'uri:b')).toEqual({ current: ['theirs'], previous: ['mine'] });
    expect(inFolder(folders, 'uri:a').current).toEqual(['mine']);
  });

  test('the app’s data can be kept; the folder’s Backup becomes the previous one, letter for letter', async () => {
    const theirs = backupOf('theirs');
    const { app, files, folders, found, clock } = await pickB({ current: theirs, previous: backupOf('older') });

    expect(await app.keepData(found)).toEqual({ ok: true });
    await settle();
    expect(inApp(files)).toEqual(['mine']);
    expect(folders.folders.get('uri:b')!.get(PREVIOUS)).toBe(theirs);
    expect(inFolder(folders, 'uri:b').current).toEqual(['mine']);
    expect(app.backup()).toMatchObject({ state: 'on', folder: 'Documents/B' });

    await app.saveEntry(entry('same day'));
    await settle();
    expect(inFolder(folders, 'uri:b').previous).toEqual(['theirs']);
    clock.now = NEXT_DAY;
    await app.saveEntry(entry('next day'));
    await settle();
    expect(inFolder(folders, 'uri:b').previous).toEqual(['mine', 'same day']);
  });

  test('keeping the app’s data drops a daily copy still waiting from an earlier day', async () => {
    const { app, folders, clock } = await startApp({ folders: folderWith('uri:b', { current: backupOf('theirs') }) });
    await app.saveEntry(entry('monday'));
    clock.now = NEXT_DAY;
    await app.saveEntry(entry('tuesday'));
    clock.now = new Date(2026, 11, 30, 9, 0);
    const picked = await app.pickBackupFolder(FOLDER_B);
    if (picked.ok || picked.reason !== 'holdsBackup') throw new Error('no question asked');
    await app.keepData(picked.found);
    await settle();
    expect(inFolder(folders, 'uri:b')).toEqual({ current: ['monday', 'tuesday'], previous: ['theirs'] });
  });

  test('keeping the app’s data over a damaged current Backup leaves the good previous one', async () => {
    const { app, folders, found } = await pickB({ current: '{"form', previous: backupOf('theirs') });
    expect(await app.keepData(found)).toEqual({ ok: true });
    await settle();
    expect(inFolder(folders, 'uri:b')).toEqual({ current: ['mine'], previous: ['theirs'] });
  });

  test('keeping the app’s data over an empty current Backup leaves the good previous one', async () => {
    const { app, folders, found } = await pickB({ current: backupOf('', emptied), previous: backupOf('theirs') });
    expect(await app.keepData(found)).toEqual({ ok: true });
    await settle();
    expect(inFolder(folders, 'uri:b')).toEqual({ current: ['mine'], previous: ['theirs'] });
  });

  test('an empty app has nothing to keep', async () => {
    const { app, folders, found } = await pickB({ current: backupOf('theirs') }, { empty: true });
    expect(await app.keepData(found)).toMatchObject({ ok: false, reason: 'changed' });
    expect(inFolder(folders, 'uri:b')).toEqual({ current: ['theirs'], previous: null });
  });

  test('an empty app Restores the previous Backup next to a damaged one, and overwrites neither with nothing', async () => {
    const { app, files, folders, found, clock } = await pickB(
      { current: '{"form', previous: backupOf('theirs') },
      { empty: true },
    );
    expect(found.files.map(({ file, state }) => [file, state])).toEqual([
      ['current', 'unreadable'],
      ['previous', 'readable'],
    ]);
    expect(await app.restore(found, 'current')).toMatchObject({ ok: false, reason: 'changed' });
    expect(await app.restore(found, 'previous')).toEqual({ ok: true });
    await app.saveEntry(entry('same day'));
    await settle();
    expect(inFolder(folders, 'uri:b')).toEqual({ current: ['theirs', 'same day'], previous: ['theirs'] });
    clock.now = NEXT_DAY;
    await app.saveEntry(entry('next day'));
    await settle();
    expect(inApp(files)).toEqual(['theirs', 'same day', 'next day']);
    expect(inFolder(folders, 'uri:b').previous).toEqual(['theirs', 'same day']);
  });

  test('on first run Restore answers the question for a folder', async () => {
    const folders = folderWith('uri:a', { current: backupOf('theirs') });
    const { app, files } = await startApp({ folders });
    const picked = await app.pickBackupFolder(FOLDER_A);
    if (picked.ok || picked.reason !== 'holdsBackup') throw new Error('no question asked');
    expect(files.contents.size).toBe(0);
    await app.restore(picked.found, 'current');
    await settle();
    const { app: restarted } = await startApp({ files, folders, ids: 'later' });
    expect(restarted.backup()).toMatchObject({ state: 'on', ask: false, folder: 'Documents/A' });
    expect(files.json('hodinoid.json').installId).toBe('id-1');
    // It is this install's own Backup now
    expect(await restarted.pickBackupFolder(FOLDER_A)).toEqual({ ok: true });
  });

  test.each([
    ['both unreadable', { current: '{"form', previous: '' }, 'unreadable'],
    ['the only one unreadable', { previous: 'x' }, 'unreadable'],
    ['the current one from a newer app', { current: '{"formatVersion":3}', previous: backupOf('theirs') }, 'newer'],
    ['the previous one from a newer app', { current: backupOf('theirs'), previous: '{"formatVersion":3}' }, 'newer'],
  ])('with %s only another folder is left and nothing is overwritten', async (_, contents, blocked) => {
    for (const empty of [true, false]) {
      const { app, folders, found } = await pickB(contents, { empty });
      expect(found.blocked).toBe(blocked);
      for (const attempt of [app.restore(found, 'current'), app.restore(found, 'previous'), app.keepData(found)]) {
        expect(await attempt).toMatchObject({ ok: false, reason: 'changed' });
      }
      await settle();
      expect(folders.folders).toEqual(folderWith('uri:b', contents).folders.set('uri:a', folders.folders.get('uri:a')!));
      expect(app.backup().folder).toBe('Documents/A');
    }
  });
});

describe('Restore from the folder in use', () => {
  test('offers both files with their date and Entry count', async () => {
    const { app } = await twoDays();
    expect(await lookUp(app)).toMatchObject({
      files: [
        { file: 'current', entries: 2, writtenAt: '2026-12-29T08:00:00Z' },
        { file: 'previous', entries: 1, writtenAt: '2026-12-28T17:20:00Z' },
      ],
      app: { entries: 2 },
      blocked: null,
    });
  });

  test('of the previous Backup swaps the two, so doing it again undoes it', async () => {
    const { app, files, folders } = await twoDays();
    expect(await app.restore(await lookUp(app), 'previous')).toEqual({ ok: true });
    await settle();
    expect(inApp(files)).toEqual(['monday']);
    expect(inFolder(folders, 'uri:a')).toEqual({ current: ['monday'], previous: ['monday', 'tuesday'] });

    expect(await app.restore(await lookUp(app), 'previous')).toEqual({ ok: true });
    await settle();
    expect(inApp(files)).toEqual(['monday', 'tuesday']);
    expect(inFolder(folders, 'uri:a')).toEqual({ current: ['monday', 'tuesday'], previous: ['monday'] });
  });

  test('skips that day’s copy, also after a restart, and makes the next day’s', async () => {
    const { app, files, folders, clock } = await twoDays();
    clock.now = new Date(2026, 11, 30, 9, 0);
    await app.restore(await lookUp(app), 'previous');
    const { app: restarted } = await startApp({ files, folders, now: clock.now, ids: 'later' });
    await restarted.saveEntry(entry('same day'));
    await settle();
    expect(inFolder(folders, 'uri:a').previous).toEqual(['monday', 'tuesday']);

    const { app: nextDay } = await startApp({ files, folders, now: new Date(2026, 11, 31, 9, 0), ids: 'last' });
    await nextDay.saveEntry(entry('next day'));
    await settle();
    expect(inFolder(folders, 'uri:a').previous).toEqual(['monday', 'same day']);
  });

  test('replaces everything, Settings too, but keeps the install ID', async () => {
    const theirs = backupOf('theirs');
    const { app, files, folders, found } = await pickB({ current: theirs });
    await app.setHourlyRate('2026-12', '900');
    expect(app.restores()).toBe(0);
    await app.restore(found, 'current');
    await settle();

    const restored = { ...JSON.parse(theirs), installId: 'id-1', writtenAt: '2026-12-28T17:20:00Z' };
    expect(files.json('hodinoid.json')).toEqual(restored);
    expect(folders.json('uri:b', CURRENT)).toEqual(restored);
    expect(app.settings()).toEqual(restored.settings);
    expect(app.monthList()).toEqual([{ month: '2026-11', totalMinutes: 120, amount: '1300.00', invoiced: true }]);
    expect(app.month('2026-12')).toMatchObject({ opened: false, initialDay: '2026-12-28', days: [] });
    expect(app.restores()).toBe(1);
  });

  test('brings Expenses and Deductions back in the same order', async () => {
    const parking = { ...fuel, id: 'parking', description: 'parking' };
    const listed = [parking, advance, { ...fuel, note: 'not in the format' }];
    const { app, files, folders, found } = await pickB({ current: backupOf('theirs', withExpenses(...listed)) });
    expect(await app.restore(found, 'current')).toEqual({ ok: true });
    await settle();
    for (const data of [files.json('hodinoid.json'), folders.json('uri:b', CURRENT)]) {
      expect(data.months[0].expensesAndDeductions).toEqual([parking, advance, fuel]);
    }
  });

  test('keeps the spaces around a Description, and an edit that changes nothing still does not ask', async () => {
    const spaced = { ...fuel, description: ' fuel ' };
    const { app, found } = await pickB({ current: backupOf('theirs', withExpenses(spaced)) });
    expect(await app.restore(found, 'current')).toEqual({ ok: true });
    expect(app.month('2026-11')).toMatchObject({ invoiced: true, expensesAndDeductions: [spaced] });

    const affected = (changed: object) =>
      app.invoicedAffected({ month: '2026-11', expenseOrDeduction: { ...spaced, kind: 'expense', ...changed }, id: 'fuel' });
    expect(affected({})).toEqual([]);
    expect(affected({ amount: '1240' })).toEqual([]);
    expect(affected({ amount: '5' })).toEqual(['2026-11']);
  });

  test('a damaged current file is reported, the previous one still works', async () => {
    const { app, files, folders } = await twoDays();
    folders.folders.get('uri:a')!.set(CURRENT, '{"formatVersion":2,"entr');
    const found = await lookUp(app);
    expect(found.files.map(({ state }) => state)).toEqual(['unreadable', 'readable']);
    expect(await app.restore(found, 'previous')).toEqual({ ok: true });
    await settle();
    expect(inApp(files)).toEqual(['monday']);
    expect(inFolder(folders, 'uri:a')).toEqual({ current: ['monday'], previous: ['monday', 'tuesday'] });
  });

  test('waits for a running Backup instead of finding it half written', async () => {
    const { app, folders } = await twoDays();
    const release = folders.hold('uri:a');
    await app.saveEntry(entry('third'));
    const looking = lookUp(app);
    await settle();
    release();
    expect((await looking).files[0]).toMatchObject({ state: 'readable', entries: 3 });
  });

  test('a vanished folder is reported', async () => {
    const { app, files, folders } = await twoDays();
    const found = await lookUp(app);
    folders.folders.delete('uri:a');
    expect(await app.folderBackups()).toEqual({ ok: false, reason: 'unreachable' });
    expect(await app.restore(found, 'previous')).toEqual({ ok: false, reason: 'unreachable' });
    expect(inApp(files)).toEqual(['monday', 'tuesday']);
  });
});

describe('what Restoring the previous Backup would lose for good', () => {
  const losses = (found: FolderBackups) => found.files.map((file) => file.state === 'readable' && file.loses);
  const theirs = { entries: 1, writtenAt: '2026-11-03T10:00:00Z' };

  test('an empty app: the current Backup, which gets overwritten', async () => {
    const { found } = await pickB({ current: backupOf('theirs'), previous: backupOf('older') }, { empty: true });
    expect(losses(found)).toEqual([null, theirs]);
  });

  test('an app with other data: the same, as only the app’s data is kept', async () => {
    const { found } = await pickB({ current: backupOf('theirs'), previous: backupOf('older') });
    expect(losses(found)).toEqual([null, theirs]);
  });

  test('nothing when the app’s own data equals the current Backup, or is ahead of it', async () => {
    const { app, folders } = await twoDays();
    expect(losses(await lookUp(app))).toEqual([null, null]);
    folders.failing.add(CURRENT);
    const old = folders.folders.get('uri:a')!.get(CURRENT)!;
    await app.saveEntry(entry('wednesday'));
    await settle();
    folders.folders.get('uri:a')!.set(CURRENT, old);
    expect(losses(await lookUp(app))).toEqual([null, null]);
  });

  test('nothing when the two files hold the same, or the current one is empty or damaged', async () => {
    const older = backupOf('older');
    for (const current of [older, backupOf('', emptied), '{"form']) {
      const { found } = await pickB({ current, previous: older }, { empty: true });
      expect(losses(found).at(-1)).toBeNull();
    }
  });

  test('a Month’s rate or Invoiced mark counts too', async () => {
    const [first, rated] = ['650.00', '700.00'].map((rate) =>
      backupOf('same', (b) => (b.months[0].hourlyRate = rate)));
    const { found } = await pickB({ current: rated, previous: first }, { empty: true });
    expect(losses(found)).toEqual([null, theirs]);
  });

  test('a single Expense or Deduction counts too, whatever differs in it', async () => {
    for (const [current, previous] of [
      [[fuel, advance], [fuel]],
      [[fuel, advance], [advance]],
      [[fuel], [{ ...fuel, kind: 'deduction' }]],
      [[fuel], [{ ...fuel, description: 'train' }]],
      [[fuel], [{ ...fuel, amount: '1250.00' }]],
    ] as const) {
      const [first, changed] = [previous, current].map((listed) => backupOf('same', withExpenses(...listed)));
      const { found } = await pickB({ current: changed, previous: first }, { empty: true });
      expect(losses(found)).toEqual([null, theirs]);
    }
  });

  test('no Expense or Deduction is lost when the restored Backup has them all', async () => {
    const [previous, current] = [[fuel, advance], [fuel]].map((listed) => backupOf('same', withExpenses(...listed)));
    const { found } = await pickB({ current, previous }, { empty: true });
    expect(losses(found)).toEqual([null, null]);
  });
});

describe('a file that is not a valid Backup is never Restored', () => {
  const first = (backup: Json) => backup.entries[0];
  const spoilt: [string, (backup: Json) => void][] = [
    ['a Day that does not exist', (b) => (first(b).day = '2026-11-31')],
    ['a Day that is no text', (b) => (first(b).day = 20261102)],
    ['an Entry without its Month', (b) => (first(b).day = '2026-10-02')],
    ['duplicate Entry ids', (b) => b.entries.push({ ...first(b), description: 'twin' })],
    ['an Entry without an id', (b) => delete first(b).id],
    ['an empty Description', (b) => (first(b).description = ' ')],
    ['a too long Description', (b) => (first(b).description = 'x'.repeat(101))],
    ['a time that does not exist', (b) => (first(b).end = '24:00')],
    ['an end equal to the start', (b) => (first(b).end = '23:00')],
    ['a start alone', (b) => delete first(b).end],
    ['both a Time Range and a Duration', (b) => (first(b).minutes = 120)],
    ['neither', (b) => { delete first(b).start; delete first(b).end; }],
    ['a Duration of no whole minutes', (b) => (b.entries[0] = { id: 'x', day: '2026-11-02', description: 'x', minutes: 1.5 })],
    ['a Duration of a day', (b) => (b.entries[0] = { id: 'x', day: '2026-11-02', description: 'x', minutes: 1440 })],
    ['an Entry that is nothing', (b) => b.entries.push(null)],
    ['a Month that does not exist', (b) => b.months.push({ ...b.months[0], month: '2026-13' })],
    ['a Month twice', (b) => b.months.push({ ...b.months[0] })],
    ['a rate that is a number', (b) => (b.months[0].hourlyRate = 650)],
    ['a rate of zero', (b) => (b.months[0].hourlyRate = '0.00')],
    ['a rate not in full', (b) => (b.months[0].hourlyRate = '650')],
    ['a negative rate', (b) => (b.months[0].hourlyRate = '-1.00')],
    ['no rate at all', (b) => delete b.months[0].hourlyRate],
    ['an Invoiced mark that is text', (b) => (b.months[0].invoiced = 'no')],
    ['no list of Expenses and Deductions', (b) => delete b.months[0].expensesAndDeductions],
    ['an Expense that is nothing', (b) => b.months[0].expensesAndDeductions.push(null)],
    ['an unknown kind', withExpenses({ ...fuel, kind: 'discount' })],
    ['an Expense without an id', withExpenses({ ...fuel, id: undefined })],
    ['an Expense without a Description', withExpenses({ ...fuel, description: ' ' })],
    ['an Expense’s Description that is no text', withExpenses({ ...fuel, description: 5 })],
    ['an Expense’s too long Description', withExpenses({ ...fuel, description: 'x'.repeat(101) })],
    ['an amount that is a number', withExpenses({ ...fuel, amount: 1240 })],
    ['an amount of zero', withExpenses({ ...fuel, amount: '0.00' })],
    ['a negative amount', withExpenses({ ...advance, amount: '-3000.00' })],
    ['an amount not in full', withExpenses({ ...fuel, amount: '1240' })],
    ['no amount', withExpenses({ ...fuel, amount: null })],
    ['an id used twice in a Month', withExpenses(fuel, { ...advance, id: 'fuel' })],
    ['an id used in two Months', (b) => {
      b.months.push({ ...b.months[0], month: '2026-12', expensesAndDeductions: [fuel] });
      withExpenses(fuel)(b);
    }],
    ['an id shared with an Entry', (b) => withExpenses({ ...fuel, id: first(b).id })(b)],
    ['no Settings', (b) => delete b.settings],
    ['an unknown Language', (b) => (b.settings.language = 'de')],
    ['an unknown Currency', (b) => (b.settings.currency = 'GBP')],
    ['an unknown time step', (b) => (b.settings.timeStep = 10)],
    ['a header of 3 lines', (b) => (b.settings.timesheetHeader = 'a\nb\nc')],
    ['no install ID', (b) => delete b.installId],
    ['a time of writing that is none', (b) => (b.writtenAt = '2026-13-41T10:00:00Z')],
    ['no Entries', (b) => delete b.entries],
    ['a format version that is text', (b) => (b.formatVersion = '2')],
    ['an unknown older format', (b) => (b.formatVersion = 0)],
  ];
  test.each(spoilt)('%s', async (_, spoil) => {
    const { app, files, found } = await pickB({ current: backupOf('bad', spoil), previous: backupOf('good') });
    expect(found.files.map(({ state }) => state)).toEqual(['unreadable', 'readable']);
    expect(await app.restore(found, 'current')).toMatchObject({ ok: false });
    expect(inApp(files)).toEqual(['mine']);
  });

  test('an Entry on a Day still to come is no damage: the clocks may differ', async () => {
    const { found } = await pickB({
      current: backupOf('ahead', (b) => {
        b.months.push({ month: '2027-01', hourlyRate: null, invoiced: false, expensesAndDeductions: [] });
        b.entries.push({ id: 'x', day: '2027-01-01', description: 'ahead', minutes: 60 });
      }),
    });
    expect(found.files).toMatchObject([{ state: 'readable', entries: 2 }]);
  });
});

describe('when the folder changes between the question and the answer', () => {
  test.each([
    ['restore', (app: any, found: FolderBackups) => app.restore(found, 'current')],
    ['keepData', (app: any, found: FolderBackups) => app.keepData(found)],
  ])('%s does nothing and asks again with what is there now', async (_, answer) => {
    for (const changed of [
      { current: backupOf('newer theirs') },
      { current: '{"form' },
      { current: backupOf('theirs'), previous: '{"formatVersion":3}' },
      {},
    ]) {
      const { app, files, folders, found } = await pickB({ current: backupOf('theirs') });
      folderWith('uri:b', changed, folders);
      const before = new Map(folders.folders.get('uri:b')!);
      const result = await answer(app, found);
      expect(result).toMatchObject({ ok: false, reason: 'changed' });
      expect(result.found.files).toHaveLength(before.size);
      await settle();
      expect(folders.folders.get('uri:b')).toEqual(before);
      expect(inApp(files)).toEqual(['mine']);
    }
  });

  test('a second tap does not Restore twice', async () => {
    const { app, files, folders } = await twoDays();
    const found = await lookUp(app);
    const results = await Promise.all([app.restore(found, 'previous'), app.restore(found, 'previous')]);
    expect(results).toMatchObject([{ ok: true }, { ok: false, reason: 'changed' }]);
    await settle();
    expect(inApp(files)).toEqual(['monday']);
    expect(inFolder(folders, 'uri:a').previous).toEqual(['monday', 'tuesday']);
  });
});

describe('a change made while Restore runs', () => {
  test('before the data is replaced gets into the previous Backup and is not held up', async () => {
    const { app, files, folders } = await twoDays();
    const found = await lookUp(app);
    const release = folders.hold('uri:a');
    const restoring = app.restore(found, 'previous');
    await settle();
    expect((await app.saveEntry(entry('meanwhile'))).ok).toBe(true);
    release();
    expect(await restoring).toEqual({ ok: true });
    await settle();
    expect(inApp(files)).toEqual(['monday']);
    expect(inFolder(folders, 'uri:a')).toEqual({
      current: ['monday'],
      previous: ['monday', 'tuesday', 'meanwhile'],
    });
  });

  test('at any moment is stored in one of the two sides, and never said to be when it is not', async () => {
    for (let ticks = 0; ticks < 60; ticks++) {
      const { app, files, folders } = await twoDays();
      const { id } = app.month('2026-12').days[0]!.entries[1]!;
      const restoring = app.restore(await lookUp(app), 'previous');
      for (let i = 0; i < ticks; i++) await Promise.resolve();
      const [added, edited, rated] = await Promise.all([
        app.saveEntry(entry('added')),
        app.saveEntry(entry('edited'), id),
        app.setHourlyRate('2026-12', '700'),
      ]);
      expect(await restoring).toEqual({ ok: true });
      await settle();
      const kept = [inApp(files), inFolder(folders, 'uri:a').previous];
      expect(added.ok && rated.ok).toBe(true);
      expect(kept.flat()).toContain('added');
      expect(kept.flat().includes('edited')).toBe(edited.ok);
      expect(inFolder(folders, 'uri:a').current).toEqual(inApp(files));
    }
  });
});

/**
 * Breaks each step of the action in turn and then starts the app again. `sides` are the Descriptions
 * only one side has: whatever breaks, each must still be in the app or in the folder afterwards.
 */
async function breakEachStep(
  mode: 'crash' | 'fail' | 'failOn',
  begin: () => Promise<{
    files: MemoryFiles;
    folders: MemoryFolders;
    uri: string;
    act: () => Promise<{ ok: boolean }>;
  }>,
  sides: [app: string[], folder: string[]],
) {
  let broken = 0;
  for (let at = 0; ; at++) {
    const { files, folders, uri, act } = await begin();
    const before = { app: inApp(files), folder: inFolder(folders, uri) };
    const power = new PowerCut(at, mode);
    files.power = folders.power = power;
    let result: { ok: boolean } | null = null;
    void act().then((r) => (result = r));
    await settle();
    await settle();
    const steps = power.steps;
    files.power = folders.power = new PowerCut();
    const label = `${mode} at step ${at}`;
    // What is on disk must be enough right away: the app may never start again
    const good = (text?: string) => {
      try { return descriptions(JSON.parse(text ?? '')); } catch { return null; }
    };
    const own = good(files.contents.get('hodinoid.json'));
    expect([before.app, sides[1]], label).toContainEqual(own);
    if (mode !== 'crash') {
      expect(result, label).not.toBeNull();
      if (!result!.ok) expect(own, label).toEqual(before.app);
      // Where only one step failed, the half-written file is put back at once
      if (!result!.ok && mode === 'fail') expect(inFolder(folders, uri), label).toEqual(before.folder);
    }

    // The next start is the one that puts things right
    const { app } = await startApp({ files, folders, now: NEXT_DAY, ids: `restarted-${at}` });
    await settle();
    const contents = folders.folders.get(uri)!;
    const copies = [inApp(files), good(contents.get(CURRENT)), good(contents.get(PREVIOUS))];
    for (const side of sides) expect(copies, label).toContainEqual(side);
    expect(app.backup().state, label).toBe('on');
    // And nothing left behind undoes it later
    const later = await startApp({ files, folders, now: NEXT_DAY, ids: 'later' });
    await settle();
    expect(inApp(files), label).toEqual(copies[0]);
    expect(good(contents.get(PREVIOUS)), label).toEqual(copies[2]);
    expect((await later.app.saveEntry(entry('usable'))).ok, label).toBe(true);

    if (steps <= at) return broken;
    broken++;
  }
}

describe.each(['crash', 'fail', 'failOn'] as const)('no good copy of either side is lost: %s at any step', (mode) => {
  test.each(['current', 'previous'] as const)('Restore of the %s Backup when picking a folder', async (file) => {
    const begin = async () => {
      const contents = { current: backupOf('theirs'), previous: backupOf('older') };
      const started = await pickB(contents);
      return { ...started, uri: 'uri:b', act: () => started.app.restore(started.found, file) };
    };
    expect(await breakEachStep(mode, begin, [['mine'], [file === 'current' ? 'theirs' : 'older']])).toBeGreaterThan(15);
  });

  test('keeping the app’s data', async () => {
    const begin = async () => {
      const started = await pickB({ current: backupOf('theirs'), previous: backupOf('older') });
      return { ...started, uri: 'uri:b', act: () => started.app.keepData(started.found) };
    };
    expect(await breakEachStep(mode, begin, [['mine'], ['theirs']])).toBeGreaterThan(10);
  });

  test('Restore of the previous Backup of the folder in use, the only copy of it', async () => {
    const begin = async () => {
      const started = await twoDays();
      const found = await lookUp(started.app);
      return { ...started, uri: 'uri:a', act: () => started.app.restore(found, 'previous') };
    };
    expect(await breakEachStep(mode, begin, [['monday', 'tuesday'], ['monday']])).toBeGreaterThan(15);
  });
});

test('a finished Restore is never undone later, whichever step of it failed', async () => {
  for (let at = 0; at < 30; at++) {
    const { app, files, folders } = await twoDays();
    const found = await lookUp(app);
    files.power = folders.power = new PowerCut(at, 'fail');
    const { ok } = await app.restore(found, 'previous');
    await settle();
    files.power = folders.power = new PowerCut();
    // The next start can no longer tell by the app's own file that the Restore got done
    await app.saveEntry(entry('after'));
    await settle();
    await startApp({ files, folders, now: NEXT_DAY, ids: 'later' });
    await settle();
    expect(inFolder(folders, 'uri:a').previous, `step ${at}`).toEqual(ok ? ['monday', 'tuesday'] : ['monday']);
  }
});

test('a previous Backup that could not be put back is, once the folder can be written to again', async () => {
  const { app, files, folders } = await twoDays();
  const found = await lookUp(app);
  folders.failing.add(PREVIOUS);
  expect(await app.restore(found, 'previous')).toEqual({ ok: false, reason: 'notSaved' });
  expect(inApp(files)).toEqual(['monday', 'tuesday']);
  expect(await app.folderBackups()).toEqual({ ok: false, reason: 'unreachable' });
  await app.saveEntry(entry('third'));
  await settle();
  expect(app.backup().state).toBe('failed');

  folders.failing.clear();
  await app.retryBackup();
  expect(app.backup().state).toBe('on');
  expect(inFolder(folders, 'uri:a')).toEqual({ current: ['monday', 'tuesday', 'third'], previous: ['monday'] });
});

test('a Backup that fails after the Restore is reported and made up for', async () => {
  const { app, files, folders, found } = await pickB({ current: backupOf('theirs') });
  folders.failing.add(CURRENT);
  expect(await app.restore(found, 'current')).toEqual({ ok: true });
  await settle();
  expect(app.backup()).toMatchObject({ state: 'failed', folder: 'Documents/B' });
  expect(inApp(files)).toEqual(['theirs']);
  expect(descriptions(folders.json('uri:b', PREVIOUS))).toEqual(['mine']);
  folders.failing.clear();
  await app.retryBackup();
  expect(inFolder(folders, 'uri:b')).toEqual({ current: ['theirs'], previous: ['mine'] });
});

describe('a file in format version 1, without Expenses and Deductions', () => {
  const old = (description: string, spoil = (_: Json) => {}) =>
    backupOf(description, (b) => {
      b.formatVersion = 1;
      b.months.forEach((month: Json) => delete month.expensesAndDeductions);
      spoil(b);
    });
  const converted = { month: '2026-11', hourlyRate: '650.00', invoiced: true, expensesAndDeductions: [] };

  test('is converted on Restore, then validated like any other', async () => {
    const spoilt = old('bad', (b) => (b.entries[0].end = ''));
    const { app, files, found } = await pickB({ current: old('old'), previous: spoilt }, { empty: true });
    expect(found.files.map(({ state }) => state)).toEqual(['readable', 'unreadable']);
    expect(await app.restore(found, 'current')).toEqual({ ok: true });
    expect(files.json('hodinoid.json')).toMatchObject({
      formatVersion: 2, months: [converted], entries: [{ description: 'old' }],
    });
  });

  test('of the app itself is copied aside before it is converted', async () => {
    const files = new MemoryFiles();
    files.contents.set('hodinoid.json', old('old'));
    const { app } = await startApp({ files });
    expect(app.month('2026-11').totalMinutes).toBe(120);
    await app.saveEntry(entry('new'));
    expect(files.json('hodinoid.json')).toMatchObject({
      formatVersion: 2, months: [converted, { month: '2026-12', expensesAndDeductions: [] }],
    });
    await startApp({ files });
    expect(files.contents.get('hodinoid-format-1.json')).toBe(old('old'));
  });

  test('stops the start when it can’t be copied aside, and is left alone', async () => {
    const files = new MemoryFiles();
    files.contents.set('hodinoid.json', old('old'));
    files.failing = 'write';
    await expect(startApp({ files })).rejects.toThrow();
    expect(files.contents.get('hodinoid.json')).toBe(old('old'));
  });

  test('that is the start of the day from before the update becomes the previous Backup and can be Restored', async () => {
    const { files, folders } = await twoDays();
    // As the older app left them: it set the day's start aside but could not back anything up
    files.contents.set('hodinoid.json', old('today'));
    files.contents.set('day-start.json', JSON.stringify({ day: '2026-12-29', data: JSON.parse(old('morning')) }));
    const phone = files.json('phone.json');
    files.contents.set('phone.json', JSON.stringify({ ...phone, backup: { ...phone.backup, previousFrom: null } }));

    const { app } = await startApp({ files, folders, now: NEXT_DAY });
    await settle();
    expect(folders.json('uri:a', PREVIOUS)).toEqual(JSON.parse(old('morning')));
    expect(await app.restore(await lookUp(app), 'previous')).toEqual({ ok: true });
    await settle();
    expect(files.json('hodinoid.json')).toMatchObject({
      formatVersion: 2, months: [converted], entries: [{ description: 'morning' }],
    });
    expect(inFolder(folders, 'uri:a')).toEqual({ current: ['morning'], previous: ['today'] });
  });
});
