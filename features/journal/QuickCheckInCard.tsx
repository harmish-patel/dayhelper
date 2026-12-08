import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
import {
  QUICK_CHECK_IN_ERROR,
  QUICK_CHECK_IN_PRESETS,
} from './hooks/journalHookTypes';

type Props = {
  // The saved entry's note, or null/undefined when the day has none. A preset shows as logged
  // while its line is in it, so the marker comes from what is saved and never from a tap alone.
  note: string | null | undefined;
  // True while the reflection below has unsaved changes: a tap would save over them.
  disabled?: boolean;
  // Resolves to true when saved, false when it failed.
  onApply: (
    presetId: (typeof QUICK_CHECK_IN_PRESETS)[number]['id'],
  ) => Promise<boolean>;
};

// "One-tap check-in": six presets that save the day's entry at once. Mount it with `key` set to
// the day so the error and the busy state do not follow a day switch.
export default function QuickCheckInCard({
  note,
  onApply,
  disabled = false,
}: Props) {
  const largeText = useLargeText();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function tap(preset: (typeof QUICK_CHECK_IN_PRESETS)[number]) {
    // Already logged today: nothing to do, not even a save that would reset the feeling.
    if (busy || disabled || note?.includes(preset.noteLine)) return;
    setBusy(true);
    setFailed(false);
    const saved = await onApply(preset.id);
    setBusy(false);
    setFailed(!saved);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>ONE-TAP CHECK-IN</Text>
      <Text maxFontSizeMultiplier={HEADING_MAX_SCALE} style={styles.title}>
        Quick-action presets
      </Text>
      <Text style={styles.hint}>Tap once to log without typing</Text>
      {disabled && (
        <Text style={styles.hint}>
          Save or cancel your reflection below to use a preset.
        </Text>
      )}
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
              disabled={busy || disabled}
              accessibilityRole="button"
              accessibilityState={{
                selected: logged,
                disabled: busy || disabled,
              }}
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
      {failed && (
        <Text style={styles.error} accessibilityRole="alert">
          {QUICK_CHECK_IN_ERROR}
        </Text>
      )}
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
  error: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
    marginTop: 8,
  },
});
