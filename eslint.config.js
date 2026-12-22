// eslint-config-expo: Expo's official ESLint config, which covers React Native and Metro.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Only localdb/expoSqlite.ts imports `expo-sqlite`, so everything else runs unchanged in Jest.
// Nothing in localdb/ reads `readToday` (the phone's today is localToday(), never input).
const EXPO_SQLITE = {
  name: 'expo-sqlite',
  message: 'Only localdb/expoSqlite.ts imports expo-sqlite.',
};
const READ_TODAY = {
  selector: "Identifier[name='readToday']",
  message: 'localdb/ uses localToday(), never readToday (LQ13).',
};

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      'no-restricted-imports': ['error', { paths: [EXPO_SQLITE] }],
    },
  },
  {
    files: ['localdb/**'],
    rules: {
      'no-restricted-syntax': ['error', READ_TODAY],
    },
  },
  {
    files: ['localdb/expoSqlite.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    // Node scripts run outside the app.
    files: ['scripts/**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        __dirname: 'readonly',
        require: 'readonly',
        process: 'readonly',
        console: 'readonly',
      },
    },
  },
]);
