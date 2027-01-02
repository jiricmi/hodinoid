# Development

Everything runs in the Nix dev shell (`nix develop`, or one-off `nix develop -c <command>`). First entry downloads several GB; run it and Gradle in the background.

| Command | Does |
|---|---|
| `npm ci` | install packages, first thing in a new worktree |
| `npm test` | app core tests and the text dictionary check |
| `npm run typecheck` | `tsc` |
| `npm run build:dev` | generate `android/`, build the debug APK (`arm64-v8a`) |
| `npm run install:dev` | install and launch it on the phone over ADB |
| `npm run release:android` | check, build, sign and install the release app (`scripts/release-android.mjs`), see `README.md`; needs the user's signing key |
| `npm run release:publish` | upload that APK to a draft GitHub Release (`scripts/release-publish.mjs`); `-- --dry-run` only checks and prints the notes |

The debug APK holds its JS bundle, so it runs without a dev server; `npm start` with `adb reverse tcp:8081 tcp:8081` adds live reload.

## CI

`.github/workflows/ci.yml` runs on PRs and pushes to `main`, and by hand. `checks` runs the tests and the type check. `android` builds the release variant in the Nix dev shell with a throwaway key, only when native files changed (the path list is in `checks`; extend it when native code gets a new place). It proves the app builds, not that it runs. No secrets, nothing is published. Actions are pinned to commit SHAs.

## Layout

- `src/core/`: the app core, no React Native or Expo imports. `index.ts` is its interface; `testing.ts` starts it with faked edges. Tests use only these two.
- `src/adapters/`: the real edges.
- `modules/backup-folder/`: our own Android module (Kotlin) for files in a picked folder, linked by Expo on its own. `expo-file-system` reports a folder it can't list as empty and can't tell a file's name from every provider.
- `src/texts/`: every UI text, Czech and English, and number formats. Plain TypeScript, the core may use it.
- Restore: `src/core/format.ts` converts and validates a file, `src/core/undo.ts` puts the previous Backup back when a Restore didn't finish. `PowerCut` in `testing.ts` breaks any step of a write; `restore.test.ts` goes through all of them, extend it when you add a write.
- A new format version: raise `FORMAT_VERSION` in `data.ts`, add a converter to `CONVERTERS` in `format.ts`, update the validation there. Copying the app's old file aside is done already.
- `src/ui/`: thin over the core. `MonthScreen.tsx` is the one screen, put together from `Calendar`, `DayEntries` and `BottomBar`; everything else opens in a `BottomSheet`, and a question before a change in a `Confirm`. A Restore remounts the screen (`Root.tsx`), so nothing in it may outlive one. A change to Entries, rates, Expenses or Deductions asks the core's `invoicedAffected` first. The form for an Expense or a Deduction opens inside `TimesheetSheet`, which must stay mounted under it: it holds the typed Hourly Rate. While it, the Entry form or `TimerSheet` is open, coming back to the app doesn't move to today. A setting is a `FoldingRow` in `SettingsSheet`. `Wheel` is our own: the native Android wheels only come in a dialog, and the JavaScript packages say nothing to screen readers. Colours and fonts come from `theme.ts`, icons from `Icon.tsx` (paths copied from Lucide).
- The Timer: `src/core/timer.ts`, stored in `phone.json`, so in no data file or Backup. Unlike the rest of the phone's state its changes go through `storeTimer` in `app.ts`, which reports a failed write. What shows the running time takes it from `useTimer`, which looks at the clock every second; a stored change alone (`useApp`) doesn't follow it.
- `src/ui/pagers.tsx`: the swipes. `usePagers` holds the selected Day and two linked pagers, Months and Days; its `step` option says where one swipe leads, `null` is the end of the range. Change the Day only through `go` and `turn`. A page that may be on screen is never replaced: a neighbour whose slot is still taken by one gets the slot behind it (`slotsFor`). `MonthScreen` and the Entry form's calendar (`DayChips`) use it; the latter only by Month, and its pagers' Day isn't the Entry's. `Pages` draws a pager's pages side by side, `Blends` in one place. The selected Day's square is not part of the Days: `GlidingSquare` (`Calendar.tsx`) lies over them and follows the Days' position; `MonthDays` without `gliding` draws a still one itself. Pages render during swipes, so keep them memoized with stable props (`useMonths`).
- `src/ui/Splash.tsx`: the splash that turns into the Month's total, over a finished `MonthScreen`. Only when the app starts, not on the first run or with reduced motion (`Root.tsx`). Its first frame copies the native splash, so change the colours, the H and `imageWidth` in `app.config.ts` together with it. Its last frame is measured from the bottom bar. Everything follows one clock (`splashClock.ts`) and animates only `transform` and `opacity`. `Root.tsx` keeps the native splash until there is something to show; a new state there must hide it too.
- The Timesheet PDF: `src/core/timesheet.ts` makes the HTML, `src/adapters/sharePdf.ts` adds the font, prints and shares it. The HTML gets no JavaScript, and page numbers come from CSS (`@page`), so only a printed PDF shows them.
- `app.config.ts`, `plugins/`: all native configuration; never edit `android/`. After changing them, or adding a native package, delete `android/` before building.
- The version lives in `package.json` only. It, the version code and the commit in Settings come from `app.config.ts` through `expo-constants`. Gradle writes them into the APK on every build, outside the JS bundle, so no cache can make them stale. The APK's own version code is set by prebuild, so never build with Gradle alone after a commit.
- `assets/*.png` are rendered from the `.svg` next to them: `rsvg-convert -w 1024 -h 1024 icon.svg -o icon.png`.

