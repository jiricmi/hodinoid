import { expect, test } from 'vitest';
import { startApp } from './testing';

test('the Month list has opened Months only, newest first, with their totals and marks', async () => {
  const { app } = await startApp();
  expect(app.monthList()).toEqual([]);

  // Opened in no particular order, over a year's end
  await app.saveEntry({ day: '2026-10-05', description: 'meeting', minutes: 90 });
  await app.saveEntry({ day: '2026-12-05', description: 'meeting', minutes: 60 });
  await app.saveEntry({ day: '2025-12-31', description: 'night', start: '23:00', end: '01:00' });
  await app.saveEntry({ day: '2026-10-06', description: 'meeting', minutes: 60 });
  await app.setHourlyRate('2026-10', '650');
  await app.setInvoiced('2026-10', true);
  app.month('2026-11');

  expect(app.monthList()).toEqual([
    { month: '2026-12', totalMinutes: 60, amount: null, invoiced: false },
    { month: '2026-10', totalMinutes: 150, amount: '1625.00', invoiced: true },
    { month: '2025-12', totalMinutes: 120, amount: null, invoiced: false },
  ]);
});

test('a Month without Entries stays in the list', async () => {
  const { app } = await startApp();
  const saved = await app.saveEntry({ day: '2026-12-05', description: 'meeting', minutes: 60 });
  await app.setHourlyRate('2026-12', '650');
  if (saved.ok) await app.deleteEntry(saved.entry.id);

  expect(app.monthList()).toEqual([
    { month: '2026-12', totalMinutes: 0, amount: '0.00', invoiced: false },
  ]);
});
