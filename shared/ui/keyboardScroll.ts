import { useEffect, type RefObject } from 'react';
import { Platform, type ScrollViewProps } from 'react-native';
import {
  KeyboardEvents,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';

// Keyboard avoidance: ONE mechanism on both platforms, react-native-keyboard-controller.
//
// Why not the built-ins: `automaticallyAdjustKeyboardInsets` is iOS only, and on Android the window
// either resizes (adjustResize) or not (edge-to-edge), depending on the Android version and on
// whether the view is in a Modal's own window. `KeyboardAvoidingView` then lifts content that the
// window already lifted, or does not lift it at all, and the focused field ends up hidden or the
// screen keeps scrolling. The library reads the keyboard's real size from the system on every
// version and moves content once.
//
// The rule, so nobody adds a second mechanism:
//   - A screen with text fields scrolls in a `KeyboardAwareScrollView` (it brings the focused field
//     just above the keyboard, once, also when Next moves to another field).
//   - A bottom sheet (shared/ui/BottomSheet.tsx) does not move or shrink for the keyboard: its body
//     is a KeyboardAwareScrollView, which adds room below the form and scrolls the focused field
//     (also a low field of a tall sheet) just above the keyboard. (A KeyboardAvoidingView lift around
//     that scroller moved the field after the library measured it, so the body scrolled too far on
//     focus and back on the next keystroke.)
//   - So that Save can be reached without closing the keyboard, the sheet's pinned footer, and only
//     it, slides up onto the keyboard (a transform: the body does not move or resize), and the body
//     keeps the footer's height free under the focused field (bottomOffset). Do not move the footer
//     into the body for the keyboard: that remounted its buttons, which dropped a press in progress,
//     and grew the content, which scrolled a second time. At the largest text sizes, and where the
//     sheet is too short for a lifted footer, the footer is always at the end of the body and is
//     scrolled to; which of the two is decided from the layout, never by the keyboard showing.
//   - A failed save's message goes to BottomSheet's `error`, which shows it above the body: at the
//     end of the form it was behind the footer and the keyboard.
//   - The number and phone pads carry a "Done" bar (NumberInput). The library's frame by frame
//     heights leave that bar out, so its scroll stops short and the field can end up behind the bar:
//     useRemeasureAboveNumberPad has it measure once more. Every KeyboardAwareScrollView with a
//     NumberInput in it uses that hook.
//   - On iOS only a drag down onto the keyboard closes it; on Android any drag does.
//   - Never use a `KeyboardAvoidingView` (RN's or the library's), `automaticallyAdjustKeyboardInsets`,
//     or `windowSoftInputMode` tricks, and never nest one mechanism inside the other.
// `<KeyboardProvider>` sits at the root of the app (App.tsx).
export {
  KeyboardAwareScrollView,
  KeyboardEvents,
  KeyboardProvider,
} from 'react-native-keyboard-controller';
export type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';

// Props every text-field screen passes to its KeyboardAwareScrollView: taps on buttons still work
// with the keyboard open, scrolling leaves it open (on iOS only a drag down onto the keyboard closes
// it, so a save button below the fields can be scrolled to), and the focused field stops 24 points
// above the keyboard (room for its label and the field's error line).
export const keyboardScrollProps: Pick<
  ScrollViewProps,
  'keyboardShouldPersistTaps' | 'keyboardDismissMode'
> & { bottomOffset: number } = {
  keyboardShouldPersistTaps: 'handled',
  keyboardDismissMode: Platform.OS === 'ios' ? 'interactive' : 'on-drag',
  bottomOffset: 24,
};

// Once a number or phone pad is up, asks the library to bring the focused field above it again, this
// time counting the "Done" bar. Other keyboards are left alone: they get their one scroll.
export function useRemeasureAboveNumberPad(
  scrollRef: RefObject<KeyboardAwareScrollViewRef | null>,
) {
  useEffect(() => {
    const shown = KeyboardEvents.addListener('keyboardDidShow', (event) => {
      if (event.type === 'number-pad' || event.type === 'phone-pad') {
        scrollRef.current?.assureFocusedInputVisible();
      }
    });
    return () => shown.remove();
  }, [scrollRef]);
}
