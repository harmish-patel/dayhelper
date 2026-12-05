// Jest for the local flavor (`npm run test:local`): only `*.local.test.*` files, with
// `./name` resolving to name.local.ts(x). Everything else runs in the connected run
// (jest.config.js).
const { jestConfigFor } = require('./flavors');

module.exports = {
  ...jestConfigFor('local'),
  testMatch: ['**/*.local.test.[jt]s?(x)'],
};
