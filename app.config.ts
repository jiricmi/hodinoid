import type { ExpoConfig } from 'expo/config';

// The development app is the default, so only the release command can touch the release app
const release = process.env.APP_VARIANT === 'release';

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
  name: release ? 'Hodinoid' : 'Hodinoid dev',
  slug: 'hodinoid',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    package: release ? 'io.github.jiricmi.hodinoid' : 'io.github.jiricmi.hodinoid.dev',
    allowBackup: false, // ADR 0002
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
