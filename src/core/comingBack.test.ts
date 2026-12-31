import { expect, test } from 'vitest';
import { returnsToToday } from './index';

test('back under an hour the screen stays where it was', () => {
  expect(returnsToToday(new Date(2026, 11, 28, 10, 0), new Date(2026, 11, 28, 10, 59, 59))).toBe(false);
});

test('back after an hour or more it goes to today', () => {
  expect(returnsToToday(new Date(2026, 11, 28, 10, 0), new Date(2026, 11, 28, 11, 0))).toBe(true);
  expect(returnsToToday(new Date(2026, 11, 28, 10, 0), new Date(2026, 11, 28, 17, 30))).toBe(true);
});

test('back on another date it goes to today, even within an hour', () => {
  expect(returnsToToday(new Date(2026, 11, 28, 23, 50), new Date(2026, 11, 29, 0, 5))).toBe(true);
});
