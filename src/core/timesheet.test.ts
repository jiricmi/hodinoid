import { expect, test } from 'vitest';
import type { App, DayView, EntryDraft, ExpenseOrDeductionDraft, Settings } from './index';
import { startApp } from './testing';

const MONTH = '2026-11';

async function timesheetOf(
  entries: EntryDraft[],
  {
    rate = '',
    expensesAndDeductions = [],
    settings = {},
  }: { rate?: string; expensesAndDeductions?: ExpenseOrDeductionDraft[]; settings?: Partial<Settings> } = {},
) {
  const { app } = await startApp();
  for (const entry of entries) expect((await app.saveEntry(entry)).ok).toBe(true);
  for (const draft of expensesAndDeductions) expect((await app.saveExpenseOrDeduction(MONTH, draft)).ok).toBe(true);
  await app.setHourlyRate(MONTH, rate);
  expect(await app.changeSettings(settings)).toEqual({ ok: true });
  return app.timesheet(MONTH)!;
}

/** The text of each cell, row by row; a superscript shows as `^` */
function rowsOf(html: string, table: 'entries' | 'entries expenses-and-deductions' | 'totals'): string[][] {
  const [, content = ''] = new RegExp(`<table class="${table}">(.*?)</table>`, 's').exec(html) ?? [];
  return [...content.matchAll(/<tr.*?<\/tr>/gs)].map(([row]) =>
    [...row.matchAll(/<t[dh].*?<\/t[dh]>/gs)].map(([cell]) => textOf(cell)),
  );
}

const textOf = (html: string) =>
  html.replace('<sup>', '^').replace(/<[^>]*>/g, '').replaceAll(' ', ' ').trim();

const meeting = { day: '2026-11-02', description: 'meeting', minutes: 90 };

test('one row per Entry, the Date only on the first row of each Day', async () => {
  const { html } = await timesheetOf([
    { day: '2026-11-12', description: 'deploy', start: '23:00', end: '01:30' },
    { day: '2026-11-12', description: 'meeting', minutes: 90 },
    { day: '2026-11-12', description: 'server backend', start: '08:00', end: '16:05' },
    { day: '2026-11-03', description: 'factory visit', start: '09:00', end: '10:00' },
    { day: '2026-12-01', description: 'another Month', minutes: 60 },
  ]);

  expect(rowsOf(html, 'entries')).toEqual([
    ['Datum', 'Od–do', 'Popis', 'Doba'],
    ['út 3. 11.', '09:00–10:00', 'factory visit', '1:00'],
    ['čt 12. 11.', '08:00–16:05', 'server backend', '8:05'],
    ['', '23:00–01:30^+1', 'deploy', '2:30'],
    ['', '—', 'meeting', '1:30'],
  ]);
});

test('user text is HTML-escaped', async () => {
  const description = `<b>R&D</b> "x" 'y' příliš žluťoučký kůň`;
  const escaped = '&lt;b&gt;R&amp;D&lt;/b&gt; &quot;x&quot; &#39;y&#39; příliš žluťoučký kůň';

  const entry = await timesheetOf([{ day: '2026-11-02', description, minutes: 60 }]);
  const expense = await timesheetOf([], { expensesAndDeductions: [{ kind: 'expense', description, amount: '1' }] });

  for (const { html } of [entry, expense]) {
    expect(html).toContain(escaped);
    expect(html).not.toContain('<b>R');
  }
});

test('rows of Saturdays and Sundays are marked for the tint', async () => {
  const { html } = await timesheetOf(
    [6, 7, 8, 9].map((date) => ({ ...meeting, day: `2026-11-0${date}`, description: `d${date}` })),
  );

  const weekend = [...html.matchAll(/<tr class="([^"]*)">.*?>(d\d)</g)]
    .filter(([, classes]) => classes!.split(' ').includes('weekend'))
    .map(([, , description]) => description);
  expect(weekend).toEqual(['d7', 'd8']);
});

