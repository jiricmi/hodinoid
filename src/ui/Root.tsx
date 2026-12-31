import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { phoneEdges } from '../adapters/edges';
import { languageFor, openApp, type App } from '../core';
import { texts } from '../texts';
import { AppContext, useApp } from './AppContext';
import { FirstRun } from './FirstRun';
import { MonthScreen } from './MonthScreen';
import { fonts, useColors } from './theme';

const edges = phoneEdges();

export function Root() {
  const colors = useColors();
  const t = texts[languageFor(edges.phoneLanguage)];
  const [app, setApp] = useState<App | 'unreadable' | null>(null);

  useEffect(() => {
    openApp(edges).then(setApp, () => setApp('unreadable'));
  }, []);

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
  if (app.backup().ask) return <FirstRun />;
  // After a Restore nothing on screen holds any more: start over, on today
  return <MonthScreen key={app.restores()} />;
}

const styles = StyleSheet.create({
  message: { flex: 1, justifyContent: 'center', gap: 12, padding: 24 },
  messageText: { ...fonts.running, fontSize: 17 },
});
