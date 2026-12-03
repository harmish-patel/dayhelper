import { StyleSheet } from 'react-native';

// True when a text field is drawn as a box (a background, no underline only), issue #65.
export const isBox = (field: { props: { style?: unknown } }) => {
  const style = StyleSheet.flatten(field.props.style as never) as Record<
    string,
    unknown
  >;
  return style.backgroundColor !== undefined && !style.borderBottomWidth;
};
