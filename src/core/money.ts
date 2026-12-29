/** Exact decimal arithmetic for the Hourly Rate and the Amount to Invoice; both are strings like `650.00` */

/** What the user typed, comma or point, as a decimal string; `null` when it can't be an Hourly Rate */
export function parseHourlyRate(text: string): string | null {
  const [, whole, fraction = ''] = /^(\d+)(?:[.,](\d{0,2}))?$/.exec(text.trim()) ?? [];
  if (whole === undefined) return null;
  const hundredths = BigInt(whole + fraction.padEnd(2, '0'));
  return hundredths > 0n ? fromHundredths(hundredths) : null;
}

function fromHundredths(hundredths: bigint): string {
  const digits = String(hundredths).padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
