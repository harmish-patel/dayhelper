import type { TextInputProps } from 'react-native';

// Spread on a single-line TextInput whose keyboard key should read "Next", next
// to `onSubmitEditing={() => nextRef.current?.focus()}` (issue #136,
// criterion 3). Presentation only: the value is not validated or trimmed
// (R37). `submitBehavior: 'submit'` keeps the keyboard up while focus moves,
// so it does not drop and rise again.
//
// Only fields on the text keyboard take part: number and decimal pads have no
// return key on iOS, so a chain skips them and they are reached by tapping.
export const NEXT_KEY: Pick<
  TextInputProps,
  'returnKeyType' | 'submitBehavior'
> = {
  returnKeyType: 'next',
  submitBehavior: 'submit',
};
