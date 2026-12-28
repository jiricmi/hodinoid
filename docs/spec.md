# Hodinoid V1 spec

A mobile app for logging Entries and showing, per Month, the total Duration and the Amount to Invoice, with a Timesheet PDF. The invoice itself is made elsewhere.

Terms are defined in [`GLOSSARY.md`](../GLOSSARY.md). Decisions and their reasons are in [`docs/adr/`](adr/) and in the tickets of the [map](https://github.com/jiricmi/hodinoid/issues/1). Where a ticket and this spec differ, this spec wins.

## Scope

In: one client, Android phone, Czech and English UI, light and dark.

Out: several clients, making the invoice, server or sync, automatic cloud backup, CSV export, statistics beyond the per-Month totals, app stores. iOS may come later; nothing should rule it out needlessly.

## Domain rules

### Entry

- Has a Day, a Description, and either a Time Range or a Duration.
- **Day**: today or earlier. Today's Entry may end later than now.
- **Description**: required, surrounding whitespace trimmed, at most 100 characters.
- **Duration**: whole minutes, 0:01 to 23:59, in both modes.
- **Time Range**: an end earlier than the start means the next day. An end equal to the start is an error.
- Duration of a Time Range is the difference on the clock. Daylight saving changes are ignored: 23:00–06:00 is always 7:00. Days and times are stored without a time zone.
- An Entry crossing midnight counts whole to the Day (and Month) it started on.
- **Overlap**: two Time Ranges sharing at least one minute, also across Days and Months. Touching ranges don't overlap; Duration-only Entries never do. Overlap only warns.
- Order within a Day: by start time, Duration-only Entries last.

### Month

- Opens automatically with the first Entry whose Day falls in it. Stays open, with its Hourly Rate, after its last Entry is deleted.
- A new Month takes the Hourly Rate of the closest earlier Month, or none if there is no earlier one. Changing the rate affects only that Month.
- **Hourly Rate**: greater than 0, at most 2 decimal places, comma or point accepted. Can be cleared.
- **Invoiced**: a mark, not a lock. While it is set, a confirm ("This Month is invoiced, save anyway?") precedes adding, editing or deleting an Entry and changing the Hourly Rate. Moving an Entry between Months asks if either is Invoiced. Deleting shows one dialog covering both the delete and the warning. The mark stays set after the change.

### Amount to Invoice

Computed in integers, rounding half up:

1. total minutes → decimal hours rounded to 2 places
2. × Hourly Rate → rounded to 2 places

Always shown with 2 decimals, the same number everywhere. Example: 47:20 at 650 → 47.33 h → 30 764.50. No Hourly Rate, no Amount.

### Settings

| Setting | Values | Default |
|---|---|---|
| Backup folder | folder on the phone | none |
| Currency | CZK, EUR, USD; a label, converts nothing | CZK |
| Timesheet header | free text, at most 2 lines | empty |
| Time step | 1, 5, 15 min | 5 min |
| Language | Czech, English | Czech if the phone is in Czech, otherwise English |

## Screens

One screen, no tabs; everything else is a bottom sheet over it. Layout and look: [visual style prototype](https://github.com/jiricmi/hodinoid/blob/prototype/visual-style/prototypes/style/index.html), open with `?variant=C&view=both`. The prototype shows the look; this spec holds the behaviour.

### First run

"Pick a Backup folder", with "Not now". Nothing else is asked. What happens with the picked folder: see [Backup](#backup-and-restore).

### Month screen

- **Top**: Month title (opens the Month list), ‹ to the earlier calendar month, › to the later one, not past the current one. ‹ also reaches months that are not opened yet, for back-filling; looking at one doesn't open it.
- **Backup banner** under the title when needed, at most one.
- **Calendar**: weeks start on Monday. Each Day shows its date and total Duration; future Days are disabled. A Day with an overlapping Entry carries a `!` badge.
- **Selected Day**: its Entries and "+ Add Entry". Tapping an Entry edits it. Overnight ends carry a superscript `+1`. On entering a Month the selected Day is today in the current Month, otherwise the last Day with an Entry, otherwise the 1st.
- **Bottom bar**: Settings, the Month's total Duration and Amount to Invoice, Timesheet. Tapping the totals also opens the Timesheet sheet.

| State | Bottom bar |
|---|---|
| Month not opened | `0:00`, no Amount, no "Enter rate" |
| Opened, no Hourly Rate | total Duration, "Enter rate" in place of the Amount |
| Opened, with Hourly Rate | total Duration and Amount |

No special text for empty states.

### Month list

Opened Months only, newest first: total Duration, Amount ("—" without a rate), Invoiced mark. Tapping one goes to it.

### Entry form

- **Day**: chips Today / Yesterday / Other (date picker). Default: the Day selected in the calendar.
- **Description**: text field; under it up to 6 recently used Descriptions, most recent first, filtered as you type. Tapping one fills the field.
- **Mode**: "From – to" / "Duration only"; the last used one is remembered.
- **Time**: scroll wheels, minutes by the time step. A stored minute off the step is added to the wheel, so opening and saving an Entry never rounds it.
- **Defaults**: start = latest end among that Day's Time Ranges that don't cross midnight, else 8:00. End = now rounded down to the step if the Day is today and that is at least one step after the start, else start + 1 h. Duration = 1:00.
- **Under the wheels**: the derived Duration; for overnight Entries also when it ends and which Day it counts to; the overlap warning naming the Entries; or the error.
- Save is disabled while the Entry is invalid.
- **Delete** in the edit form, with a confirm.
- Saving moves the Month screen to the Entry's Month and Day.

### Timesheet sheet

Total Duration and Amount, Hourly Rate (editable), Invoiced (toggle), "Share PDF". Sharing is disabled without Entries. In a Month not opened yet, Hourly Rate and Invoiced are disabled too.

### Settings sheet

Folding rows in the order of the table above. Backup shows the folder, the last successful write, "Change folder" and "Restore from Backup…". At the bottom: version, version code and commit, `1.0.0 (123, 768c7db)`.

## Visual style

"Print": Swiss-poster look, big condensed numbers, heavy rules, one accent colour.

| Token | Dark | Light |
|---|---|---|
| background | `#1b1b1a` | `#f3ede0` |
| raised surface | `#2d2d2b` | `#e6dece` |
| line | `#474743` | `#c9bfab` |
| text | `#f4eee1` | `#1c1a16` |
| muted text | `#aaa598` | `#625c50` |
| accent | `#ff7038` | `#b03c0c` |
| text on accent | `#1b0a02` | `#fff8ec` |
| warning, text on fill | `#f7e463` on `#3d3a12` | `#574c00` on `#fbf1a9` |
| error, text on fill | `#ffb3c1` on `#54182a` | `#a30f35` on `#ffdde3` |

- Light or dark follows the phone. Text contrast at least 4.5:1.
- **A Day's total Duration grows with the hours**: up to 2 h 16 px regular, up to 4 h 19 px, up to 6 h 22 px, more 25 px; above 4 h in the accent colour. The selected Day is filled with the accent.
- **Type**: Barlow Condensed for titles, numbers and buttons; Barlow for running text; tabular figures. Both bundled.
- **Shape**: square corners, no cards or shadows, thin lines between rows, 4 px rules between sections. Bottom bar in solid accent.
- **Icons**: Lucide, stroke 2.6, square ends. App icon: a bold H on orange.

## Timesheet PDF

Look: variant G of the [Timesheet prototype](https://github.com/jiricmi/hodinoid/blob/prototype/timesheet-pdf/prototypes/timesheet/index.html). HTML printed to PDF, shared through the share sheet.

- A4 portrait. Title and Month on the left, the Timesheet header on the right (first line bold, second grey).
- One row per Entry: Date | From–to | Description | Duration (`h:mm`). The Date only on the first row of each Day. "—" in From–to for Duration-only Entries, superscript `+1` for overnight ends. Saturday and Sunday rows light red. The table header repeats on every page.
- Totals at the end: Total duration `48:30 (48,50 h)`, Hourly Rate, Amount to Invoice in bold. Without a rate only Total duration.
- Footer: page number only, `1 / 2`.
- Language and number format follow the UI.
- File name `vykaz-YYYY-MM.pdf` in Czech, `timesheet-YYYY-MM.pdf` in English.
- User text is HTML-escaped.

## Data and storage

See [ADR 0002](adr/0002-app-data-is-the-original-backup-is-a-copy.md).

- One JSON file in the app's private storage, in the same format as the Backup. Written to a temporary file, then renamed over the old one.
- A change is done once this file is written; the Backup follows. If this write fails, the user is told and the change is not shown as saved.
- Entries have a UUID.
- Kept outside the data file and never backed up: the picked folder, the last successful Backup time, the last used Entry form mode.

```json
{
  "formatVersion": 1,
  "installId": "uuid",
  "writtenAt": "2026-12-28T17:20:00Z",
  "settings": { "language": "cs", "currency": "CZK", "timeStep": 5, "timesheetHeader": "" },
  "months": [{ "month": "2026-12", "hourlyRate": "650.00", "invoiced": false }],
  "entries": [
    { "id": "uuid", "day": "2026-12-21", "description": "server backend", "start": "23:00", "end": "01:00" },
    { "id": "uuid", "day": "2026-12-22", "description": "meeting", "minutes": 90 }
  ]
}
```

`hourlyRate` is a decimal string or `null`. An Entry has either `start` and `end`, or `minutes`.

If an app update changes the format, the app keeps a copy of the old file in its private storage before converting.

## Backup and Restore

### Files

- `hodinoid-backup.json`: overwritten after every change.
- `hodinoid-backup-previous.json`: before the first change of a day, gets the app's data as it was before that change.
- Writes must truncate: `file.open('wt')` + `writeBytesSync`. `File.write()` leaves the old tail in a file that gets shorter.

### Picking a folder

Nothing is written before the folder is checked for a Backup. "Empty" means no Entries and no Months.

| App | Folder | What happens |
|---|---|---|
| any | no Backup | start writing |
| empty | Backup | show its date and Entry count; offer Restore or another folder |
| has data | Backup from this install (same install ID) | carry on writing, no question |
| has data | Backup from another install | show both sides (Entry count, last change); offer Restore, keep the app's data, or another folder |

### Restore

- Replaces everything, Settings included; never merges. The app keeps its own install ID.
- Also from Settings: pick one of the two files (date, Entry count), then confirm.
- The replaced side is first saved to `hodinoid-backup-previous.json`: the app's data on Restore, the folder's Backup on "keep the app's data". The chosen Backup is read into memory before that save. If the save fails, nothing is replaced. That day's daily copy is then skipped. An empty app saves nothing.
- The file is fully validated before anything is replaced.

### Problems

- **Backup off**: a quiet banner, leads to picking a folder.
- **Write failed, folder moved or deleted**: a lasting banner, "Backup failed, last backed up on …", with "Try again" and "Pick another folder". Retried on every change and app start; gone only after a successful write. No dialogs or notifications.
- **Unreadable file** when picking or restoring: say so, offer the other file. Both unreadable: only another folder, nothing overwritten. Routine writes to the app's own folder just overwrite a damaged file.
- **Newer format version**: refused ("Update the app first"), not overwritten. **Older**: converted on Restore.

## Build and release

See [ADR 0001](adr/0001-expo-built-locally-without-expo-services.md) and [ADR 0003](adr/0003-installed-only-over-adb-with-own-key.md).

- Nix dev shell with Node, JDK 21 and JDK 17, Android SDK and NDK, `EXPO_NO_TELEMETRY=1`, `EXPO_OFFLINE=1`. Both JDKs listed in `org.gradle.java.installations.paths`, `org.gradle.java.installations.auto-download=false`. Working versions: [phone check](https://github.com/jiricmi/hodinoid/issues/7).
- `android/` is generated and ignored in git. Native changes go through the app config or a config plugin.
- App ID `io.github.jiricmi.hodinoid`. Development build: `io.github.jiricmi.hodinoid.dev`, "Hodinoid dev", with its own Backup folder.
- `allowBackup` is `false`.
- The release build blocks the `INTERNET` permission (`android.blockedPermissions`); the development build keeps it. If the release app can't work without it, keep the permission and note it in ADR 0001.
- `version` by hand, from `1.0.0`; `versionCode` from `git rev-list --count HEAD`.
- Signing: `~/.config/hodinoid/release.jks` and `signing.env` (mode 600), passed to Gradle as `ORG_GRADLE_PROJECT_android.injected.signing.*`.

`npm run release:android`:

1. Check: clean git on `main`, key present, phone connected.
2. Tests and type check.
3. `expo prebuild --clean`, release build (`arm64-v8a`).
4. Check the APK is signed with the release key.
5. `adb install -r`. On a signature mismatch fail; never uninstall.

## Repo presentation

- `README.md`: what the app does, screenshots with made-up data, how to build, how to set up the signing key, links to the glossary, ADRs and this spec.
- `LICENSE`: MIT.
- No personal details anywhere, screenshots included.

## Acceptance criteria

Automated tests:

- [ ] Duration, overnight, overlap (also across Days and Months), ordering, Amount rounding.
- [ ] Month opening and Hourly Rate inheritance, including back-filling before all Months.
- [ ] Validation, conversion and refusal of Backup files; every row of the folder table; the replaced side saved first.
- [ ] Every UI text exists in Czech and English.

On the phone:

- [ ] Restore after uninstall and reinstall returns the pre-uninstall data.
- [ ] The Backup folder still works after an app restart and after a phone restart.
- [ ] A Backup that got shorter is valid JSON.
- [ ] Deleting the Backup folder shows the failure banner and loses nothing; picking another folder clears it.
- [ ] A Timesheet over 2 pages has correct Czech, a repeated header, tinted weekends and page numbers `1 / 2`. (Page numbers were not tried in the phone check; `numberOfPages` from `expo-print` is wrong.)
- [ ] The release app works without the `INTERNET` permission, PDF sharing included.
- [ ] The release APK is signed with the release key (`apksigner verify --print-certs`).
- [ ] A release build works with no JDK previously downloaded by Gradle.
- [ ] `adb install -r` of a newer version keeps the data.
- [ ] The development and release apps run side by side with separate data.
- [ ] Light and dark, Czech and English: nothing cut off on any screen.
