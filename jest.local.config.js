// Jest for the local flavor (`npm run test:local`): only `*.local.test.*` files, with
// `./name` resolving to name.local.ts(x). Everything else runs in the connected run
// (jest.config.js).
const { jestConfigFor } = require('./flavors');

module.exports = {
  ...jestConfigFor('local'),
  testMatch: ['**/*.local.test.[jt]s?(x)'],
  // The phone's database module becomes the Node one (better-sqlite3), so the provider and the
  // hooks run unchanged in Jest (proposal section 3.6). Only the app imports ./expoSqlite.
  moduleNameMapper: {
    '(^|/)expoSqlite$': '<rootDir>/localdb/testing/nodeSqlite',
    // Same for the photo files: an in-memory folder.
    '(^|/)expoFiles$': '<rootDir>/localdb/testing/nodeFiles',
    // And the iOS backup flag: an in-memory folder tree with a flag per path.
    '(^|/)backupNative$': '<rootDir>/localdb/testing/fakeBackupNative',
  },
};
