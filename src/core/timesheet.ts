import { texts, type Texts } from '../texts';
import {
  formatAmount,
  formatDay,
  formatDecimal,
  formatDuration,
  formatExpenseOrDeduction,
  formatMonth,
  formatSignedAmount,
} from '../texts/format';
import type { DayView, EntryView, MonthView } from './app';
import { weekdayOf } from './calendar';
import type { ExpenseOrDeduction, MonthId, Settings } from './data';
import { amountToInvoice, decimalHours } from './money';

export const MAX_HEADER_LINES = 2;

/** The Timesheet header as typed, without blank lines and surrounding whitespace */
export const headerLines = (text: string): string[] =>
  text.split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean);

export const timesheetFileName = (month: MonthId, { language }: Settings) =>
  texts[language].timesheetFile(month);

/** A whole page, to be printed as it is. Page breaks and numbers are up to the printer. */
export function timesheetHtml(view: MonthView, settings: Settings): string {
  const t = texts[settings.language];
  const month = formatMonth(t, view.month);
  const hasExpensesOrDeductions = view.expensesAndDeductions.length > 0;
  return `<!doctype html>
<html lang="${settings.language}">
<head>
<meta charset="utf-8">
<title>${t.timesheetTitle}, ${month}</title>
<style>${STYLE}${hasExpensesOrDeductions ? EXPENSES_AND_DEDUCTIONS_STYLE : ''}</style>
</head>
<body>
<header>
<div><h1>${t.timesheetTitle}</h1><div>${month}</div></div>
${ownHeaderOf(settings)}
</header>
${view.days.length > 0 ? entriesTable(t, view) : ''}${hasExpensesOrDeductions ? expensesAndDeductionsTable(t, view, settings) : ''}<table class="totals">
${totalsOf(t, view, settings).join('\n')}
</table>
</body>
</html>`;
}

function ownHeaderOf({ timesheetHeader }: Settings): string {
  const [first, second] = headerLines(timesheetHeader).map(escape);
  if (!first) return '';
  return `<div class="own"><b>${first}</b>${second ? `<div class="muted">${second}</div>` : ''}</div>`;
}

function entriesTable(t: Texts, { days }: MonthView): string {
  return `<table class="entries">
<thead><tr><th class="date">${t.date}</th><th class="range number">${t.range}</th><th>${t.description}</th><th class="duration number">${t.duration}</th></tr></thead>
<tbody>
${days.flatMap((day) => rowsOf(t, day)).join('\n')}
</tbody>
</table>
`;
}

function rowsOf(t: Texts, { day, entries }: DayView): string[] {
  const weekend = weekdayOf(day) >= SATURDAY ? 'weekend' : '';
  return entries.map((entry, index) => {
    const first = index === 0;
    return `<tr class="${first ? 'day' : ''} ${weekend}"><td>${first ? formatDay(t, day) : ''}</td><td class="number">${rangeOf(entry)}</td><td>${escape(entry.description)}</td><td class="number">${formatDuration(entry.minutes)}</td></tr>`;
  });
}

const SATURDAY = 5;

function rangeOf(entry: EntryView): string {
  if (entry.start === undefined) return '<span class="muted">—</span>';
  const overnight = entry.endDay !== entry.day;
  return `${entry.start}–${entry.end}${overnight ? '<sup>+1</sup>' : ''}`;
}

function sectionName(t: Texts, expensesAndDeductions: ExpenseOrDeduction[]): string {
  const [kind, other] = new Set(expensesAndDeductions.map(({ kind }) => kind));
  return !kind || other ? t.expensesAndDeductions : t[`only_${kind}`];
}

function expensesAndDeductionsTable(t: Texts, { expensesAndDeductions }: MonthView, { currency }: Settings): string {
  const rows = expensesAndDeductions.map(
    (expenseOrDeduction) =>
      `<tr><td>${escape(expenseOrDeduction.description)}</td><td class="number">${formatExpenseOrDeduction(t, expenseOrDeduction, currency)}</td></tr>`,
  );
  return `<table class="entries expenses-and-deductions">
<thead><tr><th>${sectionName(t, expensesAndDeductions)}</th><th class="money number">${t.amount}</th></tr></thead>
<tbody>
${rows.join('\n')}
</tbody>
</table>
`;
}

function totalsOf(
  t: Texts,
  { totalMinutes, hourlyRate, amountForHours, expensesAndDeductions, amount }: MonthView,
  { currency }: Settings,
) {
  const row = (label: string, value: string, name = '') =>
    `<tr class="${name}"><td>${label}</td><td class="number">${value}</td></tr>`;
  const hours = formatDecimal(t, decimalHours(totalMinutes));
  const rows = [row(t.totalDuration, `${formatDuration(totalMinutes)} (${hours} h)`)];
  if (hourlyRate && amountForHours && amount) {
    rows.push(row(t.hourlyRate, `${formatAmount(t, hourlyRate, currency)}/h`));
    if (expensesAndDeductions.length > 0) {
      const sum = amountToInvoice('0.00', expensesAndDeductions);
      rows.push(
        row(t.forHours, formatAmount(t, amountForHours, currency)),
        row(sectionName(t, expensesAndDeductions), formatSignedAmount(t, sum, currency)),
      );
    }
    rows.push(row(t.amountToInvoice, formatAmount(t, amount, currency), 'amount'));
  }
  return rows;
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escape = (text: string) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]!);

/**
 * Variant G of the Timesheet prototype. Page numbers in the margin need WebView 131 or newer,
 * an older one leaves them out. The page brings no font: whoever prints it adds Barlow.
 */
const STYLE = `
@page {
  size: A4 portrait;
  margin: 15mm 15mm 18mm;
  @bottom-right { content: counter(page) " / " counter(pages); font: 8pt Barlow, sans-serif; color: #666 }
}
* { box-sizing: border-box }
html { print-color-adjust: exact; -webkit-print-color-adjust: exact }
body { margin: 0; font: 10pt/1.35 Barlow, sans-serif; color: #111; overflow-wrap: anywhere }
header { display: flex; justify-content: space-between; align-items: flex-end; gap: 10mm; border-bottom: 2px solid #111; padding-bottom: 3mm; margin-bottom: 4mm }
header > div { min-width: 0 }
.own { text-align: right }
h1 { margin: 0; font-size: 18pt }
table { border-collapse: collapse }
tr { break-inside: avoid }
th { text-align: left; font-weight: 700 }
.number { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap }
.muted { color: #666 }
.entries { width: 100%; table-layout: fixed }
.entries thead { display: table-header-group }
.entries th { border-bottom: 1px solid #111; padding: 1.5mm 2mm; font-size: 9pt }
.entries td { border-bottom: 1px solid #e4e4e4; padding: .9mm 2mm; vertical-align: top }
.entries .day td { border-top: 1px solid #bbb }
.entries .weekend td { background: #fde3e3 }
.date { width: 24mm }
.range { width: 28mm }
.duration { width: 22mm }
sup { font-size: 7pt; line-height: 0; color: #555 }
.totals { min-width: 85mm; margin: 5mm 0 0 auto; break-inside: avoid; break-before: avoid }
.totals td { padding: 1.2mm 2mm }
.totals .amount td { border-top: 2px solid #111; font-size: 12pt; font-weight: 700 }
`;

/** The table of Expenses and Deductions; its amounts make their column wider rather than overflow it */
const EXPENSES_AND_DEDUCTIONS_STYLE = `.expenses-and-deductions { table-layout: auto; margin-top: 6mm }
.money { width: 36mm }
`;
