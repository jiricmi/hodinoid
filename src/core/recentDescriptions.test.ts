import { expect, test } from 'vitest';
import type { App } from './index';
import { startApp } from './testing';

async function appWith(...descriptions: string[]) {
  const started = await startApp();
  for (const description of descriptions) await add(started.app, description);
  return started;
}

const add = (app: App, description: string, day = '2026-12-28') =>
  app.saveEntry({ day, description, minutes: 60 });

test('up to 6 Descriptions are offered, the last added first', async () => {
  const { app } = await startApp();
  expect(app.recentDescriptions('')).toEqual([]);

  for (const description of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) await add(app, description);
  expect(app.recentDescriptions('')).toEqual(['g', 'f', 'e', 'd', 'c', 'b']);
});

test('what counts is when an Entry was added, not its Day, also after a restart', async () => {
  const { app, files } = await startApp();
  await add(app, 'today', '2026-12-28');
  await add(app, 'back-filled', '2026-03-02');

  const { app: restarted } = await startApp({ files });
  for (const a of [app, restarted]) {
    expect(a.recentDescriptions('')).toEqual(['back-filled', 'today']);
  }
});

test('a Description used again is offered once, as last written', async () => {
  const { app } = await appWith('Schůzka', 'server backend', 'schuzka', 'code review', 'server  Backend');
  expect(app.recentDescriptions('')).toEqual(['server  Backend', 'code review', 'schuzka']);
});

test('typing filters by any part, whatever the case, diacritics and spaces', async () => {
  const { app } = await appWith('Příprava školení', 'code review', 'server backend');

  expect(app.recentDescriptions('pripr')).toEqual(['Příprava školení']);
  expect(app.recentDescriptions('ŠKOL')).toEqual(['Příprava školení']);
  expect(app.recentDescriptions('  réview ')).toEqual(['code review']);
  expect(app.recentDescriptions('server   b')).toEqual(['server backend']);
  expect(app.recentDescriptions('e')).toEqual(['server backend', 'code review', 'Příprava školení']);
  expect(app.recentDescriptions('xyz')).toEqual([]);
  expect(app.recentDescriptions('   ')).toHaveLength(3);
});

test('the limit applies to what matches', async () => {
  const { app } = await appWith('meeting', 'a', 'b', 'c', 'd', 'e1', 'f', 'g');
  expect(app.recentDescriptions('meet')).toEqual(['meeting']);
});

test('what the field already holds is not offered', async () => {
  const { app } = await appWith('Školení', 'školení BOZP');
  expect(app.recentDescriptions('Školení ')).toEqual(['školení BOZP']);
  // Offers the way it was written before
  expect(app.recentDescriptions('skoleni')).toEqual(['školení BOZP', 'Školení']);
});

test('a Description no Entry has any more is not offered', async () => {
  const { app } = await appWith('typo');
  await app.saveEntry({ day: '2026-12-28', description: 'fixed', minutes: 60 }, 'id-2');
  expect(app.recentDescriptions('')).toEqual(['fixed']);
});
