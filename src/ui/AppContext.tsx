import { createContext, use, useSyncExternalStore } from 'react';
import type { App } from '../core';
import { texts } from '../texts';

export const AppContext = createContext<App | null>(null);

/** The app core; re-renders the component after every stored change */
export function useApp(): App {
  const app = use(AppContext);
  if (!app) throw new Error('useApp outside AppContext');
  useSyncExternalStore(app.subscribe, app.revision);
  return app;
}

export const useTexts = () => texts[useApp().settings().language];
