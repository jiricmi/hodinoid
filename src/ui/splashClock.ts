import { createContext, type RefObject } from 'react';
import type { HostInstance } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

/** How long the splash takes, in milliseconds */
export const LENGTH = 1650;

/** What the splash shares with the screen under it */
export type SplashParts = {
  /** Milliseconds since the splash began to move */
  clock: SharedValue<number>;
  bar: RefObject<HostInstance | null>;
  /** The Month's total Duration in the bar */
  total: RefObject<HostInstance | null>;
};

/** The splash's clock for what comes in with it; `null` when there is no splash */
export const SplashClock = createContext<SharedValue<number> | null>(null);

/** How much of the time between two moments has passed, 0 to 1 */
export function part(t: number, from: number, to: number) {
  'worklet';
  return Math.min(1, Math.max(0, (t - from) / (to - from)));
}

export function mix(a: number, b: number, k: number) {
  'worklet';
  return a + (b - a) * k;
}

/** Slow at both ends */
export function eased(x: number) {
  'worklet';
  return x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
}

/** Slow at the end */
export function easedOut(x: number, power: number) {
  'worklet';
  return 1 - (1 - x) ** power;
}
