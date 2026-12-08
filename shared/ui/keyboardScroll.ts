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
//   - A bottom sheet (shared/ui/BottomSheet.tsx) does not move or shrink for the keyboard: its body
//     is a KeyboardAwareScrollView, which adds room below the form and scrolls the focused field
//     (also a low field of a tall sheet) just above the keyboard. The keyboard covers the footer
//     while it is open; a drag down closes it. (Issue #137: a KeyboardAvoidingView lift around
//     that scroller moved the field after the library measured it, so the body scrolled too far on
//     focus and back on the next keystroke.)
//   - Never use a `KeyboardAvoidingView` (RN's or the library's), `automaticallyAdjustKeyboardInsets`,
//     or `windowSoftInputMode` tricks, and never nest one mechanism inside the other.
// `<KeyboardProvider>` sits at the root of both apps (App.connected.tsx, App.local.tsx).
export {
  KeyboardAwareScrollView,
  KeyboardProvider,
} from 'react-native-keyboard-controller';
export type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';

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
