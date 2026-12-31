import { expect, test } from 'vitest';
import { startApp } from './testing';

const meeting = (day: string, minutes = 60) => ({ day, description: 'meeting', minutes });

/** Starts with the Months opened, in this order */
async function startWith(...months: string[]) {
  const started = await startApp();
  for (const month of months) await started.app.saveEntry(meeting(`${month}-05`));
  return started;
}

test('a Month holds its own Hourly Rate; changing it leaves the others that have begun', async () => {
  const { app, files } = await startWith('2026-10', '2026-11', '2026-12');
  expect(app.month('2026-11').hourlyRate).toBe(null);

  expect(await app.setHourlyRate('2026-11', '650')).toEqual({ ok: true });

  const rates = () => ['2026-10', '2026-11', '2026-12'].map((m) => app.month(m).hourlyRate);
  expect(rates()).toEqual([null, '650.00', null]);
  expect(files.json('hodinoid.json').months[1]).toEqual({
    month: '2026-11',
    hourlyRate: '650.00',
    invoiced: false,
    expensesAndDeductions: [],
  });
  const { app: restarted } = await startApp({ files });
  expect(restarted.month('2026-11').hourlyRate).toBe('650.00');
});

test('a new Month takes the rate of the closest earlier Month', async () => {
  const { app } = await startWith('2026-06', '2026-09');
  await app.setHourlyRate('2026-06', '600');
  await app.setHourlyRate('2026-09', '650');

  await app.saveEntry(meeting('2026-12-05'));
  await app.saveEntry(meeting('2026-08-05'));
  // Before all Months
  await app.saveEntry(meeting('2025-12-05'));

  expect(app.month('2026-12').hourlyRate).toBe('650.00');
  expect(app.month('2026-08').hourlyRate).toBe('600.00');
  expect(app.month('2025-12')).toMatchObject({ opened: true, hourlyRate: null });

  // Only opening takes the rate over: a later Entry or a later change doesn't
  await app.setHourlyRate('2026-09', '700');
  await app.saveEntry(meeting('2026-12-06'));
  expect(app.month('2026-12').hourlyRate).toBe('650.00');
});

test('a Month not opened yet shows no rate and accepts none', async () => {
  const { app, files } = await startWith('2026-10');
  await app.setHourlyRate('2026-10', '650');
  const before = files.contents.get('hodinoid.json');

  expect(await app.setHourlyRate('2026-11', '700')).toEqual({ ok: false, reason: 'monthNotOpened' });
  expect(app.month('2026-11')).toMatchObject({ opened: false, hourlyRate: null });
  expect(files.contents.get('hodinoid.json')).toBe(before);
});

test.each([
  ['650', '650.00'],
  ['650,5', '650.50'],
  ['650.05', '650.05'],
  [' 650,00 ', '650.00'],
  ['650,', '650.00'],
  ['0650', '650.00'],
  ['0,01', '0.01'],
  ['90071992547409931,99', '90071992547409931.99'],
])('the rate %j is stored as %s', async (typed, stored) => {
  const { app } = await startWith('2026-12');
  expect(app.checkHourlyRate(typed)).toBe(null);
  await app.setHourlyRate('2026-12', typed);
  expect(app.month('2026-12').hourlyRate).toBe(stored);
});

test.each(['0', '0,00', '-1', '650,555', '1.250,00', '1 250', '6e2', 'abc', ','])(
  'the rate %j is refused',
  async (typed) => {
    const { app } = await startWith('2026-12');
    await app.setHourlyRate('2026-12', '650');

    expect(app.checkHourlyRate(typed)).toBe('hourlyRateInvalid');
    expect(await app.setHourlyRate('2026-12', typed)).toEqual({ ok: false, reason: 'invalid' });
    expect(app.month('2026-12').hourlyRate).toBe('650.00');
  },
);

