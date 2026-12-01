import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
// The cap, from the shared rule (not the package index, which pulls in Node-only code).
import { MEDICATION_NOTE_MAX_LENGTH } from '@alsli-lite/shared/dist/medication/dayNote';

import {
  MEDICATION_NOTE_REFUSED_ERROR,
  MEDICATION_NOTE_SAVE_ERROR,
  type SetMedicationNoteResult,
} from '../hooks/medications/useSetMedicationNote';
import { colors, fonts, labelText, radii } from '../ui';

type Props = {
  // The saved note, or null/undefined when the day has none. Shows "Clear note" when there is one.
  note: string | null | undefined;
  // Resolves to 'saved' when saved, else why it failed. A blank text clears the note.
  onSave: (text: string) => Promise<SetMedicationNoteResult>;
  onCancel: () => void;
};

// The dose or tolerance note editor inside a medication's row on the Journal. It mounts when the
// editor opens, so its text starts from the saved note each time. A failed save keeps the text and
// shows MEDICATION_NOTE_SAVE_ERROR; the parent closes the editor once a save succeeds.
export default function MedicationNoteEditor({
  note,
  onSave,
  onCancel,
}: Props) {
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

  return (
    <View style={styles.editor}>
      <Text style={styles.label}>DOSE OR TOLERANCE NOTE</Text>
      <TextInput
        style={styles.input}
        multiline
        autoFocus
        maxLength={MEDICATION_NOTE_MAX_LENGTH}
        placeholder="Note late dose, held dose, swallowing difficulty, or side effects..."
        placeholderTextColor={colors.mutedForeground}
        value={text}
        onChangeText={setText}
        accessibilityLabel="Dose or tolerance note"
      />
      {failed !== null && (
        <Text style={styles.error} accessibilityRole="alert">
          {failed === 'refused'
            ? MEDICATION_NOTE_REFUSED_ERROR
            : MEDICATION_NOTE_SAVE_ERROR}
        </Text>
      )}
      <View style={styles.actions}>
        {note ? (
          <TouchableOpacity
            onPress={() => submit('')}
            disabled={saving}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.clear}>Clear note</Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}
        <View style={styles.buttons}>
          <TouchableOpacity
            onPress={onCancel}
            disabled={saving}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.cancel}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.save, saving && styles.saveDisabled]}
            onPress={() => submit(text)}
            disabled={saving}
            accessibilityRole="button"
          >
            <Text style={styles.saveText}>Save note</Text>
          </TouchableOpacity>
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
  label: { ...labelText, fontSize: 10, marginBottom: 6 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 64,
    textAlignVertical: 'top',
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.foreground,
  },
  error: { fontSize: 12, color: colors.destructive, marginTop: 6 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  clear: { fontSize: 12, color: colors.destructive },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cancel: { fontSize: 12, color: colors.mutedForeground },
  save: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  saveDisabled: { opacity: 0.6 },
  saveText: { fontSize: 12, color: colors.primaryForeground },
});
