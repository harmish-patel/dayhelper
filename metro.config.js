// Picks the app flavor's files at bundle time (APP_FLAVOR, see app.config.js and flavors.js).
// `import App from './App'` resolves to App.local.tsx or App.connected.tsx, because the flavor's
// extensions come before the plain ones; the other flavor's files are never bundled, so the
// local app ships no Apollo or login code. Switching flavor means restarting Metro with the
// other flavor (npm run start:local / start:connected).
const { getDefaultConfig } = require('expo/metro-config');
const { flavorExtensions } = require('./flavors');

const config = getDefaultConfig(__dirname);

config.resolver.sourceExts = [
  ...flavorExtensions(config.resolver.sourceExts),
  ...config.resolver.sourceExts,
];

module.exports = config;
