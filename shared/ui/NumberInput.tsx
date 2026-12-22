import { useId } from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputProps,
} from 'react-native';

import { colors, fonts } from './theme';

// A field typed on the number or phone pad. Those pads have no Return key on iOS, so this puts a
// "Done" button in a bar on top of the keyboard. Android's keyboards have their own.
export default function NumberInput({
  keyboardType = 'number-pad',
  ...props
}: TextInputProps & { ref?: React.Ref<TextInput> }) {
  const id = useId();
  const ios = Platform.OS === 'ios';
  // The bar's height must be a whole number. The keyboard library compares the keyboard's height
  // (the bar included) with !==, and gets it in single precision when the keyboard moves and in
  // double when it has stopped: with a fraction such as 1/3 (a hairline border) the two differ, so
  // at the next digit it took the keyboard for resized and scrolled the field back behind the pad.
  const { fontScale } = useWindowDimensions();
  const barHeight = Math.max(MIN_BAR_HEIGHT, Math.ceil(DONE_LINE * fontScale));
  return (
    <>
      <TextInput
        {...props}
        keyboardType={keyboardType}
        inputAccessoryViewID={ios ? id : undefined}
      />
      {ios ? (
        <InputAccessoryView nativeID={id}>
          <View
            style={[styles.bar, { height: barHeight }]}
            testID="number-done-bar"
          >
            <Pressable
              onPress={() => Keyboard.dismiss()}
              accessibilityRole="button"
              accessibilityLabel="Done"
              style={styles.done}
            >
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      ) : null}
    </>
  );
}

const MIN_BAR_HEIGHT = 44;
// "Done" and its border, at text scale 1.
const DONE_LINE = 21;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  done: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  doneText: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.primary,
  },
});
