import type { ScrollViewProps } from 'react-native';

// Keyboard avoidance: ONE mechanism on both platforms (issue #123), react-native-keyboard-controller.
//
// Why not the built-ins: `automaticallyAdjustKeyboardInsets` is iOS only, and on Android the window
// either resizes (adjustResize) or not (edge-to-edge), depending on the Android version and on
// whether the view is in a Modal's own window. `KeyboardAvoidingView` then lifts content that the
// window already lifted, or does not lift it at all, and the focused field ends up hidden or the
// screen keeps scrolling. The library reads the keyboard's real size from the system on every
// version and moves content once.
//
// The rule, so nobody adds a second mechanism:
//   - A screen with text fields (also sign-in) scrolls in a `KeyboardAwareScrollView` (it brings the focused field
//     just above the keyboard, once, also when Next moves to another field).
//   - A bottom sheet is lifted by the library's `KeyboardAvoidingView` (shared/ui/BottomSheet.tsx),
//     the sheet shrinks by the keyboard's height (useKeyboardState), and its body is a
//     KeyboardAwareScrollView, so a low field of a tall sheet still scrolls into view.
//   - Never use RN's own `KeyboardAvoidingView`, `automaticallyAdjustKeyboardInsets`, or
//     `windowSoftInputMode` tricks, and never nest one mechanism inside the other.
// `<KeyboardProvider>` sits at the root of both apps (App.connected.tsx, App.local.tsx).
export {
  KeyboardAwareScrollView,
  KeyboardAvoidingView,
  KeyboardProvider,
  useKeyboardState,
} from 'react-native-keyboard-controller';

// Props every text-field screen passes to its KeyboardAwareScrollView: taps on buttons still work
// with the keyboard open, a drag down closes it, and the focused field stops 24 points above the
// keyboard (room for its label and the field's error line).
export const keyboardScrollProps: Pick<
  ScrollViewProps,
  'keyboardShouldPersistTaps' | 'keyboardDismissMode'
> & { bottomOffset: number } = {
  keyboardShouldPersistTaps: 'handled',
  keyboardDismissMode: 'on-drag',
  bottomOffset: 24,
};
