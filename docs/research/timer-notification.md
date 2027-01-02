# The Timer's notification

Research for [#70](https://github.com/jiricmi/hodinoid/issues/70), 2027-01-02. Marks:

- **Tested**: seen on an Android 16 emulator (API 36 `google_apis` image, first 16 release), release build with R8, throwaway clone of `main` (7b9e5c3) with a prototype module.
- **Source**: read in the published package or in AOSP `android16-release`.
- **Inferred**: concluded, not seen.

Nothing was tried on a phone, and nothing below or above Android 16.

## Recommendation

**An own small Expo module in Kotlin, `modules/timer-notification`**, posting a plain ongoing notification with the system's chronometer. No foreground service, no library.

It needs:

- `show(start, title, texts)` and `hide()` for the app; `show` again with the same ID updates it. Channel importance `LOW` (silent), `setOngoing`, `setOnlyAlertOnce`, `setWhen(start)`, `setUsesChronometer(true)`.
- Its own copy of what it shows (start, title, button text) in `SharedPreferences`, because it must redraw without JavaScript.
- A receiver for `BOOT_COMPLETED` and `MY_PACKAGE_REPLACED` that posts it again.
- A tap opens the app by its launch intent. **Stop opens a small activity without UI**, which stores the moment of the tap, opens the app and finishes. The app takes and clears the stored Stop at start and on an event. Don't put the Stop into the intent of `MainActivity`, see below.
- Permissions `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`.

Live Updates can be added later with one more permission and one call.

## Comparison

| | expo-notifications 58.1.12 | react-native-notify-kit 10.12.0 | Own module |
|---|---|---|---|
| Chronometer from a given start | **no** | yes | yes, tested |
| Ongoing, updated, removed | yes (`sticky`) | yes | yes |
| Shown again after a restart or an app update | no | no | yes, tested |
| Stop opens the app, also when closed | yes, open bugs ([#49254](https://github.com/expo/expo/issues/49254)) | yes | yes, tested |
| Live Updates | no | no | possible |
| Firebase in the APK | **yes** | no | no |
| Permissions in the release APK (today 5) | 27 | not built; its manifest declares 9, `INTERNET` and exact alarms among them | 7, or 8 with Live Updates |
| APK, `x86_64`, measured (today 28.85 MB) | +630 kB | not built | +17 kB |
| Expo 58 | bundled version | build-verified by its author | follows the SDK like `backup-folder` |

The table is source unless marked; sizes and permission counts (except notify-kit's) come from built APKs.

- **expo-notifications**: `ExpoNotificationBuilder.kt` never sets `when` or a chronometer, so the time wouldn't tick. It depends on `firebase-messaging` (`android/build.gradle`), against ADR 0001. Firebase's libraries declare `INTERNET`; this app's `blockedPermissions` removed it in the built APK.
- **Notifee** is archived; its [README](https://github.com/invertase/notifee#readme) points to expo-notifications or the fork [react-native-notify-kit](https://github.com/marcocrupi/react-native-notify-kit). The fork is active, but one person's, and brings Room, WorkManager, Fresco, Guava and EventBus. Its boot receiver only reschedules triggers. The only library here that could do the job; the fallback.
- **expo-widgets** 58.0.35 has Android custom notifications, but no chronometer option, and its button handler runs in a broadcast receiver, which may not open the app. It adds its own Hermes runtime, Glance and WorkManager.
- `react-native-android-live-updates` 0.1.2 and `expo-live-updates` 0.0.0: too young to depend on. `react-native-push-notification`: last release 2021.

## Running time

- `setUsesChronometer` shows an "automatically updating display" since `when`, drawn by the system ([Notification.Builder](https://developer.android.com/reference/android/app/Notification.Builder#setUsesChronometer(boolean))). The app needn't run.
- Past 24 hours it shows `26:00:07`, tested. Hours just grow (source: `DateUtils.formatElapsedTime`).
- Under an hour it is `MM:SS`. The format can't be changed, and the time is small and grey: next to the title when collapsed, next to the app's name when expanded (tested). The Stop button shows only when expanded.
- **Changing the phone's clock doesn't move it**: +2 h on the clock, and it kept counting real time (tested). The base is computed when the notification is drawn (source: `bindHeaderChronometerAndTime`), so posting it again should make it jump (inferred). Input for [#73](https://github.com/jiricmi/hodinoid/issues/73).

## No foreground service

A foreground service keeps the process alive; here nothing has to run. The plain notification stayed after the process was killed and after the app was swiped from Recents (tested). A service would add:

- a declared [type](https://developer.android.com/develop/background-work/services/fgs/service-types), here only `specialUse`, and two permissions
- an "Active apps" entry whose Stop [ends the whole app](https://developer.android.com/develop/background-work/services/fgs/handle-user-stopping) without telling it
- no protection against swiping: Android 14 applies that to foreground notifications too

## When it disappears

| Event | Notification | Comes back |
|---|---|---|
| Process killed, app swiped from Recents | stays (tested) | |
| User swipes it away | gone (tested) | only when the app posts it again |
| Force stop | gone (tested) | at the next app start: the system then delivers `BOOT_COMPLETED` (tested, [Android 15](https://developer.android.com/about/versions/15/behavior-changes-all#enhanced-stop-states)); before 15 the app must do it |
| Phone restart | gone | by the receiver, without opening the app (tested) |
| App update | gone (source) | by the receiver, without opening the app (tested) |
| Permission revoked | gone, process killed (tested) | at the next post after it is granted |

- Since Android 14 `setOngoing` notifications can be swiped away, except on a locked phone and by "Clear all" ([docs](https://developer.android.com/about/versions/14/behavior-changes-all#non-dismissable-notifications)). Only calls, media and device policy apps are exempt. A delete intent can report the swipe.
- So the app should post it on every start. Whether also on every return to the app is a product choice.
- After a restart it waits for the first unlock: `BOOT_COMPLETED` comes only then ([docs](https://developer.android.com/privacy-and-security/direct-boot)).
- Some manufacturers stop apps more aggressively, e.g. a swipe from Recents acting as a force stop (not confirmed).

## Stop button

Since Android 12 a tap handled by a receiver or a service [may not open an activity](https://developer.android.com/about/versions/12/behavior-changes-12#notification-trampolines); the button's `PendingIntent` must be an activity. Launches from a notification's `PendingIntent` are [allowed](https://developer.android.com/guide/components/activities/background-starts#exceptions).

The obvious way, an intent with a Stop action straight to `MainActivity` (`singleTask`), has two traps, both tested:

1. **Process dead, task still in Recents**, the usual state after a while: `onCreate` gets the task's *old* intent, the Stop arrives in `onNewIntent` before JavaScript runs, and the Expo module's `OnNewIntent` never fires. Only a native `ReactActivityLifecycleListener` sees it. React Native's `Linking.getInitialURL` reads the old intent (source: `IntentModule.kt`). The same problem is open for expo-notifications ([#49254](https://github.com/expo/expo/issues/49254)).
2. **Replay**: if Stop started the task, opening the app from Recents after the process died delivers Stop again, with no flag to tell it apart. The form would open on its own.

An activity in between (`Theme.NoDisplay`, `noHistory`, `excludeFromRecents`, empty `taskAffinity`) avoids both, as `MainActivity` then always gets the plain launch intent. Tested with the app closed, killed with its task kept, in the background and in front, and from Recents afterwards: each Stop arrived exactly once (one run each). expo-notifications and Notifee do it the same way.

It also gives the exact moment of Stop, not the one when JavaScript got ready. On a locked phone the activity starts only after unlocking (inferred), so the end is then the moment of unlocking.

## Permission

- Android 13+: off for a new install, the app asks when it wants ([docs](https://developer.android.com/develop/ui/views/notifications/notification-permission)). Asking at the first Start fits "in context".
- Swiping the dialog away changes nothing, so it can be asked again. After the second refusal the system [shows it no more](https://developer.android.com/training/permissions/requesting#handle-denial).
- Refused: posting does nothing and doesn't fail (not tested), so the Timer works the same.
- Android 12 and older: no dialog, notifications are on unless turned off.
- No module code needed: React Native's `PermissionsAndroid.request` asked and returned `granted` (tested). On older Android it would answer `denied` for an unknown permission (inferred), so ask only from API 33.
- The permission can be taken away after months without using the app ([docs](https://developer.android.com/training/permissions/requesting#auto-reset-permissions-unused-apps)).

## Live Updates (Android 16+)

- A promoted ongoing notification gets a status bar chip and a place at the top and on the lock screen ([docs](https://developer.android.com/develop/ui/views/notifications/live-update)). A user-started running stopwatch fits the criteria; Android's own [MetricStyle](https://developer.android.com/develop/ui/views/notifications/metric-style) example is a timer.
- Needs the install-time permission `POST_PROMOTED_NOTIFICATIONS` and `setRequestPromotedOngoing(true)`, in `androidx.core` from 1.17; the app already has 1.18. The notification above meets the other conditions: standard style, ongoing, title, channel above `MIN`.
- The first Android 16 release did not promote it (tested); its rules were different (source). The 16 QPR2 source has the documented rules and a counting-up time in the chip. Not seen working.
- `MetricStyle` (a bigger stopwatch) needs Android 17 and `androidx.core` 1.19. Skip for now.
- The docs ask not to post again a Live Update the user dismissed.
- Not needed for the spec: without it the same notification is just less visible.

## ADR 0001 and upkeep

- Local build, no service, no Firebase, no network. The prototype APK has no `INTERNET`.
- Dependency: `androidx.core`, already in the APK. About 100 lines of Kotlin, built with R8.
- Expo links the lifecycle listener class only when its file is named `*Package.kt`; the recommended design doesn't need one.

## Still to check on the phone

1. Looks: collapsed and expanded, light and dark, own status bar icon, long Description.
2. The lock screen: whether a silent notification shows there, Stop behind the lock, what end time it gives.
3. Stop with the app closed for hours, and after a swipe from Recents.
4. Restart, update over ADB, and the manufacturer's battery saving over a whole day.
5. Swiping it away, and "Clear all".
6. Refusing the permission once and twice, then allowing it in system settings.
7. Live Update on Android 16 QPR1+ or 17, if wanted: the chip, and its time past 24 hours (the text may not fit).
8. TalkBack on the notification.
