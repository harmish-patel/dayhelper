import { Pressable, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, useReducedMotion } from '../../shared/ui';

// How a dose looks on a given day:
//   taken   - ticked (check mark)
//   pending - today, not ticked yet (empty circle)
//   missed  - a past day, not ticked (red, warning icon)
//   future  - a day after today (clock, not tappable)
export type DoseChipState = 'taken' | 'pending' | 'missed' | 'future';

// The pill is about 30 dp tall; this slop brings the tap area to 44 or more (story #63). Chips sit
// DOSE_CHIP_COLUMN_GAP apart across and DOSE_CHIP_ROW_GAP apart down (JournalScreen), and each slop
// is at most half its gap, so the tap areas of two chips never overlap.
export const DOSE_CHIP_COLUMN_GAP = 6;
export const DOSE_CHIP_ROW_GAP = 14;
export const DOSE_CHIP_HIT_SLOP = { top: 7, bottom: 7, left: 3, right: 3 };

const TAKEN_COLOR = '#2f7a5c';
const MISSED_COLOR = '#c0392b';
const MUTED_COLOR = colors.mutedForeground;

export default function DoseChip({
  label,
  state,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  state: DoseChipState;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const reduceMotion = useReducedMotion();
  // TouchableOpacity fades on press; Pressable shows the press at once (reduce motion).
  const Tap = reduceMotion ? Pressable : TouchableOpacity;
  const isFuture = state === 'future';
  const color =
    state === 'taken'
      ? TAKEN_COLOR
      : state === 'missed'
        ? MISSED_COLOR
        : MUTED_COLOR;

  return (
    <Tap
      style={[
        styles.chip,
        state === 'taken' && styles.chipTaken,
        state === 'missed' && styles.chipMissed,
        isFuture && styles.chipFuture,
      ]}
      disabled={isFuture}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: isFuture, checked: state === 'taken' }}
      testID={`dose-chip-${state}`}
      hitSlop={DOSE_CHIP_HIT_SLOP}
    >
      {state === 'taken' && (
        <Ionicons
          testID="dose-chip-icon"
          name="checkmark-circle-outline"
          size={16}
          color={color}
        />
      )}
      {state === 'pending' && (
        <Ionicons
          testID="dose-chip-icon"
          name="ellipse-outline"
          size={16}
          color={color}
        />
      )}
      {state === 'missed' && (
        <Ionicons
          testID="dose-chip-icon"
          name="alert-circle-outline"
          size={16}
          color={color}
        />
      )}
      {isFuture && (
        <Ionicons
          testID="dose-chip-icon"
          name="time-outline"
          size={14}
          color={color}
        />
      )}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  chipTaken: { borderColor: '#a9cbbd', backgroundColor: '#e3efe9' },
  chipMissed: { borderColor: '#e8bdb7', backgroundColor: '#fbeceb' },
  chipFuture: { backgroundColor: '#f7f5f0' },
  label: { fontSize: 14, fontWeight: '600' },
});
