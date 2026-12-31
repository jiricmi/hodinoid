import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type HostInstance, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { phoneEdges } from '../adapters/edges';
import { languageFor, monthOf, openApp, type App } from '../core';
import { texts } from '../texts';
import { formatDuration } from '../texts/format';
import { AppContext, useApp } from './AppContext';
import { FirstRun } from './FirstRun';
import { MonthScreen } from './MonthScreen';
import { Splash } from './Splash';
import { fonts, useColors } from './theme';

const edges = phoneEdges();

// The native splash stays until there is something to show, and then goes at once: `Splash` begins with the same picture
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 0 });

/** Two frames later: in the next one what was just rendered may not be on screen yet */
const hideNativeSplash = () => requestAnimationFrame(() => requestAnimationFrame(SplashScreen.hide));

/** The splash moves only when the app starts, not when Android makes its window again */
let started = false;

export function Root() {
  const colors = useColors();
  const t = texts[languageFor(edges.phoneLanguage)];
  const [app, setApp] = useState<App | 'unreadable' | null>(null);

  useEffect(() => {
    openApp(edges).then(setApp, () => setApp('unreadable'));
  }, []);
  useEffect(() => {
    if (app === 'unreadable') hideNativeSplash();
  }, [app]);

  return (
    <GestureHandlerRootView>
      <SafeAreaProvider style={{ backgroundColor: colors.background }}>
        <StatusBar style="auto" />
        {app === 'unreadable' ? (
          <View style={styles.message}>
            <Text style={[styles.messageText, { color: colors.text }]}>{t.dataUnreadable}</Text>
            <Text style={[styles.messageText, { color: colors.text }]}>{t.dataUnreadableHint}</Text>
          </View>
        ) : (
          app && (
            <AppContext value={app}>
              <Screen />
            </AppContext>
          )
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Screen() {
  const app = useApp();
  const reducedMotion = useReducedMotion();
  const [moving, setMoving] = useState(() => !started && !reducedMotion && !app.backup().ask);
  const clock = useSharedValue(0);
  const bar = useRef<HostInstance>(null);
  const total = useRef<HostInstance>(null);
  const parts = useMemo(() => ({ clock, bar, total }), [clock]);
  const stop = useCallback(() => setMoving(false), []);
  useEffect(() => {
    started = true;
    if (!moving) hideNativeSplash();
  }, [moving]);

  if (app.backup().ask) return <FirstRun />;
  return (
    <>
      {/* After a Restore nothing on screen holds any more: start over, on today */}
      <MonthScreen key={app.restores()} splash={moving ? parts : null} />
      {moving && (
        <Splash
          total={formatDuration(app.month(monthOf(app.today())).totalMinutes)}
          parts={parts}
          onReady={SplashScreen.hide}
          onDone={stop}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  message: { flex: 1, justifyContent: 'center', gap: 12, padding: 24 },
  messageText: { ...fonts.running, fontSize: 17 },
});
