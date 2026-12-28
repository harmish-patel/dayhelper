import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';

import {
  JOURNAL_SAVE_ERROR,
  reflectionDraftError,
  type ReflectionDraft,
} from './hooks/journalHookTypes';
import { parseDate } from '../../shared/utils/date';
import {
  colors,
  fonts,
  HEADING_MAX_SCALE,
  labelText,
  largeTextStyles,
  radii,
  useLargeText,
  useLongField,
  useWrapInput,
  oneLine,
} from '../../shared/ui';
import { useHoldDay } from './dayHold';

export const NOTE_HINT =
  'What happened today? What went well? Anything to remember?';

export type ReflectionEntry = {
  notes: string;
  topics: readonly string[];
};

type Props = {
  // The day, "YYYY-MM-DD".
  date: string;
  isToday: boolean;
  entry: ReflectionEntry | null | undefined;
  // Resolves to true when the entry was saved, false when the save failed.
  onSave: (draft: ReflectionDraft) => Promise<boolean>;
};

// The day's journal entry: a form when there is none, a read view once there is one, and the form
// again (prefilled) while editing. The parent gives it `key={date}`, so state starts fresh on each
// day.
export default function JournalReflection({
  date,
  isToday,
  entry,
  onSave,
}: Props) {
  const [editing, setEditing] = useState(false);

  if (entry && !editing) {
    return <ReadView entry={entry} onEdit={() => setEditing(true)} />;
  }
  return (
    <Form
      date={date}
      isToday={isToday}
      entry={entry}
      onCancel={() => setEditing(false)}
      onSave={async (draft) => {
        const saved = await onSave(draft);
        if (saved) setEditing(false);
        return saved;
      }}
    />
  );
}

