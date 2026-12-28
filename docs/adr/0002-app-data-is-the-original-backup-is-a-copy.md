# The app's own JSON file is the original, the Backup is a copy

All data lives in one JSON file in the app's private storage, replaced whole on every change (temporary file, then rename). After each change a full copy goes to a folder the user picked. The Backup is never read except on Restore, which replaces everything and never merges. The data is a few hundred Entries a year for one user, so rewriting it whole is cheap, one format serves both files, and a broken or missing Backup alone never loses data.

## Considered Options

- **SQLite**: the usual choice, but a second format next to the JSON Backup, for a data size that doesn't need it. Rejected.
- **The file in the picked folder as the only copy**: no duplication, but writes there can't be made atomic, and the folder can be moved or deleted. Rejected.
- **Merging on Restore**: needs change tracking and conflict rules. Rejected; the replaced side is saved as the previous Backup instead.
- **Android auto backup** (`allowBackup`, on by default in Expo): off. It could bring back old app data, install ID included, after a reinstall; the app would then take a newer Backup for its own and overwrite it without asking.

## Consequences

- The Backup is two files, current and previous, because an interrupted write can damage one.
- If the phone is lost, only what is in the Backup folder is left, and only if the user syncs that folder elsewhere.
- Entries have UUIDs, so a server can be added later without renumbering.
