import { expect, test } from 'vitest';
import { startApp } from './testing';

test.each([
  ['cs', 'cs'],
  ['cs-CZ', 'cs'],
  ['en-US', 'en'],
  ['sk', 'en'],
  ['csb', 'en'],
])('with the phone in %s the app starts in %s', async (phoneLanguage, language) => {
  const { app } = await startApp({ phoneLanguage });
  expect(app.settings().language).toBe(language);
});

test('once there is data, its language wins over the phone', async () => {
  const { app, files } = await startApp({ phoneLanguage: 'cs' });
  await app.saveEntry({ day: '2026-12-28', description: 'meeting', minutes: 90 });

  const { app: restarted } = await startApp({ files, phoneLanguage: 'en' });
  expect(restarted.settings().language).toBe('cs');
});
