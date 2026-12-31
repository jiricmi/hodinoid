import { expect, test } from 'vitest';
import type { App, EntryDraft } from './index';
import { startApp } from './testing';

const meeting = (day: string, minutes = 60) => ({ day, description: 'meeting', minutes });

/** Saves a new Entry, returns its UUID */
async function added(app: App, draft: EntryDraft) {
  const result = await app.saveEntry(draft);
  if (!result.ok) throw new Error(result.reason);
  return result.entry.id;
}

test('a Month can be marked Invoiced and back; other Months keep theirs', async () => {
  const { app, files } = await startApp();
  await added(app, meeting('2026-11-05'));
  await added(app, meeting('2026-12-05'));
  expect(app.month('2026-11').invoiced).toBe(false);

  expect(await app.setInvoiced('2026-11', true)).toEqual({ ok: true });

  const { app: restarted } = await startApp({ files });
  for (const a of [app, restarted]) {
    expect(a.month('2026-11').invoiced).toBe(true);
    expect(a.month('2026-12').invoiced).toBe(false);
  }

  await app.setInvoiced('2026-11', false);
  expect(app.month('2026-11').invoiced).toBe(false);
});

test('a Month not opened yet can not be marked', async () => {
  const { app, files } = await startApp();

  expect(await app.setInvoiced('2026-12', true)).toEqual({ ok: false, reason: 'monthNotOpened' });
  expect(app.month('2026-12')).toMatchObject({ opened: false, invoiced: false });
  expect(files.log).toEqual([]);
});

test('a mark that could not be stored is not shown', async () => {
  const { app, files } = await startApp();
  await added(app, meeting('2026-12-05'));
  files.failing = 'write';

  expect(await app.setInvoiced('2026-12', true)).toEqual({ ok: false, reason: 'notStored' });
  expect(app.month('2026-12').invoiced).toBe(false);
});

/** One Entry in each of October to December; October and November are Invoiced */
async function startInvoiced() {
  const { app } = await startApp();
  const october = await added(app, meeting('2026-10-05'));
  const november = await added(app, meeting('2026-11-05'));
  const december = await added(app, meeting('2026-12-05'));
  await app.setHourlyRate('2026-11', '650');
  await app.setInvoiced('2026-10', true);
  await app.setInvoiced('2026-11', true);
  return { app, october, november, december };
}

test('adding an Entry to an Invoiced Month asks first', async () => {
  const { app } = await startInvoiced();
  expect(app.invoicedAffected({ save: meeting('2026-11-30') })).toEqual(['2026-11']);
  expect(app.invoicedAffected({ save: meeting('2026-12-01') })).toEqual([]);
  // Not opened yet
  expect(app.invoicedAffected({ save: meeting('2026-09-01') })).toEqual([]);
});

test.each([
  { description: 'call' },
  { minutes: 61 },
  { day: '2026-11-06' },
])('editing %j of an Entry in an Invoiced Month asks first', async (changed) => {
  const { app, november } = await startInvoiced();
  const save = { ...meeting('2026-11-05'), ...changed };
  expect(app.invoicedAffected({ save, id: november })).toEqual(['2026-11']);
});

test('switching an Entry to a Time Range of the same Duration asks too', async () => {
  const { app, november } = await startInvoiced();
  const save = { day: '2026-11-05', description: 'meeting', start: '08:00', end: '09:00' };
  expect(app.invoicedAffected({ save, id: november })).toEqual(['2026-11']);
});

test('an edit that changes nothing does not ask', async () => {
  const { app, november } = await startInvoiced();
  const save = { ...meeting('2026-11-05'), description: ' meeting ' };
  expect(app.invoicedAffected({ save, id: november })).toEqual([]);
});

test('moving an Entry asks if either Month is Invoiced', async () => {
  const { app, october, november, december } = await startInvoiced();
  // Out of one, into one, between two
  expect(app.invoicedAffected({ save: meeting('2026-12-06'), id: november })).toEqual(['2026-11']);
  expect(app.invoicedAffected({ save: meeting('2026-11-06'), id: december })).toEqual(['2026-11']);
  expect(app.invoicedAffected({ save: meeting('2026-11-06'), id: october })).toEqual(['2026-10', '2026-11']);
  expect(app.invoicedAffected({ save: meeting('2026-10-06'), id: november })).toEqual(['2026-10', '2026-11']);
  expect(app.invoicedAffected({ save: meeting('2026-09-06'), id: december })).toEqual([]);
});

test('deleting an Entry of an Invoiced Month asks first', async () => {
  const { app, november, december } = await startInvoiced();
  expect(app.invoicedAffected({ delete: november })).toEqual(['2026-11']);
  expect(app.invoicedAffected({ delete: december })).toEqual([]);
});

test('changing or clearing the Hourly Rate of an Invoiced Month asks first, the same rate does not', async () => {
  const { app } = await startInvoiced();
  const affected = (month: string, hourlyRate: string) => app.invoicedAffected({ month, hourlyRate });

  expect(affected('2026-11', '700')).toEqual(['2026-11']);
  expect(affected('2026-11', '')).toEqual(['2026-11']);
  expect(affected('2026-11', '650,0')).toEqual([]);
  expect(affected('2026-10', '700')).toEqual(['2026-10']);
  expect(affected('2026-10', ' ')).toEqual([]);
  expect(affected('2026-12', '700')).toEqual([]);
});

test('a rate change asks for an Invoiced next Month too, only when its rate would change', async () => {
  const { app } = await startInvoiced();
  await added(app, meeting('2027-01-05'));
  await app.setInvoiced('2027-01', true);
  const affected = (hourlyRate: string) => app.invoicedAffected({ month: '2026-12', hourlyRate });

  expect(affected('700')).toEqual(['2027-01']);
  expect(affected('')).toEqual([]);
  await app.setInvoiced('2026-12', true);
  expect(affected('700')).toEqual(['2026-12', '2027-01']);

  await app.setHourlyRate('2027-01', '501');
  expect(affected('700')).toEqual(['2026-12']);
});

test('the mark stays set after every change and is not taken over by a new Month', async () => {
  const { app, november, december } = await startInvoiced();
  const marks = () => app.monthList().filter((m) => m.invoiced).map((m) => m.month);

  await app.setHourlyRate('2026-11', '700');
  const extra = await added(app, meeting('2026-11-06'));
  await app.saveEntry(meeting('2026-11-07', 90), extra);
  await app.saveEntry(meeting('2026-11-08'), december);
  await app.saveEntry(meeting('2026-12-08'), november);
  await app.deleteEntry(extra);
  await app.deleteEntry(december);
  expect(app.month('2026-11')).toMatchObject({ totalMinutes: 0, hourlyRate: '700.00' });
  expect(marks()).toEqual(['2026-11', '2026-10']);

  await app.setInvoiced('2026-12', true);
  await added(app, meeting('2026-09-05'));
  expect(marks()).toEqual(['2026-12', '2026-11', '2026-10']);
});
