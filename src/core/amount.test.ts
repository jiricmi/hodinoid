import { expect, test } from 'vitest';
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
