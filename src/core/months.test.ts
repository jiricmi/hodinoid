import { expect, test } from 'vitest';
import { startApp } from './testing';

test('a Month opens with its first Entry', async () => {
  const { app, files } = await startApp();
  expect(app.month('2026-12')).toEqual({ month: '2026-12', opened: false, totalMinutes: 0, days: [] });

  await app.saveEntry({ day: '2026-12-28', description: 'meeting', minutes: 90 });
  await app.saveEntry({ day: '2026-12-27', description: 'meeting', minutes: 30 });

  expect(app.month('2026-12')).toMatchObject({ opened: true, totalMinutes: 120 });
  expect(app.month('2026-12').days.map((d) => d.day)).toEqual(['2026-12-27', '2026-12-28']);
  expect(app.month('2026-11').opened).toBe(false);
  expect(files.json('hodinoid.json').months).toHaveLength(1);
});
