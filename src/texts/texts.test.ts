import { expect, test } from 'vitest';
import { formatMoment } from './format';
import { texts } from './index';

test('a moment is shown in the phone’s time zone', () => {
  expect(formatMoment(texts.en, '2026-12-28T23:05:00Z')).toBe('Tue 29 Dec 0:05');
  expect(formatMoment(texts.cs, '2026-12-28T17:20:00Z')).toBe('po 28. 12. 18:20');
});

test('every UI text exists in Czech and English', () => {
  expect(Object.keys(texts.cs).sort()).toEqual(Object.keys(texts.en).sort());
  for (const dictionary of [texts.cs, texts.en]) {
    for (const [key, text] of Object.entries<unknown>(dictionary)) {
      const present = typeof text === 'function' || (typeof text === 'string' && text.trim() !== '');
      expect(present, key).toBe(true);
    }
  }
});