## Gotchas

- `release:android` leaves a release `android/` behind. Delete it before `build:dev`, or the development app has no `INTERNET` permission and can't reach the dev server.
- The release build is minified (R8), the debug build isn't. After adding a native package or changing `modules/`, try the release app too.
- To try `release:android` without the user's key and phone: a clone on a branch called `main`, `HOME` set to a directory with a throwaway key in `.config/hodinoid/`, and `RELEASE_ABI=x86_64` for an emulator. The `arm64-v8a` APK installs on an x86_64 emulator but crashes at start (`couldn't find DSO to load`); that says nothing about a phone.
- `expo-print` is patched (`patches/`, applied by `npm ci`) and built from source (`expo.autolinking` in `package.json`, or the patch would not reach the APK). Unpatched, its WebView is sometimes garbage collected while printing and `printToFileAsync` never settles. After an SDK upgrade check whether it still needs the patch: share a PDF twenty times.
- Typing two `r`s with `adb shell input text` reloads the debug build (React Native's double-tap R) and closes an open sheet.
- Add packages with `npx expo install`; it picks the version matching the SDK.
- `File.move({ overwrite: true })` deletes the target first. Use `moveAsync` from `expo-file-system/legacy`. `File.write()` doesn't truncate files in a picked folder; write there only through `modules/backup-folder`.
- `selectTextOnFocus` on a controlled `TextInput` selects everything again while typing. Don't use it.
- The Hourly Rate, the amounts of Expenses and Deductions and the Amount to Invoice are decimal strings. Never turn them into a `number`; compute in `src/core/money.ts`, show with `formatAmount`.
- Gestures in a `Modal` need a `GestureHandlerRootView` of their own inside it (`BottomSheet` has one); the one in `Root.tsx` doesn't reach there and nothing warns.
- Reanimated and Worklets must match each other: upgrade them only together, with the SDK. Reanimated reads reduced motion when the app starts, from `transition_animation_scale`; over ADB set that one to 0, `animator_duration_scale` alone changes nothing.
- Reanimated's `ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS` is on in `package.json`, so that animated styles go straight to the Android views; by default each frame is a commit of React Native's whole shadow tree, too slow for swiping two calendars. It is built into native code: changing it takes a new build, not a reload.
- A shared value read in a function that an animated style calls doesn't update the style. Read it in the style itself, or in a `useDerivedValue`.
- On Android `maxFontSizeMultiplier` limits `fontSize` but not `lineHeight` and `letterSpacing`: at a large system font the digits stay small and their lines grow. In a box of fixed height use `allowFontScaling={false}`, or no `lineHeight`.
