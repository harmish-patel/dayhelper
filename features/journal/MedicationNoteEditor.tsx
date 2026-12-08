import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
// The cap, from the shared rule (not the package index, which pulls in Node-only code).
import { MEDICATION_NOTE_MAX_LENGTH } from '@alsli-lite/shared/dist/medication/dayNote';

import {
  MEDICATION_NOTE_REFUSED_ERROR,
  MEDICATION_NOTE_SAVE_ERROR,
} from '../medications/hooks/medicationHookTypes';
import {
  colors,
  fonts,
  labelText,
  radii,
  useLongField,
  usePlaceholder,
} from '../../shared/ui';

// What differs between the notes this editor serves; the defaults are the medication note's.
export type NoteEditorCopy = {
  label: string;
  placeholder: string;
  accessibilityLabel: string;
  maxLength: number;
  saveError: string;
  refusedError: string;
  // The buttons' wording; "Clear note" and "Save note" when left out.
  clearLabel?: string;
  saveLabel?: string;
  // One-tap phrases under the box: tapping one adds its text after what is there, on a new line.
  // Nothing is saved until Save.
  presets?: readonly string[];
};

export const MEDICATION_NOTE_PRESETS = [
  'Held dose',
  'Swallowing difficulty',
  'Took late',
  'Need refill',
] as const;

const MEDICATION_COPY: NoteEditorCopy = {
  label: 'DOSE OR TOLERANCE NOTE',
  placeholder:
    'Note late dose, held dose, swallowing difficulty, or side effects...',
  accessibilityLabel: 'Dose or tolerance note',
  maxLength: MEDICATION_NOTE_MAX_LENGTH,
  saveError: MEDICATION_NOTE_SAVE_ERROR,
  refusedError: MEDICATION_NOTE_REFUSED_ERROR,
  presets: MEDICATION_NOTE_PRESETS,
};

type Props = {
  // Label, placeholder and messages; the medication note's when left out.
  copy?: NoteEditorCopy;
  // The saved note, or null/undefined when the day has none. Shows "Clear note" when there is one.
  note: string | null | undefined;
  // Resolves to 'saved' when saved, else why it failed. A blank text clears the note.
  onSave: (text: string) => Promise<'saved' | 'failed' | 'refused'>;
  onCancel: () => void;
};

// The dose or tolerance note editor inside a medication's row on the Journal. It mounts when the
// editor opens, so its text starts from the saved note each time. A failed save keeps the text and
// shows MEDICATION_NOTE_SAVE_ERROR; the parent closes the editor once a save succeeds.
export default function MedicationNoteEditor({
  copy = MEDICATION_COPY,
  note,
  onSave,
  onCancel,
}: Props) {
  const hint = usePlaceholder();
  // Notes grow at large text, except while typed in (keeps the caret above the keyboard).
  const longField = useLongField();
  const [text, setText] = useState(note ?? '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<'failed' | 'refused' | null>(null);

  async function submit(value: string) {
    if (saving) return;
    setSaving(true);
    setFailed(null);
    const saved = await onSave(value);
    // A saved note closes the editor, so only a failure is shown here.
    if (saved !== 'saved') {
      setSaving(false);
      setFailed(saved);
    }
  }

  function addPreset(phrase: string) {
    setText((current) =>
      (current.trim() === '' ? phrase : `${current}\n${phrase}`).slice(
        0,
        copy.maxLength,
      ),
    );
  }

  return (
    <View style={styles.editor}>
      <Text style={styles.label}>{copy.label}</Text>
      <TextInput
        style={[styles.input, longField.style]}
        multiline
        onFocus={longField.onFocus}
        onBlur={longField.onBlur}
        autoFocus
        maxLength={copy.maxLength}
        placeholder={hint(copy.placeholder)}
        placeholderTextColor={colors.mutedForeground}
        value={text}
        onChangeText={setText}
        accessibilityLabel={copy.accessibilityLabel}
      />
      {!!copy.presets?.length && (
        <View style={styles.presetRow}>
          {copy.presets.map((phrase) => (
            <Touchable
              key={phrase}
              style={styles.preset}
              onPress={() => addPreset(phrase)}
              disabled={saving}
              accessibilityRole="button"
            >
              <Text style={styles.presetText}>{phrase}</Text>
            </Touchable>
          ))}
        </View>
      )}
      {failed !== null && (
        <Text style={styles.error} accessibilityRole="alert">
          {failed === 'refused' ? copy.refusedError : copy.saveError}
        </Text>
      )}
      <View style={styles.actions}>
        {note ? (
          <Touchable
            onPress={() => submit('')}
            disabled={saving}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.clear}>{copy.clearLabel ?? 'Clear note'}</Text>
          </Touchable>
        ) : (
          <View />
        )}
        <View style={styles.buttons}>
          <Touchable
            onPress={onCancel}
            disabled={saving}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.cancel}>Cancel</Text>
          </Touchable>
          <Touchable
            style={[styles.save, saving && styles.saveDisabled]}
            onPress={() => submit(text)}
            disabled={saving}
            accessibilityRole="button"
          >
            <Text style={styles.saveText}>{copy.saveLabel ?? 'Save note'}</Text>
          </Touchable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  editor: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  label: { ...labelText, fontSize: 14, marginBottom: 6 },
  input: {
    minHeight: 64,
    // iOS: a multi-line field keeps a bounded height and scrolls inside itself (issue #136), so the caret
    // stays above the keyboard and the sheet's Save button stays reachable.
    maxHeight: 160,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    textAlignVertical: 'top',
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.foreground,
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  preset: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
  },
  presetText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.foreground,
  },
  error: { fontSize: 14, color: colors.destructive, marginTop: 6 },
  // Both rows wrap, so at large text Clear, Cancel and Save go onto more lines instead of off the card.
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  clear: { fontSize: 14, color: colors.destructive },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
  },
  cancel: { fontSize: 14, color: colors.mutedForeground },
  save: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  saveDisabled: { opacity: 0.6 },
  saveText: { fontSize: 14, color: colors.primaryForeground },
});
