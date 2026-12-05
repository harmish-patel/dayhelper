// Jest for the connected flavor, the default (`npm test`). jest.local.config.js runs the local
// flavor's tests (`npm run test:local`), and jest.tz.config.js the extra time-zone runs.
//
// Which tests run where: `*.local.test.*` only in the local run, `*.connected.test.*` only here,
// and every other test (flavor-independent code, and today's tests, which mostly use Apollo)
// only here, so nothing runs twice.
const { jestConfigFor } = require('./flavors');

const connected = jestConfigFor('connected');
connected.testPathIgnorePatterns.push('\\.local\\.test\\.[jt]sx?$');

module.exports = connected;
