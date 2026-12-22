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
  return (
    <>
      <TextInput
        {...props}
        keyboardType={keyboardType}
        inputAccessoryViewID={ios ? id : undefined}
      />
      {ios ? (
        <InputAccessoryView nativeID={id}>
          <View style={styles.bar}>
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
