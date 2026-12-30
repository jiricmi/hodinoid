import { expect, test } from 'vitest';
import { startApp } from './testing';

test('an added Entry shows in its Month and is still there after a restart', async () => {
  const { app, files } = await startApp();

  const result = await app.saveEntry({ day: '2026-12-28', description: 'server backend', minutes: 90 });

  expect(result.ok).toBe(true);
  const { app: restarted } = await startApp({ files, ids: 'later' });
  for (const a of [app, restarted]) {
    expect(a.month('2026-12').days).toEqual([
      {
        day: '2026-12-28',
        totalMinutes: 90,
        entries: [{ id: 'id-2', day: '2026-12-28', description: 'server backend', minutes: 90 }],
      },
    ]);
  }
});

test('the Description is trimmed, required and at most 100 characters', async () => {
  const { app } = await startApp();
  const problems = (description: string) =>
    app.checkEntry({ day: '2026-12-28', description, minutes: 60 });

  expect(problems('')).toEqual(['descriptionMissing']);
  expect(problems(' \n ')).toEqual(['descriptionMissing']);
  expect(problems('č'.repeat(101))).toEqual(['descriptionTooLong']);
  expect(problems(` ${'č'.repeat(100)} `)).toEqual([]);

  await app.saveEntry({ day: '2026-12-28', description: '  factory visit ', minutes: 60 });
  expect(app.month('2026-12').days[0]?.entries[0]?.description).toBe('factory visit');
});

test('the Duration is whole minutes from 0:01 to 23:59', async () => {
  const { app } = await startApp();
  const problems = (minutes: number) =>
    app.checkEntry({ day: '2026-12-28', description: 'meeting', minutes });

  for (const minutes of [0, -5, 1.5, 24 * 60, NaN]) {
    expect(problems(minutes)).toEqual(['durationOutOfRange']);
  }
  for (const minutes of [1, 23 * 60 + 59]) expect(problems(minutes)).toEqual([]);
});

test('the Day is a real date, today or earlier', async () => {
  const { app } = await startApp();
  const problems = (day: string) => app.checkEntry({ day, description: 'meeting', minutes: 60 });

  expect(app.today()).toBe('2026-12-28');
  expect(problems('2026-12-29')).toEqual(['dayInFuture']);
  expect(problems('2026-02-30')).toEqual(['dayInvalid']);
  expect(problems('28. 12.')).toEqual(['dayInvalid']);
  expect(problems('2026-12-28')).toEqual([]);
  expect(problems('2024-02-29')).toEqual([]);
});

test('an invalid Entry is refused and nothing is written', async () => {
  const { app, files } = await startApp();

  const result = await app.saveEntry({ day: '2026-12-28', description: '', minutes: 0 });

  expect(result).toEqual({
    ok: false,
    reason: 'invalid',
    problems: ['descriptionMissing', 'durationOutOfRange'],
  });
  expect(app.month('2026-12').days).toEqual([]);
  expect(files.log).toEqual([]);
});
