import { expect, test } from 'vitest';
import { formatAmount, formatExpenseOrDeduction, formatMoment, formatSignedAmount } from './format';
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

test.each([
  ['cs', 'CZK', '-371.00', '−371,00 Kč'],
  ['cs', 'EUR', '-1371.00', '−1 371,00 €'],
  ['cs', 'USD', '-0.05', '−0,05 US$'],
  ['cs', 'CZK', '6200.00', '6 200,00 Kč'],
  ['cs', 'CZK', '0.00', '0,00 Kč'],
  ['en', 'CZK', '-371.00', '−CZK 371.00'],
  ['en', 'EUR', '-371.00', '−€371.00'],
  ['en', 'USD', '-1234567.89', '−US$1,234,567.89'],
  ['en', 'EUR', '6200.00', '€6,200.00'],
  ['en', 'EUR', '0.00', '€0.00'],
] as const)('an Amount to Invoice in %s and %s: %s is %s', (language, currency, amount, text) => {
  expect(formatAmount(texts[language], amount, currency)).toBe(text.replaceAll(' ', '\u00a0'));
});

test.each([
  ['cs', 'CZK', '6200.00', '+6 200,00 Kč'],
  ['cs', 'EUR', '398.50', '+398,50 €'],
  ['cs', 'USD', '-123456.00', '−123 456,00 US$'],
  ['cs', 'CZK', '0.00', '0,00 Kč'],
  ['en', 'CZK', '-3000.00', '−CZK 3,000.00'],
  ['en', 'EUR', '6200.00', '+€6,200.00'],
  ['en', 'USD', '0.05', '+US$0.05'],
  ['en', 'EUR', '0.00', '€0.00'],
] as const)('an amount with its sign in %s and %s: %s is %s', (language, currency, amount, text) => {
  expect(formatSignedAmount(texts[language], amount, currency)).toBe(text.replaceAll(' ', '\u00a0'));
});

test('an Expense has a plus, a Deduction a minus', () => {
  const written = (kind: 'expense' | 'deduction') =>
    formatExpenseOrDeduction(texts.en, { kind, amount: '3000.00' }, 'EUR');
  expect(written('expense')).toBe('+€3,000.00');
  expect(written('deduction')).toBe('−€3,000.00');
});
