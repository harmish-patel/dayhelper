// eslint-config-expo (not @alsli-lite/shared's base) — Expo's official ESLint config already
// covers React Native + Metro-specific rules correctly; mobile similarly opts out of
// @alsli-lite/shared's tsconfig.base.json in favor of expo/tsconfig.base for the same reason.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Flavored modules: `./App` is App.connected.tsx or App.local.tsx. Lint only
// needs to know the import resolves in some flavor; `npm run typecheck` checks each flavor's
// imports for real.
const FLAVORED = ['connected', 'local'].flatMap((flavor) =>
  ['.ts', '.tsx', '.js', '.jsx'].map((ext) => `.${flavor}${ext}`),
);

// The local data layer (ARCHITECTURE.md section 8.3): `localdb/` and
// `expo-sqlite` are reached only from `*.local.*` files, so the connected bundle never holds them.
// Inside `localdb/` only expoSqlite.ts imports `expo-sqlite`, and nothing there reads
// `readToday` (the phone's today is localToday(), never input). The local app also never imports
// Apollo, graphql-js or the secure store.
const LOCALDB = {
  group: ['**/localdb', '**/localdb/**'],
  message:
    'localdb/ is only for *.local.* files (and itself), so the connected bundle never holds it.',
};
const EXPO_SQLITE = {
  name: 'expo-sqlite',
  message: 'Only localdb/expoSqlite.ts imports expo-sqlite.',
};
const READ_TODAY = {
  selector: "Identifier[name='readToday']",
  message: 'localdb/ uses localToday(), never readToday (LQ13).',
};
const NO_BACKEND = 'The local app has no backend, no accounts and no Apollo.';
const NOT_IN_LOCAL_PATTERN = {
  group: ['@apollo/client', '@apollo/client/**'],
  message: NO_BACKEND,
};
const NOT_IN_LOCAL_PATHS = ['graphql', 'expo-secure-store'].map((name) => ({
  name,
  message: NO_BACKEND,
}));

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [EXPO_SQLITE], patterns: [LOCALDB] },
      ],
    },
  },
  {
    files: ['**/*.local.{ts,tsx,js,jsx}', '**/*.local.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [EXPO_SQLITE, ...NOT_IN_LOCAL_PATHS],
          patterns: [NOT_IN_LOCAL_PATTERN],
        },
      ],
    },
  },
  {
    files: ['localdb/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [EXPO_SQLITE, ...NOT_IN_LOCAL_PATHS],
          patterns: [NOT_IN_LOCAL_PATTERN],
        },
      ],
      'no-restricted-syntax': ['error', READ_TODAY],
    },
  },
  {
    files: ['localdb/expoSqlite.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: NOT_IN_LOCAL_PATHS, patterns: [NOT_IN_LOCAL_PATTERN] },
      ],
      'no-restricted-syntax': ['error', READ_TODAY],
    },
  },
  {
    settings: {
      'import/resolver': {
        node: {
          extensions: [
            ...FLAVORED,
            '.ts',
            '.tsx',
            '.d.ts',
            '.js',
            '.jsx',
            '.json',
          ],
        },
      },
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
