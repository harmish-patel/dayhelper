// eslint-config-expo (not @alsli-lite/shared's base) — Expo's official ESLint config already
// covers React Native + Metro-specific rules correctly; mobile similarly opts out of
// @alsli-lite/shared's tsconfig.base.json in favor of expo/tsconfig.base for the same reason.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Maestro helper scripts run in Maestro's GraalJS engine, not in the app: they use `var`
    // and the engine's global `output`. Only these files get the exceptions.
    files: ['e2e/subflows/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { output: 'writable' },
    },
    rules: { 'no-var': 'off' },
  },
]);
