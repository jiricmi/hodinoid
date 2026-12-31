# Hodinoid

Logging hours worked, per day, and showing per month how many hours were worked and how much to invoice. The invoice itself is made outside the app.

Each term is given Czech first, then English. Code uses the English term.

## Language

**Záznam / Entry**:
One stretch of work, done or still ahead: a Day, a Description, and either a Time Range or a Duration. Its Day is at the latest the last one of the next Month. An Entry on a future Day is no different: it counts at once and is never confirmed.
_Avoid_: Record, log, task, session, plan

**Popis / Description**:
A short free-text label of what the work was, usually two or three words (e.g. "server backend", "factory visit"). Not picked from a list.
_Avoid_: Task, note, title

**Den / Day**:
The calendar date an Entry belongs to: the date its work starts, even when it ends after midnight.
_Avoid_: Work date, start date

**Časový úsek / Time Range**:
The start and end time of an Entry. An end before the start means the next day, so 23:00–01:00 is two hours on the Day of 23:00. Always shorter than 24 hours.
_Avoid_: Interval, shift, from–to

**Doba / Duration**:
How long an Entry's work took, in whole minutes: more than zero, less than 24 hours. Derived from the Time Range when there is one (the difference on the clock, ignoring daylight saving changes), otherwise entered directly.
_Avoid_: Hours, length, time spent

**Měsíc / Month**:
A calendar month opened for invoicing, holding its own Hourly Rate. It opens with the first Entry whose Day falls in it and stays open after its last Entry is deleted. Entries belong to the Month of their Day.
_Avoid_: Period, billing cycle, sheet

**Hodinová sazba / Hourly Rate**:
The amount charged per hour of Duration in one Month, in the Currency. A new Month starts with the rate of the closest earlier Month, or with none if there is no earlier Month; changing it affects only that Month, and the next one if that has not begun yet and still has the rate taken over.
_Avoid_: Wage, price, tariff

**Výkaz / Timesheet**:
The PDF summary of one Month: its Entries, total Duration, Hourly Rate and Amount to Invoice. A basis for the invoice, not the invoice.
_Avoid_: Report, statement, invoice

**Částka k fakturaci / Amount to Invoice**:
A Month's total Duration times its Hourly Rate. No VAT is added. None while the Month has no Hourly Rate.
_Avoid_: Total, price, earnings

**Vyfakturováno / Invoiced**:
A mark on a Month saying its invoice has been made. It does not lock the Month; editing it only warns.
_Avoid_: Closed, locked, paid

**Měna / Currency**:
The one currency all amounts are shown in: CZK, EUR or USD. Only a label: changing it converts nothing.
_Avoid_: Money, unit

**Záloha / Backup**:
A copy, in a folder the user picked, of everything in the app: all Entries, Months and Settings. Kept up to date after every change. The app's own data is the original.
_Avoid_: Export, sync, save

**Obnova / Restore**:
Replacing everything in the app with the content of a Backup. Never merges the two.
_Avoid_: Import, load, merge
