import { expect, test } from 'vitest';
import type { App, ExpenseOrDeductionDraft } from './index';
import { startApp } from './testing';

/** The Amount of a Month with one Entry per given Duration */
async function amountOf(durations: string[], rate: string) {
  const { app } = await startApp();
  for (const duration of durations) {
    const [hours, minutes] = duration.split(':').map(Number) as [number, number];
    await app.saveEntry({ day: '2026-12-07', description: 'meeting', minutes: hours * 60 + minutes });
  }
  await app.setHourlyRate('2026-12', rate);
  return app.month('2026-12').amount;
}

test('47:20 at 650 is 30 764.50', async () => {
  expect(await amountOf(['20:00', '20:00', '7:20'], '650')).toBe('30764.50');
});

test.each([
  // First to hundredths of an hour: 0.33, 0.67, 0.02
  ['0:20', '100', '33.00'],
  ['0:40', '100', '67.00'],
  ['0:01', '100', '2.00'],
  // Then to hundredths of the Currency, half up: 0.005, 0.015, 0.505, 0.0033
  ['0:30', '0.01', '0.01'],
  ['0:45', '0.02', '0.02'],
  ['0:30', '1.01', '0.51'],
  ['0:20', '0.01', '0.00'],
  // Past what a floating-point number holds
  ['1:00', '90071992547409931.99', '90071992547409931.99'],
  ['23:59', '90071992547409931.99', '2159926381286890169.12'],
])('%s at %s is %s', async (duration, rate, amount) => {
  expect(await amountOf([duration], rate)).toBe(amount);
});

test('the total Duration is rounded, not each Entry', async () => {
  expect(await amountOf(['0:20', '0:20'], '100')).toBe('67.00');
});

test('no Hourly Rate, no Amount', async () => {
  const { app } = await startApp();
  expect(app.month('2026-12').amount).toBe(null);
  await app.saveEntry({ day: '2026-11-07', description: 'meeting', minutes: 60 });
  expect(app.month('2026-11').amount).toBe(null);
});

const expense = (amount: string): ExpenseOrDeductionDraft => ({ kind: 'expense', description: 'fuel', amount });
const deduction = (amount: string): ExpenseOrDeductionDraft => ({ kind: 'deduction', description: 'advance', amount });

/** The Amount to Invoice on the Czech Timesheet, back as a decimal string; `null` when it isn't there */
function amountOnTimesheet(app: App) {
  const { html } = app.timesheet('2026-12')!;
  const [, text] = /<tr class="amount">.*<td class="number">(.*)\sKč<\/td>/.exec(html) ?? [];
  return text?.replace(/\s/g, '').replace('−', '-').replace(',', '.') ?? null;
}

// The table of the spec (#59), then some more
test.each([
  { minutes: 2840, expensesAndDeductions: [], forHours: '30764.50', amount: '30764.50' },
  {
    minutes: 2840,
    expensesAndDeductions: [expense('1240'), deduction('3000')],
    forHours: '30764.50',
    amount: '29004.50',
  },
  { minutes: 0, expensesAndDeductions: [expense('1240')], forHours: '0.00', amount: '1240.00' },
  { minutes: 60, expensesAndDeductions: [deduction('1021')], forHours: '650.00', amount: '-371.00' },
  // Several of each kind
  {
    minutes: 60,
    expensesAndDeductions: [expense('0.10'), deduction('100'), expense('0.20'), deduction('50.05')],
    forHours: '650.00',
    amount: '500.25',
  },
  { minutes: 60, expensesAndDeductions: [deduction('650')], forHours: '650.00', amount: '0.00' },
  { minutes: 0, expensesAndDeductions: [deduction('0.05')], forHours: '0.00', amount: '-0.05' },
  // Past what a floating-point number holds
  {
    minutes: 0,
    expensesAndDeductions: [deduction('90071992547409931.99')],
    forHours: '0.00',
    amount: '-90071992547409931.99',
  },
])('$forHours for the hours makes $amount', async ({ minutes, expensesAndDeductions, forHours, amount }) => {
  const { app } = await startApp();
  for (let left = minutes; left > 0; left -= 1200) {
    await app.saveEntry({ day: '2026-12-07', description: 'meeting', minutes: Math.min(left, 1200) });
  }
  for (const draft of expensesAndDeductions) await app.saveExpenseOrDeduction('2026-12', draft);
  await app.setHourlyRate('2026-12', '650');

  expect(app.month('2026-12')).toMatchObject({ amountForHours: forHours, amount });
  expect(app.monthList()).toMatchObject([{ month: '2026-12', totalMinutes: minutes, amount }]);
  expect(amountOnTimesheet(app)).toBe(amount);
});

test('no Hourly Rate, no Amount, whatever the Expenses and Deductions', async () => {
  const { app } = await startApp();
  await app.saveEntry({ day: '2026-12-07', description: 'meeting', minutes: 60 });
  await app.saveExpenseOrDeduction('2026-12', expense('1240'));
  await app.saveExpenseOrDeduction('2026-12', deduction('3000'));

  expect(app.month('2026-12')).toMatchObject({ amountForHours: null, amount: null });
  expect(app.monthList()).toMatchObject([{ amount: null }]);
  expect(amountOnTimesheet(app)).toBe(null);
});
