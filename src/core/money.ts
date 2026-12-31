import type { ExpenseOrDeduction } from './data';

/** Exact decimal arithmetic for the Hourly Rate and other amounts; all are strings like `650.00`, below zero `-371.00` */

/** What the user typed, comma or point, as a decimal string; `null` when it can't be an Hourly Rate, Expense or Deduction */
export function parseAmount(text: string): string | null {
  const [, whole, fraction = ''] = /^(\d+)(?:[.,](\d{0,2}))?$/.exec(text.trim()) ?? [];
  if (whole === undefined) return null;
  const hundredths = BigInt(whole + fraction.padEnd(2, '0'));
  return hundredths > 0n ? fromHundredths(hundredths) : null;
}

function fromHundredths(hundredths: bigint): string {
  // The sign is no digit to pad with
  const sign = hundredths < 0n ? '-' : '';
  const digits = String(hundredths < 0n ? -hundredths : hundredths).padStart(3, '0');
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

const toHundredths = (amount: string) => BigInt(amount.replace('.', ''));

/** Rounds half up twice: to hundredths of an hour, then to hundredths of the Currency */
export function amountForHours(minutes: number, hourlyRate: string): string {
  return fromHundredths(divideHalfUp(hundredthsOfHours(minutes) * toHundredths(hourlyRate), 100n));
}

/** With the sign its kind gives it: an Expense as it is, a Deduction below zero */
export const signedAmount = ({ kind, amount }: Pick<ExpenseOrDeduction, 'kind' | 'amount'>): string =>
  kind === 'deduction' ? `-${amount}` : amount;

/** Adds the Expenses to the amount for the hours and takes the Deductions off */
export function amountToInvoice(
  forHours: string,
  expensesAndDeductions: Pick<ExpenseOrDeduction, 'kind' | 'amount'>[],
): string {
  return fromHundredths(
    expensesAndDeductions.reduce(
      (sum, expenseOrDeduction) => sum + toHundredths(signedAmount(expenseOrDeduction)),
      toHundredths(forHours),
    ),
  );
}

/** The hours the amount for them is computed from: `2840` → `47.33` */
export const decimalHours = (minutes: number): string => fromHundredths(hundredthsOfHours(minutes));

const hundredthsOfHours = (minutes: number) => divideHalfUp(BigInt(minutes) * 100n, 60n);

/** For a positive even `by` */
const divideHalfUp = (value: bigint, by: bigint) => (value + by / 2n) / by;
