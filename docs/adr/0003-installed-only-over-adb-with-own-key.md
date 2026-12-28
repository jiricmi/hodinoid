# Installed only over ADB, signed with a key outside the repo

V1 has no store listing and no published APK: one command on the dev machine builds, checks and installs it over ADB. The APK is signed with an own key kept outside the public repo and handed to Gradle from the environment. The app ID and the key together identify the app to Android: changing either means a new install, so both are fixed from the first release.

## Considered Options

- **Debug key**: no setup, but it is per machine and easily regenerated, after which updates stop installing. Rejected.
- **Google Play or APKs on GitHub Releases**: accounts, reviews and support for an app with no other users yet. Rejected for V1; possible later with the same key.

## Consequences

- `versionCode` is the commit count of `main`, so the history of `main` must never be rewritten to fewer commits.
- Without the key the release script fails, because plain Gradle would silently sign with the debug key.
- A lost key means uninstall, install with a new key, Restore from the Backup. The key needs its own copy in a password manager.
