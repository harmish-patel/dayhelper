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

module.exports = defineConfig([
  expoConfig,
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
