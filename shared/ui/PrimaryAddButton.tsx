import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';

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
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Ionicons name="add" size={20} color={colors.primaryForeground} />
      <Text style={styles.label}>{label}</Text>
    </TouchableOpacity>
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
  label: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.primaryForeground,
  },
});
