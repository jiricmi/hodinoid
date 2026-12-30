const { withAppBuildGradle } = require('expo/config-plugins');

const DEFAULT = '// debuggableVariants = ["liteDebug", "prodDebug"]';
const STANDALONE = 'debuggableVariants = []';

/** Puts the JS bundle into the debug APK too, so the development app runs without a dev server. */
module.exports = (config) =>
  withAppBuildGradle(config, (config) => {
    const gradle = config.modResults;
    if (!gradle.contents.includes(DEFAULT) && !gradle.contents.includes(STANDALONE)) {
      throw new Error('withStandaloneDebug: debuggableVariants not found in app/build.gradle');
    }
    gradle.contents = gradle.contents.replace(DEFAULT, STANDALONE);
    return config;
  });
