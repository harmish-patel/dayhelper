import { forwardRef } from 'react';
import {
  Pressable,
  StyleSheet,
  TouchableOpacity,
  type StyleProp,
  type TouchableOpacityProps,
  type View,
  type ViewStyle,
} from 'react-native';

import useReducedMotion from './useReducedMotion';

// The smallest tap area the app allows (dp). Every button, link and chip uses Touchable instead of
// TouchableOpacity so none of them can be smaller (story #63).
export const MIN_TOUCH_SIZE = 44;

// Style a Touchable ends up with: at least 44 by 44, content centred on the axes the caller did
// not set itself, then the caller's own style on top.
export function touchableStyle(
  style: StyleProp<ViewStyle>,
): StyleProp<ViewStyle> {
  const own = StyleSheet.flatten(style) ?? {};
  const isRow = own.flexDirection === 'row';
  return [
    {
      minWidth: MIN_TOUCH_SIZE,
      minHeight: MIN_TOUCH_SIZE,
      ...(isRow ? { alignItems: 'center' } : { justifyContent: 'center' }),
    },
    style,
  ];
}

const Touchable = forwardRef<View, TouchableOpacityProps>(function Touchable(
  { style, ...rest },
  ref,
) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) {
    // TouchableOpacity fades on press; Pressable shows the pressed look at once.
    const { activeOpacity = 0.2, disabled, ...pressableProps } = rest;
    return (
      <Pressable
        ref={ref}
        {...(pressableProps as object)}
        disabled={disabled}
        style={({ pressed }) => [
          touchableStyle(style),
          pressed && { opacity: activeOpacity },
        ]}
      />
    );
  }
  return (
    <TouchableOpacity
      ref={ref as never}
      {...rest}
      style={touchableStyle(style)}
    />
  );
});

export default Touchable;
