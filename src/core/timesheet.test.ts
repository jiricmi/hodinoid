import { expect, test } from 'vitest';
import type { EntryDraft, Settings } from './index';
import { startApp } from './testing';

const MONTH = '2026-11';

async function timesheetOf(
  entries: EntryDraft[],
  { rate = '', settings = {} }: { rate?: string; settings?: Partial<Settings> } = {},
) {
  const { app } = await startApp();
  for (const entry of entries) expect((await app.saveEntry(entry)).ok).toBe(true);
  await app.setHourlyRate(MONTH, rate);
  expect(await app.changeSettings(settings)).toEqual({ ok: true });
  return app.timesheet(MONTH)!;
}

/** The text of each cell, row by row; a superscript shows as `^` */
function rowsOf(html: string, table: 'entries' | 'totals'): string[][] {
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
  const { html } = await timesheetOf([
    { day: '2026-11-02', description: `<b>R&D</b> "x" 'y' příliš žluťoučký kůň`, minutes: 60 },
  ]);

  expect(html).toContain('&lt;b&gt;R&amp;D&lt;/b&gt; &quot;x&quot; &#39;y&#39; příliš žluťoučký kůň');
  expect(html).not.toContain('<b>R');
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

test('no Timesheet without Entries', async () => {
  const { app } = await startApp();
  expect(app.timesheet(MONTH)).toBe(null);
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
