import { expect, test } from 'vitest';
import { MemoryFiles, startApp } from './testing';

const meeting = { day: '2026-12-28', description: 'meeting', minutes: 90 };

test('the data file has the documented format', async () => {
  const { app, files } = await startApp();
  await app.saveEntry(meeting);

  expect(files.json('hodinoid.json')).toEqual({
    formatVersion: 2,
    installId: 'id-1',
    writtenAt: '2026-12-28T17:20:00Z',
    settings: { language: 'cs', currency: 'CZK', timeStep: 5, timesheetHeader: '' },
    months: [{ month: '2026-12', hourlyRate: null, invoiced: false, expensesAndDeductions: [] }],
    entries: [{ id: 'id-2', ...meeting }],
  });
});

test('the data is written to a temporary file, then renamed over the old one', async () => {
  const { app, files } = await startApp();
  await app.saveEntry(meeting);

  expect(files.log.filter((line) => line.includes('hodinoid.json'))).toEqual([
    'write hodinoid.json.tmp',
    'rename hodinoid.json.tmp hodinoid.json',
  ]);
});

test.each(['write', 'rename'] as const)(
  'when the %s fails the Entry is reported as not stored and never shown',
  async (operation) => {
    const { app, files } = await startApp();
    await app.saveEntry(meeting);

    files.failing = operation;
    const result = await app.saveEntry({ ...meeting, description: 'lost' });

    expect(result).toEqual({ ok: false, reason: 'notStored' });
    const { app: restarted } = await startApp({ files });
    for (const a of [app, restarted]) {
      expect(a.month('2026-12').days[0]?.entries.map((e) => e.description)).toEqual(['meeting']);
    }

    files.failing = null;
    expect((await app.saveEntry({ ...meeting, description: 'again' })).ok).toBe(true);
    expect(app.month('2026-12').totalMinutes).toBe(180);
  },
);

test('Entries saved at the same time are all kept', async () => {
  const { app, files } = await startApp();
  await Promise.all([app.saveEntry(meeting), app.saveEntry(meeting)]);

  expect(app.month('2026-12').totalMinutes).toBe(180);
  expect(files.json('hodinoid.json').entries).toHaveLength(2);
});

test.each([
  ['damaged', '{"formatVersion": 2, "ent'],
  ['from a newer app', '{"formatVersion": 3}'],
])('a data file that is %s stops the start and is left alone', async (_, text) => {
  const files = new MemoryFiles();
  files.contents.set('hodinoid.json', text);

  await expect(startApp({ files })).rejects.toThrow();
  expect(files.contents.get('hodinoid.json')).toBe(text);
});

test('subscribers hear about stored changes only', async () => {
  const { app, files } = await startApp();
  let calls = 0;
  const unsubscribe = app.subscribe(() => calls++);
  const before = app.revision();

  files.failing = 'write';
  await app.saveEntry(meeting);
  expect([calls, app.revision()]).toEqual([0, before]);

  files.failing = null;
  await app.saveEntry(meeting);
  expect(calls).toBe(1);
  expect(app.revision()).not.toBe(before);

  unsubscribe();
  await app.saveEntry(meeting);
  expect(calls).toBe(1);
});
