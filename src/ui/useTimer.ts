import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import type { TimerView } from '../core';
import { useApp } from './AppContext';

/**
 * The running Timer, kept up with the clock. Renders only when something shown changes: looking every second
 * also catches midnight, and a change of the phone's clock or time zone.
 */
export function useTimer(): TimerView | null {
  const app = useApp();
  useSyncExternalStore(onTick, () => JSON.stringify([app.timer(), app.today()]));
  return app.timer();
}

function onTick(look: () => void) {
  const interval = setInterval(look, 1000);
  // In the background the interval stands still
  const subscription = AppState.addEventListener('change', look);
  return () => {
    clearInterval(interval);
    subscription.remove();
  };
}
