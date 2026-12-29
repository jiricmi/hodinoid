import { expect, test } from 'vitest';
import { switchMode, type App, type EntryDraft } from './index';
import { startApp } from './testing';

const meeting = { day: '2026-12-28', description: 'meeting', start: '09:07', end: '10:22' };
const call = { day: '2026-12-28', description: 'call', minutes: 30 };

/** Saves a new Entry, returns its UUID */
async function added(app: App, draft: EntryDraft) {
  const result = await app.saveEntry(draft);
  if (!result.ok) throw new Error(result.reason);
  return result.entry.id;
}

test('every field and the mode of an Entry can be changed, its UUID stays', async () => {
  const { app, files } = await startApp();
  const id = await added(app, meeting);
  await app.saveEntry(call);

  const changed = { day: '2026-12-27', description: 'factory visit', minutes: 45 };
  expect(await app.saveEntry({ ...changed, description: ' factory visit ' }, id)).toEqual({
    ok: true,
    entry: { id, ...changed },
  });

  const { app: restarted } = await startApp({ files });
  for (const a of [app, restarted]) {
    const month = a.month('2026-12');
    expect(month.days.map((d) => [d.day, d.totalMinutes])).toEqual([
      ['2026-12-27', 45],
      ['2026-12-28', 30],
    ]);
    expect(month.days[0]?.entries).toEqual([{ id, ...changed }]);
    expect(month.totalMinutes).toBe(75);
  }

  await app.saveEntry(meeting, id);
  expect(files.json('hodinoid.json').entries[0]).toEqual({ id, ...meeting });
});

test('moving an Entry to a Month not opened yet opens it with the rate of the closest earlier one', async () => {
  const { app } = await startApp();
  await added(app, { ...call, day: '2026-09-01' });
  await app.setHourlyRate('2026-09', '500');
  const id = await added(app, meeting);
  await app.setHourlyRate('2026-12', '650');

  await app.saveEntry({ ...meeting, day: '2026-10-05' }, id);

  expect(app.month('2026-10')).toMatchObject({ opened: true, hourlyRate: '500.00', totalMinutes: 75 });
  // The Month it left stays open
  expect(app.month('2026-12')).toMatchObject({
    opened: true, hourlyRate: '650.00', totalMinutes: 0, amount: '0.00', days: [],
  });
});

test.each(['write', 'rename'] as const)(
  'a change whose %s fails is reported and leaves the Entry and Months as they were',
  async (operation) => {
    const { app, files } = await startApp();
    const id = await added(app, meeting);
    const before = app.month('2026-12');

    files.failing = operation;
    const draft = { ...call, day: '2026-11-05' };
    expect(await app.saveEntry(draft, id)).toEqual({ ok: false, reason: 'notStored' });

    const { app: restarted } = await startApp({ files });
    for (const a of [app, restarted]) {
      expect(a.month('2026-12')).toEqual(before);
      expect(a.month('2026-11').opened).toBe(false);
    }

    files.failing = null;
    expect((await app.saveEntry(draft, id)).ok).toBe(true);
    expect(app.month('2026-11').totalMinutes).toBe(30);
  },
);

test('an invalid change is refused', async () => {
  const { app } = await startApp();
  const id = await added(app, meeting);

  expect(await app.saveEntry({ ...meeting, end: '09:07' }, id)).toMatchObject({
    reason: 'invalid',
    problems: ['endEqualsStart'],
  });
  expect(app.month('2026-12').totalMinutes).toBe(75);
});

test('editing leaves the mode offered for the next new Entry alone', async () => {
  const { app } = await startApp();
  const id = await added(app, call);
  await app.saveEntry(meeting);

  await app.saveEntry({ ...call, description: 'long call' }, id);

  expect(app.newEntry('2026-12-28').mode).toBe('timeRange');
});

test('a deleted Entry is gone for good; its Month stays open with its rate', async () => {
  const { app, files } = await startApp();
  const [first, last] = [await added(app, meeting), await added(app, call)];
  await app.setHourlyRate('2026-12', '650');

  expect(await app.deleteEntry(first)).toEqual({ ok: true });
  expect(app.month('2026-12')).toMatchObject({ totalMinutes: 30, amount: '325.00' });
  expect(app.month('2026-12').days[0]).toMatchObject({ totalMinutes: 30, entries: [{ id: last }] });

  await app.deleteEntry(last);
  const { app: restarted } = await startApp({ files });
  for (const a of [app, restarted]) {
    expect(a.month('2026-12')).toMatchObject({
      opened: true, hourlyRate: '650.00', totalMinutes: 0, amount: '0.00', days: [],
    });
  }
});

test('an Entry whose delete could not be stored stays', async () => {
  const { app, files } = await startApp();
  const id = await added(app, meeting);

  files.failing = 'rename';
  expect(await app.deleteEntry(id)).toEqual({ ok: false, reason: 'notStored' });
  expect(app.month('2026-12').totalMinutes).toBe(75);
});

test('a deleted Entry can be neither changed nor deleted again', async () => {
  const { app } = await startApp();
  const id = await added(app, meeting);
  await app.deleteEntry(id);

  expect(await app.saveEntry({ ...call, day: '2026-11-05' }, id)).toEqual({ ok: false, reason: 'entryNotFound' });
  expect(await app.deleteEntry(id)).toEqual({ ok: false, reason: 'entryNotFound' });
  expect(app.month('2026-11').opened).toBe(false);
});

test('the form opens with the Entry as stored, off the time step too', async () => {
  const { app } = await startApp();
  const range = await added(app, meeting);
  const duration = await added(app, { ...call, minutes: 37 });

  expect(app.editEntry(range)).toEqual({
    day: '2026-12-28', description: 'meeting', mode: 'timeRange', start: '09:07', end: '10:22', minutes: 75,
  });
  // The times on offer start where the Day's last Time Range ends and keep the Duration
  expect(app.editEntry(duration)).toEqual({
    day: '2026-12-28', description: 'call', mode: 'duration', start: '10:22', end: '10:59', minutes: 37,
  });
  expect(app.editEntry('unknown')).toBeNull();
});

test('switching the mode of an edited Entry keeps its Duration', async () => {
  const range = { mode: 'timeRange', start: '22:07', end: '00:20', minutes: 60 } as const;

  const duration = switchMode(range, 'duration');
  expect(duration).toEqual({ ...range, mode: 'duration', minutes: 133 });
  expect(switchMode(duration, 'timeRange')).toEqual({ ...range, minutes: 133 });
  expect(switchMode({ ...duration, minutes: 193 }, 'timeRange')).toMatchObject({ start: '22:07', end: '01:20' });

  // Values without a counterpart leave the other mode as it was
  expect(switchMode({ ...range, end: '22:07' }, 'duration').minutes).toBe(60);
  expect(switchMode({ ...duration, minutes: 0 }, 'timeRange').end).toBe('00:20');
  expect(switchMode(range, 'timeRange')).toEqual(range);
});
