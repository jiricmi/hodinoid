# Hodinoid

An Android app for people who work by the hour for one client and invoice once a month. It logs what you worked on and for how long, and at the end of the Month tells you the total Duration and the Amount to Invoice. The invoice itself you make elsewhere.

- A Month as a calendar, the selected Day's Entries below, the totals always in sight.
- An Entry is a Time Range or just a Duration. Night work past midnight and overlaps are handled.
- Each Month has its own Hourly Rate and can be marked Invoiced.
- Expenses are added to a Month's Amount to Invoice, Deductions taken off it.
- A Timesheet as a PDF, sent through the phone's share sheet.
- The data stays on the phone, with a Backup in a folder you pick after every change. No account, no cloud; the app doesn't even have the permission to use the network.
- Czech and English, light and dark.

| | | | |
|---|---|---|---|
| ![A Month in light](docs/screenshots/month-light.png) | ![The Entry form in light](docs/screenshots/entry-light.png) | ![A Month in dark](docs/screenshots/month-dark.png) | ![The Timesheet sheet in dark](docs/screenshots/timesheet-dark.png) |

The data in the screenshots is made up.

## Install

Download the APK from [Releases](https://github.com/jiricmi/hodinoid/releases/latest) on a 64-bit ARM phone with Android 7 or newer, open it and allow installing from that source. There is no store listing and the app doesn't update itself: install a newer APK over the old one, the data stays.

An app you built and signed with your own key can't be updated with the published APK, nor the other way round ([why](docs/adr/0003-installed-only-over-adb-with-own-key.md)).

## Building

To build the app yourself and install it over ADB, you need Linux on x86_64, [Nix](https://nixos.org/download/) with flakes enabled, and an Android phone with USB debugging allowed.

Build from a full git clone. A downloaded archive won't do, and a shallow clone gives a wrong version: the version code and the commit shown in Settings come from git.

```sh
git clone https://github.com/jiricmi/hodinoid.git
cd hodinoid
nix develop       # Node, JDKs, Android SDK and NDK; several GB the first time
npm ci            # again after every update of the repo
```

To just try it out, build the development app. It is called "Hodinoid dev", needs no signing key and keeps its data apart from the release app:

```sh
npm run build:dev && npm run install:dev
```

### Signing key

The release app is signed with your own key, kept outside the repo. Android takes an update only when it is signed with the same key, so make it once and keep it:

```sh
mkdir -p ~/.config/hodinoid
keytool -genkeypair -keystore ~/.config/hodinoid/release.jks -alias hodinoid \
  -keyalg RSA -keysize 4096 -validity 36500 -dname CN=Hodinoid
```

It asks for a new password. Put that into `~/.config/hodinoid/signing.env`, as it is, without quotes:

```
KEY_ALIAS=hodinoid
STORE_PASSWORD=<the password>
```

Then let nobody else read them:

```sh
chmod 600 ~/.config/hodinoid/release.jks ~/.config/hodinoid/signing.env
```

**Back up both files**, for example as attachments in a password manager. Without the key no update can be installed: you would have to uninstall the app, which deletes its data, and Restore from the Backup.

### Release

With the phone connected, on a clean `main`:

```sh
npm run release:android
```

It checks git, the key and the phone, runs the tests, builds the APK, checks it is signed with your key and installs it over the old version. The data stays. When anything is wrong it stops, and it never uninstalls the app. With several devices connected, pick one: `ANDROID_SERIAL=<serial> npm run release:android`.

To publish it on GitHub Releases:

1. Raise the version in a PR: `npm version <version> --no-git-tag-version`.
2. After the merge, on `main`, run `npm run release:android` and try the app on the phone.
3. Run `npm run release:publish`. It uploads that same APK to a draft release, once CI passed on the commit and the APK was built from it. It needs `gh auth login` done once; add `-- --dry-run` to only check and see the notes.
4. Edit the notes on GitHub and publish the draft. That creates the tag.

## Documentation

- [Glossary](GLOSSARY.md): what Entry, Month, Timesheet and the other terms mean
- [Spec of V1](https://github.com/jiricmi/hodinoid/issues/12)
- [Architecture decisions](docs/adr/)
- [Development](docs/agents/development.md): commands, layout, gotchas

## Licence

[MIT](LICENSE)