/** 47:20 in all, the worked example in the spec */
const long = [
  { day: '2026-11-02', description: 'server backend', minutes: 20 * 60 },
  { day: '2026-11-03', description: 'server backend', minutes: 20 * 60 },
  { day: '2026-11-04', description: 'server backend', minutes: 7 * 60 + 20 },
];

test('totals with an Hourly Rate, in Czech', async () => {
  const { html, fileName } = await timesheetOf(long, { rate: '650' });

  expect(rowsOf(html, 'totals')).toEqual([
    ['Doba celkem', '47:20 (47,33 h)'],
    ['Hodinová sazba', '650,00 Kč/h'],
    ['Částka k fakturaci', '30 764,50 Kč'],
  ]);
  expect(fileName).toBe('vykaz-2026-11.pdf');
  expect(html).toContain('<html lang="cs">');
  expect(html).toContain('<h1>Výkaz práce</h1>');
  expect(html).toContain('Listopad 2026');
});

test('totals with an Hourly Rate, in English and another Currency', async () => {
  const { html, fileName } = await timesheetOf(long, {
    rate: '650',
    settings: { language: 'en', currency: 'EUR' },
  });

  expect(rowsOf(html, 'entries').slice(0, 2)).toEqual([
    ['Date', 'From–to', 'Description', 'Duration'],
    ['Mon 2 Nov', '—', 'server backend', '20:00'],
  ]);
  expect(rowsOf(html, 'totals')).toEqual([
    ['Total duration', '47:20 (47.33 h)'],
    ['Hourly Rate', '€650.00/h'],
    ['Amount to Invoice', '€30,764.50'],
  ]);
  expect(fileName).toBe('timesheet-2026-11.pdf');
  expect(html).toContain('<html lang="en">');
  expect(html).toContain('<h1>Timesheet</h1>');
  expect(html).toContain('November 2026');
});

test('without an Hourly Rate only the total Duration', async () => {
  const { html } = await timesheetOf([meeting]);
  expect(rowsOf(html, 'totals')).toEqual([['Doba celkem', '1:30 (1,50 h)']]);
});

test.each([
  [1, '0:01 (0,02 h)'],
  [20, '0:20 (0,33 h)'],
  [40, '0:40 (0,67 h)'],
])('%i min in decimal hours are rounded half up', async (minutes, total) => {
  const { html } = await timesheetOf([{ ...meeting, minutes }]);
  expect(rowsOf(html, 'totals')).toEqual([['Doba celkem', total]]);
});

test('no Timesheet of a Month with nothing in it, opened or not', async () => {
  const { app } = await startApp();
  expect(app.month(MONTH).hasTimesheet).toBe(false);
  expect(app.timesheet(MONTH)).toBe(null);

  await app.saveEntry(meeting);
  const [{ entries }] = app.month(MONTH).days as [DayView];
  await app.deleteEntry(entries[0]!.id);
  expect(app.month(MONTH)).toMatchObject({ opened: true, hasTimesheet: false });
  expect(app.timesheet(MONTH)).toBe(null);
});

test('an Entry, an Expense or a Deduction alone is enough for a Timesheet', async () => {
  for (const add of [
    (app: App) => app.saveEntry(meeting),
    (app: App) => app.saveExpenseOrDeduction(MONTH, fuel),
    (app: App) => app.saveExpenseOrDeduction(MONTH, advance),
  ]) {
    const { app } = await startApp();
    await add(app);
    expect(app.month(MONTH).hasTimesheet).toBe(true);
    expect(app.timesheet(MONTH)).not.toBe(null);
  }
});

