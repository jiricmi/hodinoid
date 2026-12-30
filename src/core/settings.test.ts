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

test('changed Settings are stored in the data file and survive a restart', async () => {
  const { app, files } = await startApp();

  expect(await app.changeSettings({ currency: 'EUR' })).toEqual({ ok: true });
  await app.changeSettings({ timeStep: 15 });
  await app.changeSettings({ language: 'en' });

  const changed = { language: 'en', currency: 'EUR', timeStep: 15, timesheetHeader: '' };
  expect(app.settings()).toEqual(changed);
  expect(files.json('hodinoid.json').settings).toEqual(changed);
  const { app: restarted } = await startApp({ files, phoneLanguage: 'cs' });
  expect(restarted.settings()).toEqual(changed);
});

test('Settings changed at the same time are all kept', async () => {
  const { app } = await startApp();
  await Promise.all([app.changeSettings({ currency: 'USD' }), app.changeSettings({ timeStep: 1 })]);

  expect(app.settings()).toMatchObject({ currency: 'USD', timeStep: 1 });
});

test('a setting that could not be stored is reported and not shown as changed', async () => {
  const { app, files } = await startApp();
  files.failing = 'write';

  expect(await app.changeSettings({ currency: 'EUR' })).toEqual({ ok: false, reason: 'notStored' });
  expect(app.settings().currency).toBe('CZK');
});

test('changing the Currency converts nothing', async () => {
  const { app } = await startApp();
  await app.saveEntry({ day: '2026-12-28', description: 'meeting', minutes: 90 });
  await app.setHourlyRate('2026-12', '650');

  await app.changeSettings({ currency: 'EUR' });
  expect(app.month('2026-12')).toMatchObject({ hourlyRate: '650.00', amount: '975.00' });
});

test('the default times of a new Entry follow the time step', async () => {
  const { app, clock } = await startApp();
  clock.now = new Date(2026, 11, 28, 18, 23);
  const endWith = async (timeStep: 1 | 5 | 15) => {
    await app.changeSettings({ timeStep });
    return app.newEntry('2026-12-28').end;
  };

  expect(await endWith(1)).toBe('18:23');
  expect(await endWith(5)).toBe('18:20');
  expect(await endWith(15)).toBe('18:15');
});

test('the Timesheet header is stored without blank lines and surrounding whitespace', async () => {
  const { app, files } = await startApp();

  expect(await app.changeSettings({ timesheetHeader: ' Jana Nováková \r\n\n IČO 12345678\n\n' })).toEqual({ ok: true });
  expect(files.json('hodinoid.json').settings.timesheetHeader).toBe('Jana Nováková\nIČO 12345678');

  await app.changeSettings({ timesheetHeader: ' \n ' });
  expect(app.settings().timesheetHeader).toBe('');
});

test('a Timesheet header of more than 2 lines is refused', async () => {
  const { app, files } = await startApp();
  await app.changeSettings({ timesheetHeader: 'Jana Nováková' });
  const before = files.json('hodinoid.json');

  expect(app.checkTimesheetHeader('one\ntwo')).toBe(null);
  expect(app.checkTimesheetHeader('one\ntwo\nthree')).toBe('timesheetHeaderTooLong');
  expect(await app.changeSettings({ currency: 'EUR', timesheetHeader: 'one\ntwo\nthree' })).toEqual({
    ok: false,
    reason: 'invalid',
  });
  expect(files.json('hodinoid.json')).toEqual(before);
});
