// Jest (`npm test`). jest.tz.config.js runs the date-sensitive tests again in other time zones.
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/.expo/'],
  // The phone's database module becomes the Node one (better-sqlite3), so the provider and the
  // hooks run unchanged in Jest. Only the app imports ./expoSqlite.
  moduleNameMapper: {
    '(^|/)expoSqlite$': '<rootDir>/localdb/testing/nodeSqlite',
    // Same for the photo files: an in-memory folder.
    '(^|/)expoFiles$': '<rootDir>/localdb/testing/nodeFiles',
    // And the iOS backup flag: an in-memory folder tree with a flag per path.
    '(^|/)backupNative$': '<rootDir>/localdb/testing/fakeBackupNative',
  },
};