test('the page is A4, numbered, and repeats the table header', async () => {
  const { html } = await timesheetOf([meeting]);

  expect(html).toMatch(/@page \{\s*size: A4 portrait;/);
  expect(html).toContain('@bottom-right { content: counter(page) " / " counter(pages);');
  expect(html).toContain('thead { display: table-header-group }');
});

/** What is on the right of the page's header */
const headerOf = (html: string) => /<\/h1>.*?<\/div><\/div>(.*?)<\/header>/s.exec(html)?.[1]?.trim();

test('the Timesheet header: first line bold, second grey, escaped', async () => {
  const { html } = await timesheetOf([meeting], {
    settings: { timesheetHeader: 'Jana Nováková & syn\nIČO <12345678>' },
  });
  expect(headerOf(html)).toBe(
    '<div class="own"><b>Jana Nováková &amp; syn</b><div class="muted">IČO &lt;12345678&gt;</div></div>',
  );
});

test('a Timesheet header of one line, or none', async () => {
  const one = await timesheetOf([meeting], { settings: { timesheetHeader: 'Jana Nováková' } });
  expect(headerOf(one.html)).toBe('<div class="own"><b>Jana Nováková</b></div>');

  const none = await timesheetOf([meeting]);
  expect(headerOf(none.html)).toBe('');
});

const fuel = { kind: 'expense', description: 'fuel', amount: '1240' } as const;
const advance = { kind: 'deduction', description: 'advance', amount: '3000' } as const;
const hotel = { kind: 'expense', description: 'hotel', amount: '3620,5' } as const;
const both = [fuel, advance, hotel];
const english = { language: 'en', currency: 'EUR' } as const;

test('Expenses and Deductions have their own table after the Entries, in the order of adding', async () => {
  const { html } = await timesheetOf([meeting], { expensesAndDeductions: both });

  expect(rowsOf(html, 'entries expenses-and-deductions')).toEqual([
    ['Výdaje a srážky', 'Částka'],
    ['fuel', '+1 240,00 Kč'],
    ['advance', '−3 000,00 Kč'],
    ['hotel', '+3 620,50 Kč'],
  ]);
  const tables = [...html.matchAll(/<table class="([^"]*)">/g)].map(([, name]) => name);
  expect(tables).toEqual(['entries', 'entries expenses-and-deductions', 'totals']);

  const inEnglish = await timesheetOf([meeting], { expensesAndDeductions: both, settings: english });
  expect(rowsOf(inEnglish.html, 'entries expenses-and-deductions')).toEqual([
    ['Expenses and Deductions', 'Amount'],
    ['fuel', '+€1,240.00'],
    ['advance', '−€3,000.00'],
    ['hotel', '+€3,620.50'],
  ]);
});

test.each([
  { expensesAndDeductions: both, cs: 'Výdaje a srážky', en: 'Expenses and Deductions' },
  { expensesAndDeductions: [fuel, hotel], cs: 'Výdaje', en: 'Expenses' },
  { expensesAndDeductions: [advance], cs: 'Srážky', en: 'Deductions' },
])('the section name follows the kinds in the Month: $en', async ({ expensesAndDeductions, cs, en }) => {
  const czech = await timesheetOf([meeting], { expensesAndDeductions });
  expect(rowsOf(czech.html, 'entries expenses-and-deductions')[0]).toEqual([cs, 'Částka']);

  const inEnglish = await timesheetOf([meeting], { expensesAndDeductions, settings: english });
  expect(rowsOf(inEnglish.html, 'entries expenses-and-deductions')[0]).toEqual([en, 'Amount']);
});

test('the totals show how the Amount to Invoice came about', async () => {
  const { html } = await timesheetOf(long, { rate: '650', expensesAndDeductions: both });
  expect(rowsOf(html, 'totals')).toEqual([
    ['Doba celkem', '47:20 (47,33 h)'],
    ['Hodinová sazba', '650,00 Kč/h'],
    ['Za hodiny', '30 764,50 Kč'],
    ['Výdaje a srážky', '+1 860,50 Kč'],
    ['Částka k fakturaci', '32 625,00 Kč'],
  ]);

  const inEnglish = await timesheetOf(long, { rate: '650', expensesAndDeductions: both, settings: english });
  expect(rowsOf(inEnglish.html, 'totals')).toEqual([
    ['Total duration', '47:20 (47.33 h)'],
    ['Hourly Rate', '€650.00/h'],
    ['For the hours', '€30,764.50'],
    ['Expenses and Deductions', '+€1,860.50'],
    ['Amount to Invoice', '€32,625.00'],
  ]);
});

test('the Amount to Invoice may be below zero', async () => {
  const month = { rate: '650', expensesAndDeductions: [{ ...advance, amount: '1021' }] };
  const hour = [{ ...meeting, minutes: 60 }];

  const { html } = await timesheetOf(hour, month);
  expect(rowsOf(html, 'totals').slice(2)).toEqual([
    ['Za hodiny', '650,00 Kč'],
    ['Srážky', '−1 021,00 Kč'],
    ['Částka k fakturaci', '−371,00 Kč'],
  ]);

  const inEnglish = await timesheetOf(hour, { ...month, settings: english });
  expect(rowsOf(inEnglish.html, 'totals').slice(2)).toEqual([
    ['For the hours', '€650.00'],
    ['Deductions', '−€1,021.00'],
    ['Amount to Invoice', '−€371.00'],
  ]);
});

test('Expenses and Deductions that cancel out have no sign', async () => {
  const { html } = await timesheetOf([meeting], {
    rate: '650',
    expensesAndDeductions: [fuel, { ...advance, amount: '1240' }],
  });
  expect(rowsOf(html, 'totals')[3]).toEqual(['Výdaje a srážky', '0,00 Kč']);
});

test('without an Hourly Rate the new table is there, the totals have only the total Duration', async () => {
  const { html } = await timesheetOf([meeting], { expensesAndDeductions: both });
  expect(rowsOf(html, 'entries expenses-and-deductions')).toHaveLength(4);
  expect(rowsOf(html, 'totals')).toEqual([['Doba celkem', '1:30 (1,50 h)']]);

  const inEnglish = await timesheetOf([meeting], { expensesAndDeductions: both, settings: english });
  expect(rowsOf(inEnglish.html, 'entries expenses-and-deductions')).toHaveLength(4);
  expect(rowsOf(inEnglish.html, 'totals')).toEqual([['Total duration', '1:30 (1.50 h)']]);
});

test('a Month with only an Expense or a Deduction has a Timesheet without the Entries table', async () => {
  const { html } = await timesheetOf([], { rate: '650', expensesAndDeductions: [fuel] });
  expect(html).not.toContain('<table class="entries">');
  expect(rowsOf(html, 'entries expenses-and-deductions')).toEqual([['Výdaje', 'Částka'], ['fuel', '+1 240,00 Kč']]);
  expect(rowsOf(html, 'totals')).toEqual([
    ['Doba celkem', '0:00 (0,00 h)'],
    ['Hodinová sazba', '650,00 Kč/h'],
    ['Za hodiny', '0,00 Kč'],
    ['Výdaje', '+1 240,00 Kč'],
    ['Částka k fakturaci', '1 240,00 Kč'],
  ]);

  const inEnglish = await timesheetOf([], { rate: '650', expensesAndDeductions: [advance], settings: english });
  expect(inEnglish.html).not.toContain('<table class="entries">');
  expect(rowsOf(inEnglish.html, 'entries expenses-and-deductions')).toEqual([
    ['Deductions', 'Amount'],
    ['advance', '−€3,000.00'],
  ]);
  expect(rowsOf(inEnglish.html, 'totals')).toEqual([
    ['Total duration', '0:00 (0.00 h)'],
    ['Hourly Rate', '€650.00/h'],
    ['For the hours', '€0.00'],
    ['Deductions', '−€3,000.00'],
    ['Amount to Invoice', '−€3,000.00'],
  ]);
});

test('without an Expense or Deduction there is nothing of them in the page', async () => {
  for (const settings of [{}, english]) {
    const { html } = await timesheetOf([meeting], { rate: '650', settings });
    expect(html).not.toMatch(/expenses-and-deductions|money/);
    expect(rowsOf(html, 'totals')).toHaveLength(3);
  }
});
