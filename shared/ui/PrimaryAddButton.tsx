import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text } from 'react-native';
import Touchable from './Touchable';
import useLargeText, { LABEL_MAX_SCALE } from './useLargeText';

import { colors, fonts, radii } from './theme';

// The one "add" call to action shared by the Appointments, Medications and
// Tasks tabs (and the Medications empty state), so they cannot drift apart.
export default function PrimaryAddButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  // At large text the icon goes above the label and the side padding shrinks, so a long word like
  // "medication" keeps the button's full width and is not broken (issue #138).
  const largeText = useLargeText();
  return (
    <Touchable
      style={[styles.button, largeText && styles.buttonLarge]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Ionicons name="add" size={20} color={colors.primaryForeground} />
      {/* Capped at the largest size only: on an iPhone SE "appointment" is about as wide as the button. */}
      <Text maxFontSizeMultiplier={LABEL_MAX_SCALE} style={styles.label}>
        {label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'stretch',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  // No side padding: on an iPhone SE "appointment" alone is only a few points narrower than the button
  // (issue #138, QA round 1), so any padding would break it.
  buttonLarge: {
    flexDirection: 'column',
    gap: 2,
    paddingHorizontal: 0,
  },
  // Shrinks, so at large text the label wraps inside the button instead of running past its edges.
  label: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.primaryForeground,
  },
});
