import { expect, test } from 'vitest';
import type { App } from './index';
import { startApp } from './testing';

const fuel = { kind: 'expense', description: 'fuel', amount: '1240' } as const;
const advance = { kind: 'deduction', description: 'advance', amount: '3000' } as const;

const listed = (app: App, month = '2026-12') =>
  app.month(month).expensesAndDeductions.map(({ description }) => description);

test('Expenses and Deductions are kept in the order they were added, across both kinds', async () => {
  const { app, files } = await startApp();

  expect(await app.saveExpenseOrDeduction('2026-12', fuel)).toEqual({ ok: true });
  await app.saveExpenseOrDeduction('2026-12', advance);
  await app.saveExpenseOrDeduction('2026-12', { ...fuel, description: ' train ticket ', amount: '398,5' });

  const expected = [
    { id: 'id-2', kind: 'expense', description: 'fuel', amount: '1240.00' },
    { id: 'id-3', kind: 'deduction', description: 'advance', amount: '3000.00' },
    { id: 'id-4', kind: 'expense', description: 'train ticket', amount: '398.50' },
  ];
  const { app: restarted } = await startApp({ files });
  for (const a of [app, restarted]) expect(a.month('2026-12').expensesAndDeductions).toEqual(expected);
  expect(app.month('2026-11').expensesAndDeductions).toEqual([]);
});

test.each([
  ['0,5', '0.50'],
  ['0.05', '0.05'],
  [' 1240. ', '1240.00'],
  ['007', '7.00'],
])('the amount %j is stored as %s', async (typed, amount) => {
  const { app } = await startApp();
  expect(app.checkExpenseOrDeduction({ ...fuel, amount: typed })).toEqual([]);
  await app.saveExpenseOrDeduction('2026-12', { ...fuel, amount: typed });
  expect(app.month('2026-12').expensesAndDeductions).toMatchObject([{ amount }]);
});

test.each([
  [{ amount: '' }, ['amountInvalid']],
  [{ amount: '0,00' }, ['amountInvalid']],
  [{ amount: '-5' }, ['amountInvalid']],
  [{ amount: '1.234' }, ['amountInvalid']],
  [{ amount: '1 240' }, ['amountInvalid']],
  [{ amount: 'abc' }, ['amountInvalid']],
  [{ description: ' ' }, ['descriptionMissing']],
  [{ description: 'x'.repeat(101) }, ['descriptionTooLong']],
  [{ description: '', amount: '' }, ['descriptionMissing', 'amountInvalid']],
])('%j can not be saved', async (changed, problems) => {
  const { app, files } = await startApp();
  for (const valid of [fuel, advance]) {
    const draft = { ...valid, ...changed };
    expect(app.checkExpenseOrDeduction(draft)).toEqual(problems);
    expect(await app.saveExpenseOrDeduction('2026-12', draft)).toEqual({ ok: false, reason: 'invalid' });
  }
  expect(app.month('2026-12')).toMatchObject({ opened: false, expensesAndDeductions: [] });
  expect(files.log).toEqual([]);
});

test('a Description may have 100 characters without the surrounding whitespace', async () => {
  const { app } = await startApp();
  const description = '😀'.repeat(100);
  expect(await app.saveExpenseOrDeduction('2026-12', { ...fuel, description: ` ${description} ` })).toEqual({ ok: true });
  expect(listed(app)).toEqual([description]);
});

test('adding opens the Month and takes the Hourly Rate over', async () => {
  const { app } = await startApp();
  await app.saveExpenseOrDeduction('2026-10', fuel);
  expect(app.month('2026-10')).toMatchObject({ opened: true, hourlyRate: null });
  await app.setHourlyRate('2026-10', '650');

  await app.saveExpenseOrDeduction('2026-12', advance);

  expect(app.month('2026-12')).toMatchObject({ opened: true, hourlyRate: '650.00', invoiced: false });
  expect(listed(app)).toEqual(['advance']);
  expect(app.month('2026-11').opened).toBe(false);

  // The other way round: a Month opened by an Entry starts with none
  await app.saveEntry({ day: '2026-11-05', description: 'meeting', minutes: 60 });
  expect(listed(app, '2026-11')).toEqual([]);
});

test('the next Month can have one, the Month after it can not', async () => {
  const { app, clock } = await startApp();
  expect(await app.saveExpenseOrDeduction('2027-01', fuel)).toEqual({ ok: true });
  expect(await app.saveExpenseOrDeduction('2027-02', fuel)).toEqual({ ok: false, reason: 'invalid' });
  expect(app.monthList().map(({ month }) => month)).toEqual(['2027-01']);

  clock.now = new Date(2027, 0, 1);
  expect(await app.saveExpenseOrDeduction('2027-02', fuel)).toEqual({ ok: true });
});

test('one that could not be stored changes nothing', async () => {
  const { app, files } = await startApp();
  await app.saveExpenseOrDeduction('2026-12', fuel);
  files.failing = 'write';

  expect(await app.saveExpenseOrDeduction('2026-12', advance)).toEqual({ ok: false, reason: 'notStored' });
  expect(await app.saveExpenseOrDeduction('2026-11', advance)).toEqual({ ok: false, reason: 'notStored' });
  expect(listed(app)).toEqual(['fuel']);
  expect(app.month('2026-11').opened).toBe(false);
});

