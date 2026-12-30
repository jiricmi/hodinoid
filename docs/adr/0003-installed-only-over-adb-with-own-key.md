# Installed over ADB or from GitHub Releases, signed with a key outside the repo

V1 has no store listing. One command on the dev machine builds, checks and installs it over ADB; a second one uploads the same signed APK to a draft GitHub Release, published by hand. (Originally ADB only; publishing the APK was added with 1.0.0.) The APK is signed with an own key kept outside the public repo and handed to Gradle from the environment. The app ID and the key together identify the app to Android: changing either means a new install, so both are fixed from the first release.

## Considered Options

- **Debug key**: no setup, but it is per machine and easily regenerated, after which updates stop installing. Rejected.
- **Google Play**: accounts, reviews and support for an app with no other users yet. Rejected for V1; possible later with the same key.
- **Build and sign in GitHub Actions**: the key would have to be in GitHub Secrets, and whoever gets it can sign a false update; replacing it means a new install on every phone. Rejected; CI only builds with a throwaway key.

## Consequences

- Published APKs must be signed with the same key, or phones that have the app refuse the update.
- `versionCode` is the commit count of `main`, so the history of `main` must never be rewritten to fewer commits.
- Without the key the release script fails, because plain Gradle would silently sign with the debug key.
- A lost key means uninstall, install with a new key, Restore from the Backup. The key needs its own copy in a password manager.
