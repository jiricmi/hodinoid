# Hodinoid

Logging hours worked, per day, and showing per month how many hours were worked and how much to invoice. The invoice itself is made outside the app.

Each term is given Czech first, then English. Code uses the English term.

## Language

**Záznam / Entry**:
One stretch of work: a Day, a Description, and either a Time Range or a Duration.
_Avoid_: Record, log, task, session

**Popis / Description**:
A short free-text label of what the work was, usually two or three words (e.g. "server backend", "factory visit"). Not picked from a list.
_Avoid_: Task, note, title

**Den / Day**:
The calendar date an Entry belongs to: the date its work started, even when it ends after midnight.
_Avoid_: Work date, start date

**Časový úsek / Time Range**:
The start and end time of an Entry. An end at or before the start means the next day, so 23:00–01:00 is two hours on the Day of 23:00. Always shorter than 24 hours.
_Avoid_: Interval, shift, from–to

**Doba / Duration**:
How long an Entry's work took, in whole minutes. Derived from the Time Range when there is one, otherwise entered directly.
_Avoid_: Hours, length, time spent

**Měsíc / Month**:
A calendar month the user has opened for invoicing, holding its own Hourly Rate. Entries belong to the Month of their Day.
_Avoid_: Period, billing cycle, sheet

**Hodinová sazba / Hourly Rate**:
The amount charged per hour of Duration in one Month. A new Month starts with the previous Month's rate; changing it affects only that Month.
_Avoid_: Wage, price, tariff

**Výkaz / Timesheet**:
The PDF summary of one Month: its Entries, total Duration, Hourly Rate and Amount to Invoice. A basis for the invoice, not the invoice.
_Avoid_: Report, statement, invoice

**Částka k fakturaci / Amount to Invoice**:
A Month's total Duration in decimal hours, rounded to two places, times its Hourly Rate, rounded to two places (haléře, cents). Computed from the rounded hours so it matches an invoice written from the Timesheet. No VAT is added.
_Avoid_: Total, price, earnings
