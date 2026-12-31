import { execFileSync } from 'node:child_process';
import type { ExpoConfig } from 'expo/config';
import { version } from './package.json';

// The development app is the default, so only the release command can touch the release app
const release = process.env.APP_VARIANT === 'release';

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: __dirname, encoding: 'utf8' }).trim();

// Shown in Settings; `-dirty` when the build has changes that are in no commit
const commit =
  git('rev-parse', '--short=7', 'HEAD') + (git('status', '--porcelain') && '-dirty');

const font = (fontFamily: string, name: string, file: string) => ({
  fontFamily,
  fontDefinitions: [
    [400, 'Regular'] as const,
    [500, 'Medium'] as const,
    [600, 'SemiBold'] as const,
    [700, 'Bold'] as const,
  ].map(([weight, style]) => ({
    path: `./node_modules/@expo-google-fonts/${name}/${weight}${style}/${file}_${weight}${style}.ttf`,
    weight,
  })),
});

const config: ExpoConfig = {
  name: release ? 'Hodinoid' : 'Hodinoid swipes',
  slug: 'hodinoid',
  version,
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  extra: { commit },
  android: {
    versionCode: Number(git('rev-list', '--count', 'HEAD')), // ADR 0003
    package: release ? 'io.github.jiricmi.hodinoid' : 'io.github.jiricmi.hodinoid.swipes',
    allowBackup: false, // ADR 0002
    // The development app keeps it for the dev server
    blockedPermissions: release ? ['android.permission.INTERNET'] : [],
    adaptiveIcon: {
      backgroundColor: '#ff7038',
      foregroundImage: './assets/icon-foreground.png',
      monochromeImage: './assets/icon-foreground.png',
    },
  },
  plugins: [
    'expo-localization',
    'expo-status-bar',
    [
      'expo-splash-screen',
      {
        image: './assets/icon-foreground.png',
        backgroundColor: '#ff7038',
        dark: { image: './assets/icon-foreground.png', backgroundColor: '#ff7038' },
        imageWidth: 288,
      },
    ],
    [
      'expo-font',
      {
        android: {
          fonts: [
            font('Barlow', 'barlow', 'Barlow'),
            font('Barlow Condensed', 'barlow-condensed', 'BarlowCondensed'),
          ],
        },
      },
    ],
    './plugins/withStandaloneDebug.js',
  ],
};

export default config;
