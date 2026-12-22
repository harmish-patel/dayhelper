// eslint-config-expo: Expo's official ESLint config, which covers React Native and Metro.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Only localdb/expoSqlite.ts imports `expo-sqlite`, so everything else runs unchanged in Jest.
const EXPO_SQLITE = {
  name: 'expo-sqlite',
  message: 'Only localdb/expoSqlite.ts imports expo-sqlite.',
};

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      'no-restricted-imports': ['error', { paths: [EXPO_SQLITE] }],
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
        Buffer: 'readonly',
        TextDecoder: 'readonly',
        module: 'writable',
      },
    },
  },
]);
