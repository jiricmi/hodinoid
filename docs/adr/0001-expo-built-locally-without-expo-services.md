# Expo (React Native), built locally, without any Expo services

Hodinoid V1 is an Expo (React Native, TypeScript) app. Expo is the framework the React Native docs recommend for new apps, gives a native Android time picker, persistent write access to a user-picked backup folder (Storage Access Framework), HTML-to-PDF with the share sheet, and a path to iOS later. Comparison: research on [#2](https://github.com/jiricmi/hodinoid/issues/2).

We use Expo only as open-source libraries and CLI. No Expo account, no Expo cloud, no data sent to Expo:

- Builds run locally: `npx expo prebuild` generates the native `android/` project, Gradle builds the APK, `adb install` installs it.
- No EAS (Build, Submit, Update), no `expo-updates`, no Expo Go, no Expo Insights or other analytics.
- The dev shell sets `EXPO_NO_TELEMETRY=1` and `EXPO_OFFLINE=1`; both are needed, telemetry off alone still lets `expo start` reach `api.expo.dev`. Anything else that contacts Expo servers is disabled or avoided.

## Considered Options

- **Capacitor**: web UI in a WebView. Rejected: less typical, WebView time pickers, and backup files written before a reinstall can't be overwritten.
- **Kotlin / Jetpack Compose**: native and typical, but Android-only; iOS later would mean a second app. Rejected.
- **Flutter**: no advantage for this app. Rejected.
- **React Native without Expo**: less dependence on Expo the company, but files, PDF and pickers come from less maintained community packages. Rejected; the prebuilt `android/` project keeps that exit open.

## Consequences

- The dev shell needs Android SDK + NDK, JDK and Node, several GB; the first build is slow.
- Expo SDK upgrades (about three a year) are deliberate work.
- iOS later needs a Mac (no EAS).
- With both variables set, a packet capture showed no requests to Expo from the CLI, dev server or Gradle build ([#7](https://github.com/jiricmi/hodinoid/issues/7)). Recheck after SDK upgrades.
