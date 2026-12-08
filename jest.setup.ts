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
