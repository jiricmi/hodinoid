/** Exact decimal arithmetic for the Hourly Rate and other amounts; all are strings like `650.00` */

/** What the user typed, comma or point, as a decimal string; `null` when it can't be an Hourly Rate, Expense or Deduction */
export function parseAmount(text: string): string | null {
  const [, whole, fraction = ''] = /^(\d+)(?:[.,](\d{0,2}))?$/.exec(text.trim()) ?? [];
  if (whole === undefined) return null;
  const hundredths = BigInt(whole + fraction.padEnd(2, '0'));
  return hundredths > 0n ? fromHundredths(hundredths) : null;
}

function fromHundredths(hundredths: bigint): string {
  const digits = String(hundredths).padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** Rounds half up twice: to hundredths of an hour, then to hundredths of the Currency */
export function amountToInvoice(minutes: number, hourlyRate: string): string {
  const rate = BigInt(hourlyRate.replace('.', ''));
  return fromHundredths(divideHalfUp(hundredthsOfHours(minutes) * rate, 100n));
}

/** The hours the Amount to Invoice is computed from: `2840` → `47.33` */
export const decimalHours = (minutes: number): string => fromHundredths(hundredthsOfHours(minutes));

const hundredthsOfHours = (minutes: number) => divideHalfUp(BigInt(minutes) * 100n, 60n);

/** For a positive even `by` */
const divideHalfUp = (value: bigint, by: bigint) => (value + by / 2n) / by;
