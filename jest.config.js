// Jest (`npm test`). jest.tz.config.js runs the date-sensitive tests again in other time zones.
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/.expo/'],
};
