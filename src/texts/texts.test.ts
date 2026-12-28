import { expect, test } from 'vitest';
import { texts } from './index';

test('every UI text exists in Czech and English', () => {
  expect(Object.keys(texts.cs).sort()).toEqual(Object.keys(texts.en).sort());
  for (const dictionary of [texts.cs, texts.en]) {
    for (const [key, text] of Object.entries<unknown>(dictionary)) {
      const present = typeof text === 'function' || (typeof text === 'string' && text.trim() !== '');
      expect(present, key).toBe(true);
    }
  }
});
