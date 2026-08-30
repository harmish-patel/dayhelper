// eslint-config-expo (not @alsli-lite/shared's base) — Expo's official ESLint config already
// covers React Native + Metro-specific rules correctly; mobile similarly opts out of
// @alsli-lite/shared's tsconfig.base.json in favor of expo/tsconfig.base for the same reason.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([expoConfig]);
