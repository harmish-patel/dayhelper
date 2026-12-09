import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Touchable from '../../shared/ui/Touchable';
import {
  colors,
  fonts,
  HEADING_MAX_SCALE,
  labelText,
  radii,
  useLargeText,
} from '../../shared/ui';
import { QUICK_CHECK_IN_PRESETS } from './hooks/journalHookTypes';

type Props = {
  // The saved entry's note, or null/undefined when the day has none. A preset shows as logged
  // while its line is in it, so the marker comes from what is saved and never from a tap alone.
  note: string | null | undefined;
  // A tap only fills the day's reflection form below; the person picks the feeling and saves.
  onApply: (presetId: (typeof QUICK_CHECK_IN_PRESETS)[number]['id']) => void;
  // True while the reflection is being saved: a tap then would be lost when the form closes.
  disabled?: boolean;
};

// "One-tap check-in": six presets that add a note line, a symptom and an energy to the day's
// reflection form. They never save and never rate the day. Mount it with `key` set to the day.
export default function QuickCheckInCard({ note, onApply, disabled }: Props) {
  const largeText = useLargeText();

  function tap(preset: (typeof QUICK_CHECK_IN_PRESETS)[number]) {
    // Already saved in today's note: nothing to add.
    if (disabled || note?.includes(preset.noteLine)) return;
    onApply(preset.id);
    // The form may be off-screen, so say what happened.
    AccessibilityInfo.announceForAccessibility('Added to your reflection');
  }

  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>ONE-TAP CHECK-IN</Text>
      <Text maxFontSizeMultiplier={HEADING_MAX_SCALE} style={styles.title}>
        Quick-action presets
      </Text>
      <Text style={styles.hint}>
        Tap to add a line to your reflection, then choose how the day felt
      </Text>
      <View style={styles.list}>
        {QUICK_CHECK_IN_PRESETS.map((preset) => {
          const logged = !!note?.includes(preset.noteLine);
          return (
            <Touchable
              key={preset.id}
              style={[
                styles.button,
                largeText && styles.buttonLarge,
                logged && styles.buttonLogged,
              ]}
              onPress={() => tap(preset)}
              accessibilityRole="button"
              accessibilityState={{ selected: logged, disabled: !!disabled }}
            >
              <Text style={styles.buttonText}>{preset.label}</Text>
              {logged && (
                <Ionicons
                  testID="quick-check-in-logged"
                  name="checkmark-circle"
                  size={18}
                  color={colors.accent}
                />
              )}
            </Touchable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
    gap: 4,
  },
  kicker: { ...labelText, fontSize: 14, color: colors.accent },
  title: { fontFamily: fonts.serif, fontSize: 16, color: colors.foreground },
  hint: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  list: { gap: 10, marginTop: 10 },
  button: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.xl,
    backgroundColor: `${colors.muted}4D`,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  // Less side padding, so the preset's words keep the card's width at large text.
  buttonLarge: { paddingHorizontal: 10 },
  buttonLogged: {
    borderColor: colors.accent,
    backgroundColor: `${colors.accent}1F`,
  },
  buttonText: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.foreground,
  },
});