test('an empty rate clears it, and the next Month has none either', async () => {
  const { app } = await startWith('2026-10', '2026-11');
  await app.setHourlyRate('2026-10', '600');
  await app.setHourlyRate('2026-11', '650');

  expect(app.checkHourlyRate(' ')).toBe(null);
  expect(await app.setHourlyRate('2026-11', ' ')).toEqual({ ok: true });

  expect(app.month('2026-11').hourlyRate).toBe(null);
  await app.saveEntry(meeting('2026-12-05'));
  expect(app.month('2026-12').hourlyRate).toBe(null);
});

test('a rate that could not be stored is not shown', async () => {
  const { app, files } = await startWith('2026-12');
  await app.setHourlyRate('2026-12', '650');
  files.failing = 'write';

  expect(await app.setHourlyRate('2026-12', '700')).toEqual({ ok: false, reason: 'notStored' });
  expect(app.month('2026-12').hourlyRate).toBe('650.00');
});

/** Opens the Months in order and gives them these rates; an empty one is none. Today is in December 2026. */
async function startWithRates(rates: Record<string, string>) {
  const started = await startWith(...Object.keys(rates));
  // The latest first, so that nothing set here carries over
  for (const [month, rate] of Object.entries(rates).reverse()) {
    await started.app.setHourlyRate(month, rate);
  }
  const { app } = started;
  const shown = () => Object.keys(rates).map((month) => app.month(month).hourlyRate);
  return { ...started, shown };
}

test('a changed rate carries over to the next Month that has not begun yet', async () => {
  const { app, files, shown } = await startWithRates({ '2026-12': '500', '2027-01': '500' });
  const writes = () => files.log.filter((line) => line === 'write hodinoid.json.tmp').length;
  const before = writes();

  expect(await app.setHourlyRate('2026-12', '600')).toEqual({ ok: true });

  expect(shown()).toEqual(['600.00', '600.00']);
  expect(writes()).toBe(before + 1);
});

test('setting a first rate and clearing one carry over too', async () => {
  const { app, shown } = await startWithRates({ '2026-12': '', '2027-01': '' });

  await app.setHourlyRate('2026-12', '600');
  expect(shown()).toEqual(['600.00', '600.00']);

  await app.setHourlyRate('2026-12', '');
  expect(shown()).toEqual([null, null]);
});

test.each(['501', ''])('a next Month set to %j keeps its rate', async (set) => {
  const { app, shown } = await startWithRates({ '2026-12': '500', '2027-01': '500' });
  await app.setHourlyRate('2027-01', set);
  const kept = shown()[1];

  await app.setHourlyRate('2026-12', '600');

  expect(shown()).toEqual(['600.00', kept]);
});

test('a rate changed in an older Month does not reach over the one after it', async () => {
  const rates = { '2026-09': '500', '2026-12': '500', '2027-01': '500' };
  const { app, shown } = await startWithRates(rates);

  await app.setHourlyRate('2026-09', '600');

  expect(shown()).toEqual(['600.00', '500.00', '500.00']);
});

test('the rate carries over from the closest earlier opened Month, however old', async () => {
  const { app, shown } = await startWithRates({ '2026-09': '500', '2027-01': '500' });

  await app.setHourlyRate('2026-09', '600');

  expect(shown()).toEqual(['600.00', '600.00']);
});

test('a Month that has begun never changes by itself', async () => {
  const { app, clock, shown } = await startWithRates({ '2026-12': '500', '2027-01': '500' });
  clock.now = new Date(2027, 0, 1, 0, 0);

  await app.setHourlyRate('2026-12', '600');

  expect(shown()).toEqual(['600.00', '500.00']);
});

test('a rate that could not be stored changes neither Month', async () => {
  const { app, files, shown } = await startWithRates({ '2026-12': '500', '2027-01': '500' });
  files.failing = 'write';

  expect(await app.setHourlyRate('2026-12', '600')).toEqual({ ok: false, reason: 'notStored' });

  expect(shown()).toEqual(['500.00', '500.00']);
  const { app: restarted } = await startApp({ files });
  expect(restarted.monthList().map((m) => restarted.month(m.month).hourlyRate)).toEqual(['500.00', '500.00']);
});
