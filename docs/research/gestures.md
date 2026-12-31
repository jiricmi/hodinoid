# Gestures and animation for the swipes

Research for [#34](https://github.com/jiricmi/hodinoid/issues/34), 2026-12-31. "Source" means the published npm package was read; "inferred" means concluded from it, not seen on a phone. No gesture was tried on a phone.

## Recommendation

**`react-native-gesture-handler` (RNGH) + `react-native-reanimated` + `react-native-worklets`**, in the versions Expo 58 selects (`npx expo install`).

- The only option that covers every requirement with one mechanism: finger tracking, spring and animated height all on the UI thread, inside `Modal` too.
- Keep the ‹ › buttons: they are the way without a swipe (screen reader, back-gesture edges).
- Fallback if a native dependency is unwanted: `PanResponder` + `Animated`. No APK cost, but the tracking runs on the JS thread.
- Cost: +5 MB of APK (22 %) and a longer build, measured below.
- Not `react-native-pager-view`, not a paging `ScrollView`.

## Comparison

| | PanResponder + Animated | Paging ScrollView / FlatList | RNGH + Reanimated | pager-view |
|---|---|---|---|---|
| Follows finger, neighbour visible | yes, on the JS thread | yes, native | yes, UI thread | yes, native |
| Springy end, gives at the limit | yes, own code | no on Android | yes, own code | no on Android |
| Height animated during the drag | JS thread only | JS thread only | yes, UI thread | needs a second library or the JS thread |
| Inside a vertical ScrollView | race with native scroll | native arbitration | explicit thresholds and relations | native; open nested-scroll bug |
| Dragging a sheet down in `Modal` | yes | no | yes, needs its own root view | no |
| New native code | none | none | 3 packages | 1 package + Compose |

## React Native alone

- `Animated` with the native driver animates only non-layout properties, and native `Animated.event` "does not work with PanResponder" ([Animations](https://reactnative.dev/docs/animations#caveats)). So a drag passes through JS on every move, and a re-render during it can drop frames.
- Height on the native driver exists behind `useSharedAnimatedBackend`, which is `false` by default in 0.88.2 (source: `Libraries/Animated/NativeAnimatedAllowlist.js`, `ReactNativeFeatureFlags.js`); the changelog says it stays off in stable releases ([CHANGELOG](https://github.com/react/react-native/blob/main/CHANGELOG.md)).
- `PanResponder` in a vertical `ScrollView`: once it is granted, it blocks native scrolling (`onShouldBlockNativeResponder`, default `true`, Android only: [docs](https://reactnative.dev/docs/panresponder)). Until then the native `ScrollView` may take the touch first, as the JS decision arrives later (inferred from `ReactScrollView.kt`, `JSResponderHandler.kt`). Diagonal swipes are the risk.
- It works in `Modal`: the dialog has its own JS touch dispatcher (source: `ReactModalHostView.kt`).
- Paging `ScrollView`: `bounces` is iOS only ([docs](https://reactnative.dev/docs/scrollview#bounces-ios)), so no give and spring back on Android, only the system overscroll effect. An endless row of Months also needs re-centring after every page (inferred).

## RNGH + Reanimated

- **Swipe in a ScrollView.** The official guide has this exact layout: `activeOffsetX`, `failOffsetY` and `block` on the vertical scroll's gesture ([Gestures and ScrollView](https://docs.swmansion.com/react-native-gesture-handler/docs/guides/gestures-and-scrollview)). Two areas are two `GestureDetector`s. For empty space below the Entries, the Day area must fill the remaining height.
- **Taps on Days.** React Native's `Pressable` can stay: an activated gesture cancels the JS touch (source: `RNGestureHandlerRootHelper.kt`), so a swipe should not also select a Day (inferred).
- **Height.** Reanimated can animate it, but layout is recalculated on every frame; `transform` is cheaper ([Performance](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance)). Animate one container height, move the Months by `translateX`.
- **Spring.** `withSpring` takes the release `velocity` ([docs](https://docs.swmansion.com/react-native-reanimated/docs/animations/withSpring)).
- **Modal.** On Android the content of each `Modal` needs its own `GestureHandlerRootView` ([Getting started](https://docs.swmansion.com/react-native-gesture-handler/docs/fundamentals/getting-started)); here that is one place, `BottomSheet`. If forgotten, the development check probably stays silent, because React context passes through `Modal` while the native root does not (inferred).
- **Sheets.** Put the drag on the header first. Dragging from the scrolled content needs coordination with the sheet's `ScrollView`.
- **Reduced motion.** `withSpring` and `withTiming` follow the system setting by default ([Accessibility](https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility)).

RNGH + React Native's `Animated` is documented too ([Integration with Animated](https://docs.swmansion.com/react-native-gesture-handler/docs/fundamentals/animated-interactions)) and saves two packages. Enough for dragging sheets, but height would stay on the JS thread.

## react-native-pager-view

- Android is a Compose pager since 9.0.0 ([release](https://github.com/callstack/react-native-pager-view/releases/tag/v9.0.0)). It measures its pages to its own exact size (source: `ComposePagerView.kt`), so the changing height must be driven from outside.
- `overdrag` is iOS only ([README](https://github.com/callstack/react-native-pager-view#readme)).
- Nested scrolling to an outer Android parent is broken, open, reported on 9.0.7 and 10.0.0 with Expo 58 ([#1249](https://github.com/callstack/react-native-pager-view/issues/1249)). "Hand a mostly vertical drag to scrollview under it" was fixed only in [10.0.0](https://github.com/callstack/react-native-pager-view/releases/tag/v10.0.0); Expo 58 selects 9.0.7.
- Doesn't help with dragging sheets, so a gesture solution would be needed anyway.

## Android's back gesture

- The system owns an inward swipe from the left or right edge. An app can opt out with `setSystemGestureExclusionRects` ([Gesture navigation](https://developer.android.com/develop/ui/views/touch-and-input/gestures/gesturenav)), but at most 200dp of height counts, and it is not meant for broad regions ([View](https://developer.android.com/reference/android/view/View#setSystemGestureExclusionRects(java.util.List%3Candroid.graphics.Rect%3E))). None of the compared packages calls it (source).
- So don't fight it, whichever library: swipes start away from the edges. When the system takes the touch, the gesture is cancelled (`ACTION_CANCEL`), and the content must spring back, not change the Month.

## Versions and maintenance

| Package | Expo 58 ([source](https://unpkg.com/expo@58.1.5/bundledNativeModules.json)) | Latest on npm | RN 0.88 |
|---|---|---|---|
| react-native-gesture-handler | ~3.3.0 | 3.5.2 (2026-12-23) | **3.3.x not listed**, 3.4+ is ([table](https://docs.swmansion.com/react-native-gesture-handler/docs/fundamentals/getting-started#compatibility-with-react-native-versions)) |
| react-native-reanimated | 4.7.1 | 4.9.0 (2026-12-23) | yes ([table](https://docs.swmansion.com/react-native-reanimated/docs/guides/compatibility)) |
| react-native-worklets | 0.13.3 | 0.15.0 (2026-12-21) | yes (peer range 0.86 - 0.88) |
| react-native-pager-view | 9.0.7 | 10.0.4 (2026-12-21) | not stated (peer `*`) |

- All are actively developed. Reanimated 4 runs only on the New Architecture, which this app uses; RNGH and pager-view support it.
- **RNGH conflict:** Expo selects 3.3.0 and uses it with RN 0.88.2 in its own test app ([bare-expo](https://github.com/expo/expo/blob/sdk-58/apps/bare-expo/package.json)), while RNGH's table lists 0.88 only from 3.4. Start with Expo's version.
- Known 3.3.0 bug on Android: a gesture under a `ScrollView` isn't cancelled when the scroll takes the touch, fixed in 3.4.0 ([#4582](https://github.com/software-mansion/react-native-gesture-handler/pull/4582)). It mostly shows as false taps; a pan with `failOffsetY` should fail on its own (inferred). If it shows, move to 3.4+ and exclude it from Expo's version check.
- Reanimated and Worklets must match each other: 4.7.x needs 0.13.x. Upgrade them only together, with the SDK.
- Reanimated raises `androidx.core` to 1.18.0, reported to break status bar icon colours with react-navigation on API 30-34 ([#11740](https://github.com/software-mansion/react-native-reanimated/issues/11740)). This app doesn't use that library; check the status bar anyway.

## APK size and build cost

Measured in a throwaway clone of `main` (dfdbee2): the release APK for `arm64-v8a`, built as in CI, the packages in Expo's versions and imported in `index.ts`. All builds passed, R8 included; none was run.

| | APK | Added |
|---|---|---|
| Today | 23.15 MB | |
| + RNGH | 23.91 MB | +0.76 MB |
| + RNGH, Reanimated, Worklets | 28.15 MB | **+4.99 MB (22 %)** |
| + pager-view | 23.79 MB | +0.64 MB |

- Most of it is `libreanimated.so` (1.7 MB), `libworklets.so` (1.3 MB) and the JS bundle (+1.1 MB).
- Build time without the build cache, one run each on a 12-thread machine: 76 s today, 80 s with RNGH, 123 s with all three. Rough: a repeated build of today's app took 122 s the first time. A CI runner will take longer.
- The NDK and CMake already in the dev shell were enough.

## ADR 0001

- Local build, no account or service. `babel-preset-expo` adds the Worklets plugin on its own (source: `build/configs/expo.js`), so no `babel.config.js` is needed.
- The built release APKs have the same permissions with and without the packages, still no `INTERNET`. A packet capture was not repeated.
- Native packages: `android/` must be regenerated and the release build (R8) tried, see `docs/agents/development.md`.

## Still to check on the phone

1. Diagonal swipes: scroll or swipe, and no Day selected by accident. This sets `activeOffsetX` / `failOffsetY`.
2. Smoothness of the height animation between 4, 5 and 6 weeks, in the release build.
3. Swipes near the edges: back wins, the content springs back.
4. The calendar in the Entry form: horizontal swipe inside the sheet's `ScrollView`, with the keyboard open too.
5. Dragging a sheet down: header against scrolled content, the time wheels and the keyboard.
6. RNGH 3.3.0 on RN 0.88: no stuck gestures or false taps.
7. TalkBack, reduced motion, status bar icon colours.
