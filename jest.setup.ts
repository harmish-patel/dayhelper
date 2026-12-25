// Runs before every test file (see "setupFilesAfterEnv" in package.json).
//
// @expo/vector-icons loads fonts through expo-font, which needs expo-asset, and Jest cannot
// resolve that (it only exists nested under `expo/node_modules`). Tests have no use for real
// glyphs, so every icon becomes a plain element: snapshots then show `<Ionicons name="add" />`
// instead of a font-dependent render.
jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
  MaterialCommunityIcons: 'MaterialCommunityIcons',
}));

// The keyboard library's own Jest mock: a plain KeyboardAvoidingView / KeyboardAwareScrollView
// with no native module behind them (keyboard behaviour is checked on a device, not in Jest).
jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);

// React Native's Jest mock reports a font scale of 2, which is "large text" for the layouts that
// switch at 1.5x. Tests run at the normal text size unless one sets its own (see largeText.test.tsx).
import { Dimensions } from 'react-native';
Dimensions.set({
  window: { ...Dimensions.get('window'), fontScale: 1 },
  screen: { ...Dimensions.get('screen'), fontScale: 1 },
});

// The dev seed loads only in dev and preview builds; Metro inlines this value in a real build
// (app.config.js sets it). Tests run as a dev build; the production case mocks the variant.
process.env.EXPO_PUBLIC_APP_VARIANT = 'dev';

// The phone's database module becomes the Node one (better-sqlite3), so the provider and the
// hooks run unchanged in Jest. Only the app imports ./expoSqlite (localdb/expoSqlite.test.ts
// takes the mock off to test the real one).
jest.mock('./localdb/expoSqlite', () =>
  require('./localdb/testing/nodeSqlite'),
);
// Same for the photo files: an in-memory folder.
jest.mock('./localdb/expoFiles', () => require('./localdb/testing/nodeFiles'));
// The remembered tab's storage (shared/store/prefStore): the library's own in-memory mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// And the iOS backup flag: an in-memory folder tree with a flag per path.
jest.mock('./localdb/backupNative', () =>
  require('./localdb/testing/fakeBackupNative'),
);
