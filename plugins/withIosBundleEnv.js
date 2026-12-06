const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

// Issue #97 (QA round 1): a Release build embeds the JS bundle in the "Bundle React Native code"
// build phase, and that phase reads app.config.js with whatever APP_FLAVOR / APP_VARIANT the
// shell had. Built without them, a local production app got the connected app's bundle and
// config. ios/.xcode.env is sourced by that phase, so the pair is written there at prebuild:
// the project then carries its own flavor and a build cannot disagree with it.
const START = '# --- alsli flavor, written by withIosBundleEnv ---';
const END = '# --- end alsli flavor ---';

function block(flavor, variant) {
  return `${START}\nexport APP_FLAVOR=${flavor}\nexport APP_VARIANT=${variant}\n${END}\n`;
}

function applyBundleEnv(text, flavor, variant) {
  const re = new RegExp(`${START}[\\s\\S]*?${END}\\n?`);
  const stripped = text.replace(re, '');
  const sep = stripped === '' || stripped.endsWith('\n') ? '' : '\n';
  return `${stripped}${sep}${block(flavor, variant)}`;
}

const withIosBundleEnv = (config, { flavor, variant }) =>
  withDangerousMod(config, [
    'ios',
    (c) => {
      const file = path.join(c.modRequest.platformProjectRoot, '.xcode.env');
      const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      fs.writeFileSync(file, applyBundleEnv(text, flavor, variant));
      return c;
    },
  ]);

module.exports = withIosBundleEnv;
module.exports.applyBundleEnv = applyBundleEnv;
