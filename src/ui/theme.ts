import { useColorScheme } from 'react-native';

/** The tokens of the spec's "Visual style" (#12) */
const dark = {
  background: '#1b1b1a',
  raised: '#2d2d2b',
  line: '#474743',
  text: '#f4eee1',
  muted: '#aaa598',
  accent: '#ff7038',
  onAccent: '#1b0a02',
  warning: '#f7e463',
  warningFill: '#3d3a12',
  error: '#ffb3c1',
  errorFill: '#54182a',
  /** Over the screen behind a sheet or a dialog; not in the spec */
  backdrop: '#000a',
};

export type Colors = typeof dark;

const light: Colors = {
  background: '#f3ede0',
  raised: '#e6dece',
  line: '#c9bfab',
  text: '#1c1a16',
  muted: '#625c50',
  accent: '#b03c0c',
  onAccent: '#fff8ec',
  warning: '#574c00',
  warningFill: '#fbf1a9',
  error: '#a30f35',
  errorFill: '#ffdde3',
  backdrop: '#000a',
};

export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light);

/**
 * Bundled by app.config.ts in weights 400, 500, 600 and 700; pick one with `fontWeight`.
 * `condensed` is for titles, numbers and buttons, `running` for the rest.
 */
export const fonts = {
  condensed: { fontFamily: 'Barlow Condensed', fontVariant: ['tabular-nums'] },
  running: { fontFamily: 'Barlow', fontVariant: ['tabular-nums'] },
} as const;

/** The Month's total in the bottom bar; the splash ends in it */
export const DURATION_TEXT = { ...fonts.condensed, fontSize: 34, lineHeight: 36, fontWeight: '700' } as const;
