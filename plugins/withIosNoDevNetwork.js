const { withInfoPlist } = require('expo/config-plugins');

// Issue #97, criterion 4: expo-dev-client puts the development server's local-network keys in
// Info.plist (the Bonjour service the launcher looks for, its usage text, ATS exception). The
// store app makes no network call and has no launcher, so it asks for no local network: those
// keys are removed from the production build. Dev and preview keep them (Metro needs them).
const KEYS = [
  'NSLocalNetworkUsageDescription',
  'NSBonjourServices',
  'NSAppTransportSecurity',
];

function removeDevNetworkKeys(plist) {
  for (const key of KEYS) delete plist[key];
  return plist;
}

const withIosNoDevNetwork = (config) =>
  withInfoPlist(config, (c) => {
    c.modResults = removeDevNetworkKeys(c.modResults);
    return c;
  });

module.exports = withIosNoDevNetwork;
module.exports.removeDevNetworkKeys = removeDevNetworkKeys;
module.exports.KEYS = KEYS;