function ReadView({
  entry,
  onEdit,
}: {
  entry: ReflectionEntry;
  onEdit: () => void;
}) {
  const largeText = useLargeText();
  return (
    <View style={[styles.card, largeText && styles.readCardLarge]}>
      <View style={[styles.headerRow, largeText && largeTextStyles.column]}>
        <View style={largeText ? undefined : styles.headerText}>
          <Text style={styles.kicker}>JOURNAL ENTRY</Text>
        </View>
        <Touchable
          style={[styles.editButton, largeText && styles.editButtonLarge]}
          onPress={onEdit}
          hitSlop={8}
          accessibilityRole="button"
        >
          <Ionicons name="pencil-outline" size={14} color={colors.primary} />
          <Text maxFontSizeMultiplier={1.3} style={styles.editButtonText}>
            Edit entry
          </Text>
        </Touchable>
      </View>

      <Text style={styles.note}>{entry.notes}</Text>

      {entry.topics.length > 0 && (
        <View
          style={[
            styles.chipRow,
            styles.tagRow,
            largeText && styles.chipRowLarge,
          ]}
        >
          {entry.topics.map((topic) => (
            <View
              key={topic}
              style={[styles.tag, largeText && styles.chipLarge]}
            >
              <Text
                style={[styles.tagText, largeText && largeTextStyles.label]}
              >
                #{topic.replace(/\s/g, '')}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function Form({
  date,
  isToday,
  entry,
  onCancel,
  onSave,
}: {
  date: string;
  isToday: boolean;
  entry: ReflectionEntry | null | undefined;
  onCancel: () => void;
  onSave: (draft: ReflectionDraft) => Promise<boolean>;
}) {
  const largeText = useLargeText();
  // The note grows at large text (useLongField).
  const longField = useLongField();
  // The single-line Topics field wraps at large text so the whole value shows.
  const wrap = useWrapInput();
  const savedNote = entry?.notes ?? '';
  const savedTopics = (entry?.topics ?? []).join(', ');
  const [note, setNote] = useState(savedNote);
  const [topicsLine, setTopicsLine] = useState(savedTopics);
  useHoldDay(note !== savedNote || topicsLine !== savedTopics);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // The shared rules' refusal (the note is too long), shown instead of the generic save error.
  const [refusal, setRefusal] = useState<string | null>(null);

  const title = isToday
    ? 'How was today?'
    : `Write about ${parseDate(date).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
      })}`;

  const canSave = note.trim() !== '' && !saving;

  async function handleSave() {
    if (!canSave) return;
    const draft = { note, topicsLine };
    const problem = reflectionDraftError(draft);
    setRefusal(problem);
    setFailed(false);
    if (problem) return;
    setSaving(true);
    const saved = await onSave(draft);
    // A saved entry swaps this form for the read view, so only a failure is shown here.
    if (!saved) {
      setSaving(false);
      setFailed(true);
    }
  }

  return (
    <View style={[styles.card, styles.formCard]}>
      <View style={styles.formHeader}>
        <Text style={styles.kicker}>
          {entry ? 'EDITING SAVED ENTRY' : 'NEW ENTRY'}
        </Text>
        <Text
          maxFontSizeMultiplier={HEADING_MAX_SCALE}
          style={styles.formTitle}
        >
          {title}
        </Text>
      </View>

      <View style={styles.formBody}>
        {/* At large text the hint would be cut off inside the field, so it stands above it, where it
            wraps and can be read in full. It stays while typing, so the field does not move. */}
        {largeText ? <Text style={styles.hint}>{NOTE_HINT}</Text> : null}

        <TextInput
          style={[
            styles.noteInput,
            largeText && styles.noteInputLarge,
            longField.style,
          ]}
          multiline
          placeholder={largeText ? undefined : NOTE_HINT}
          accessibilityLabel="Journal entry"
          accessibilityHint={NOTE_HINT}
          placeholderTextColor={colors.mutedForeground}
          value={note}
          onChangeText={(text) => {
            setNote(text);
            setRefusal(null);
          }}
        />

        <View>
          <Text style={styles.label}>
            TOPICS <Text style={styles.labelHint}>(separate with commas)</Text>
          </Text>
          <TextInput
            style={styles.topicsInput}
            accessibilityLabel="Topics"
            placeholder={largeText ? undefined : 'Family, work, sleep'}
            placeholderTextColor={colors.mutedForeground}
            value={topicsLine}
            onChangeText={(v) => setTopicsLine(oneLine(v))}
            {...wrap}
            // Last field: Return closes the keyboard (to reach Save) instead of doing nothing at large text.
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
          />
        </View>

        {refusal && (
          <Text
            style={styles.errorText}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {refusal}
          </Text>
        )}
        {failed && (
          <Text
            style={styles.errorText}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {JOURNAL_SAVE_ERROR}
          </Text>
        )}

        <View style={[styles.actions, largeText && styles.actionsLarge]}>
          {entry && (
            <Touchable
              style={styles.cancelButton}
              onPress={onCancel}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Touchable>
          )}
          <Touchable
            style={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
            disabled={!canSave}
            onPress={handleSave}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.saveText}>
              {entry ? 'Update entry' : 'Save entry'}
            </Text>
          </Touchable>
        </View>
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
    gap: 14,
  },
  formCard: { padding: 0, gap: 0, borderColor: `${colors.accent}99` },
  formHeader: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: `${colors.primary}09`,
  },
  formBody: { padding: 16, gap: 20 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 8,
  },
  headerText: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: 2 },
  // At the largest iOS size the kicker is nearly as wide as the iPhone SE's full-width card, so at
  // large text the saved card keeps only a little side padding.
  readCardLarge: { paddingHorizontal: 4 },
  kicker: { ...labelText, fontSize: 14, color: colors.accent },
  formTitle: {
    fontFamily: fonts.serif,
    fontSize: 18,
    color: colors.foreground,
    marginTop: 2,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: `${colors.primary}99`,
    borderRadius: radii.lg,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  // Stacked at large text, the button keeps its own width instead of stretching across the card.
  editButtonLarge: { alignSelf: 'flex-start' },
  editButtonText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.primary,
  },
  label: { ...labelText, marginBottom: 8 },
  labelHint: { textTransform: 'none', letterSpacing: 0 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // At large text each chip has its own row at the full content width (a word is never broken by a
  // narrow container): the row reaches through the card's 4 pt padding and 1 pt border
  // (readCardLarge). The label also stops growing at LABEL_MAX_SCALE.
  chipRowLarge: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    marginHorizontal: -5,
  },
  // Almost no side padding (and a smaller radius, so the rounded ends do not cut into a wrapped line).
  chipLarge: { maxWidth: '100%', paddingHorizontal: 1, borderRadius: radii.lg },
  note: {
    fontFamily: fonts.serif,
    fontSize: 15,
    lineHeight: 26,
    color: colors.foreground,
  },
  tagRow: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  tag: {
    backgroundColor: `${colors.accent}1A`,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  tagText: { fontFamily: fonts.mono, fontSize: 14, color: colors.accent },

  // A fixed line height of 26 is smaller than the letters at large text, which clips them (the
  // placeholder showed only "Start"), so the line height follows the text size.
  // minHeight/maxHeight 160 would show only about 2 lines at 3x text, so the cap grows with the text
  // (useLongField).
  noteInputLarge: { lineHeight: undefined },
  noteInput: {
    minHeight: 160,
    // iOS: a multi-line field keeps a bounded height and scrolls inside itself, so the caret
    // stays above the keyboard and the sheet's Save button stays reachable.
    maxHeight: 160,
    backgroundColor: `${colors.inputBackground}99`,
    borderRadius: radii.xl,
    padding: 16,
    textAlignVertical: 'top',
    fontFamily: fonts.serif,
    fontSize: 15,
    lineHeight: 26,
    color: colors.foreground,
  },
  topicsInput: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.foreground,
  },
  hint: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  errorText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
  },
  actionsLarge: {
    flexDirection: 'column-reverse',
    alignItems: 'stretch',
  },
  cancelButton: { paddingVertical: 10, paddingHorizontal: 16 },
  cancelText: {
    textAlign: 'center',
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  saveButton: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  saveButtonDisabled: { opacity: 0.4 },
  saveText: {
    textAlign: 'center',
    fontFamily: fonts.sansMedium,
    color: colors.primaryForeground,
    fontSize: 14,
  },
});
