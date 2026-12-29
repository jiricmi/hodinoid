import Constants from 'expo-constants';

/** `1.0.0 (123, 768c7db)`: version, version code and commit, as app.config.ts had them when the APK was built */
export function appVersion(): string {
  const config = Constants.expoConfig;
  return `${config?.version} (${config?.android?.versionCode}, ${config?.extra?.commit})`;
}