test('adding one to an Invoiced Month asks first', async () => {
  const { app } = await startApp();
  await app.saveExpenseOrDeduction('2026-11', fuel);
  await app.setInvoiced('2026-11', true);
  const affected = (month: string) => app.invoicedAffected({ month, expenseOrDeduction: advance });

  expect(affected('2026-11')).toEqual(['2026-11']);
  expect(affected('2026-12')).toEqual([]);

  // The mark is no lock
  expect(await app.saveExpenseOrDeduction('2026-11', advance)).toEqual({ ok: true });
  expect(app.month('2026-11').invoiced).toBe(true);
});

/** `fuel`, `advance` and a train ticket in December, as `id-2`, `id-3` and `id-4` */
async function startWithThree() {
  const started = await startApp();
  for (const draft of [fuel, advance, { ...fuel, description: 'train ticket' }]) {
    await started.app.saveExpenseOrDeduction('2026-12', draft);
  }
  return started;
}

test('an edited one keeps its place in the order', async () => {
  const { app, files } = await startWithThree();

  const edited = { ...advance, description: ' second advance ', amount: '99,5' };
  expect(await app.saveExpenseOrDeduction('2026-12', edited, 'id-3')).toEqual({ ok: true });

  const { app: restarted } = await startApp({ files });
  for (const a of [app, restarted]) {
    expect(a.month('2026-12').expensesAndDeductions).toEqual([
      { id: 'id-2', kind: 'expense', description: 'fuel', amount: '1240.00' },
      { id: 'id-3', kind: 'deduction', description: 'second advance', amount: '99.50' },
      { id: 'id-4', kind: 'expense', description: 'train ticket', amount: '1240.00' },
    ]);
  }
});

test('the kind of a stored one can not be changed', async () => {
  const { app } = await startWithThree();
  expect(await app.saveExpenseOrDeduction('2026-12', { ...fuel, kind: 'deduction' }, 'id-2')).toEqual({
    ok: false,
    reason: 'invalid',
  });
  expect(app.month('2026-12').expensesAndDeductions[0]).toMatchObject({ id: 'id-2', kind: 'expense' });
});

test('one that is not in the Month can not be edited', async () => {
  const { app } = await startWithThree();
  await app.saveExpenseOrDeduction('2026-10', fuel);
  const notFound = { ok: false, reason: 'expenseOrDeductionNotFound' };

  expect(await app.saveExpenseOrDeduction('2026-12', fuel, 'unknown')).toEqual(notFound);
  expect(await app.saveExpenseOrDeduction('2026-10', fuel, 'id-2')).toEqual(notFound);
  // Nor does it open a Month
  expect(await app.saveExpenseOrDeduction('2026-11', fuel, 'id-2')).toEqual(notFound);

  expect(listed(app)).toEqual(['fuel', 'advance', 'train ticket']);
  expect(listed(app, '2026-10')).toEqual(['fuel']);
  expect(app.month('2026-11').opened).toBe(false);
});

test('an edit that could not be stored changes nothing', async () => {
  const { app, files } = await startWithThree();
  const before = app.month('2026-12');
  files.failing = 'write';
  expect(await app.saveExpenseOrDeduction('2026-12', { ...fuel, amount: '5' }, 'id-2')).toEqual({
    ok: false,
    reason: 'notStored',
  });
  expect(app.month('2026-12')).toEqual(before);
});

test('editing one in an Invoiced Month asks first, unless it changes nothing', async () => {
  const { app } = await startWithThree();
  const affected = (changed: object, id = 'id-2') =>
    app.invoicedAffected({ month: '2026-12', expenseOrDeduction: { ...fuel, ...changed }, id });
  expect(affected({ amount: '5' })).toEqual([]);
  await app.setInvoiced('2026-12', true);

  expect(affected({ amount: '5' })).toEqual(['2026-12']);
  expect(affected({ description: 'Fuel' })).toEqual(['2026-12']);

  expect(affected({})).toEqual([]);
  // The same once stored
  expect(affected({ description: ' fuel ', amount: '1240,0' })).toEqual([]);
});

test('a Month stays open after its last Expense or Deduction is deleted', async () => {
  const { app, files } = await startWithThree();

  expect(await app.deleteExpenseOrDeduction('2026-12', 'id-3')).toEqual({ ok: true });
  expect(listed(app)).toEqual(['fuel', 'train ticket']);
  await app.deleteExpenseOrDeduction('2026-12', 'id-2');
  await app.deleteExpenseOrDeduction('2026-12', 'id-4');

  const { app: restarted } = await startApp({ files });
  for (const a of [app, restarted]) {
    expect(a.month('2026-12')).toMatchObject({ opened: true, expensesAndDeductions: [] });
    expect(a.monthList().map(({ month }) => month)).toEqual(['2026-12']);
  }
});

test('a delete that could not be made changes nothing', async () => {
  const { app, files } = await startWithThree();
  const notFound = { ok: false, reason: 'expenseOrDeductionNotFound' };
  expect(await app.deleteExpenseOrDeduction('2026-12', 'unknown')).toEqual(notFound);
  expect(await app.deleteExpenseOrDeduction('2026-11', 'id-2')).toEqual(notFound);

  files.failing = 'write';
  expect(await app.deleteExpenseOrDeduction('2026-12', 'id-2')).toEqual({ ok: false, reason: 'notStored' });
  expect(listed(app)).toEqual(['fuel', 'advance', 'train ticket']);
});

test('deleting one from an Invoiced Month asks first', async () => {
  const { app } = await startWithThree();
  const affected = (id: string) =>
    app.invoicedAffected({ month: '2026-12', deleteExpenseOrDeduction: id });
  expect(affected('id-2')).toEqual([]);
  await app.setInvoiced('2026-12', true);
  expect(affected('id-2')).toEqual(['2026-12']);
  expect(affected('unknown')).toEqual([]);
});
