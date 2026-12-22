const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

// A Release build embeds the JS bundle in the "Bundle React Native code"
// build phase, and that phase reads app.config.js with whatever APP_VARIANT the shell had.
// Built without it, a production app would get the dev build's config and code.
// ios/.xcode.env is sourced by that phase, so the variant is written there at prebuild: the
// project then carries its own variant and a build cannot disagree with it.
const START = '# --- app variant, written by withIosBundleEnv ---';
const END = '# --- end app variant ---';

function block(variant) {
  return `${START}\nexport APP_VARIANT=${variant}\n${END}\n`;
}

function applyBundleEnv(text, variant) {
  const re = new RegExp(`${START}[\\s\\S]*?${END}\\n?`);
  const stripped = text.replace(re, '');
  const sep = stripped === '' || stripped.endsWith('\n') ? '' : '\n';
  return `${stripped}${sep}${block(variant)}`;
}

const withIosBundleEnv = (config, { variant }) =>
  withDangerousMod(config, [
    'ios',
    (c) => {
      const file = path.join(c.modRequest.platformProjectRoot, '.xcode.env');
      const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      fs.writeFileSync(file, applyBundleEnv(text, variant));
      return c;
    },
  ]);

module.exports = withIosBundleEnv;
module.exports.applyBundleEnv = applyBundleEnv;
