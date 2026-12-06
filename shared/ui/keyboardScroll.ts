import type { ScrollViewProps } from 'react-native';

// Props for a ScrollView that holds text fields. On iOS the keyboard does not resize the screen,
// so the scroll view lifts its own content above the keyboard (`automaticallyAdjustKeyboardInsets`
// scrolls the focused field into view) and a drag down on the list dismisses the keyboard
// ("on-drag" works on both platforms; Android ignores the iOS-only prop).
export const keyboardScrollProps: Pick<
  ScrollViewProps,
  'automaticallyAdjustKeyboardInsets' | 'keyboardDismissMode'
> = {
  automaticallyAdjustKeyboardInsets: true,
  keyboardDismissMode: 'on-drag',
};
