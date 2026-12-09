import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';

import {
  JOURNAL_SAVE_ERROR,
  reflectionDraftError,
  type Feeling,
  type ReflectionDraft,
} from './hooks/journalHookTypes';
import {
  applyQuickCheckIn,
  type QuickCheckInPresetId,
} from '@alsli-lite/shared/dist/journal/quickCheckIn';
import { parseTopics } from '@alsli-lite/shared/dist/journal/reflection';
import { parseDate } from '../../shared/utils/date';
import {
  colors,
  fonts,
  HEADING_MAX_SCALE,
  LABEL_MAX_SCALE,
  labelText,
  largeTextStyles,
  radii,
  useLargeText,
  useLongField,
  useWrapInput,
  oneLine,
} from '../../shared/ui';

// Each feeling's colour: the week-strip dot and the feeling button.
export const FEELING_COLORS: Record<Feeling, string> = {
  GOOD: '#2f7a5c',
  MODERATE: '#e0925a',
  DIFFICULT: '#c0392b',
};

const FEELINGS: { value: Feeling; label: string }[] = [
  { value: 'GOOD', label: 'Good Day' },
  { value: 'MODERATE', label: 'Moderate' },
  { value: 'DIFFICULT', label: 'Difficult' },
];

const SYMPTOM_OPTIONS = [
  'Fatigue',
  'Hand weakness',
  'Cramping',
  'Dysphagia',
  'Breathlessness',
  'Pain',
];

const DEFAULT_ENERGY = 3;

export type ReflectionEntry = {
  overallFeeling: Feeling;
  notes?: string | null;
  energyLevel?: number | null;
  symptoms: readonly string[];
  topics: readonly string[];
};

type Props = {
  // The day, "YYYY-MM-DD".
  date: string;
  isToday: boolean;
  entry: ReflectionEntry | null | undefined;
  // Resolves to true when the entry was saved, false when the save failed.
  onSave: (draft: ReflectionDraft) => Promise<boolean>;
  // A one-tap preset to add to the form's draft: opens the form when it is closed.
  presetRequest?: PresetRequest | null;
  // Called once the form has taken the request.
  onPresetHandled?: () => void;
};

// A new object for every tap, so two taps of the same preset are two requests.
export type PresetRequest = { id: QuickCheckInPresetId };

// The day's reflection: a form when there is none, a read view once there is one, and the form
// again (prefilled) while editing. The parent gives it `key={date}`, so state starts fresh on each
// day.
export default function JournalReflection({
  date,
  isToday,
  entry,
  onSave,
  presetRequest,
  onPresetHandled,
}: Props) {
  const [editing, setEditing] = useState(false);

  // While a request waits, a saved day shows its form: the request opens the entry for editing.
  if (entry && !editing && !presetRequest) {
    return <ReadView entry={entry} onEdit={() => setEditing(true)} />;
  }
  return (
    <Form
      date={date}
      isToday={isToday}
      entry={entry}
      onCancel={() => setEditing(false)}
      presetRequest={presetRequest}
      onPresetHandled={() => {
        if (entry) setEditing(true);
        onPresetHandled?.();
      }}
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
  const feeling = FEELINGS.find((f) => f.value === entry.overallFeeling);
  const largeText = useLargeText();
  // Rows saved before the energy field existed have no energy: show the feeling alone.
  const summary =
    entry.energyLevel == null
      ? feeling?.label
      : `${feeling?.label} · Energy ${entry.energyLevel} / 5`;

  return (
    <View style={[styles.card, largeText && styles.readCardLarge]}>
      <View style={[styles.headerRow, largeText && largeTextStyles.column]}>
        <View style={largeText ? undefined : styles.headerText}>
          <Text style={styles.kicker}>WRITTEN REFLECTION</Text>
          <Text maxFontSizeMultiplier={HEADING_MAX_SCALE} style={styles.title}>
            Daily log
          </Text>
          <Text
            style={[
              styles.summary,
              { color: FEELING_COLORS[entry.overallFeeling] },
            ]}
          >
            {summary}
          </Text>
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

      {entry.symptoms.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.label}>SYMPTOMS</Text>
          <View
            style={[
              styles.chipRow,
              largeText && [styles.chipRowLarge, styles.readChipRowLarge],
            ]}
          >
            {entry.symptoms.map((symptom) => (
              <View
                key={symptom}
                style={[styles.readChip, largeText && styles.chipLarge]}
              >
                <Text
                  maxFontSizeMultiplier={LABEL_MAX_SCALE}
                  style={[
                    styles.readChipText,
                    largeText && largeTextStyles.label,
                  ]}
                >
                  {symptom}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {!!entry.notes && <Text style={styles.note}>{entry.notes}</Text>}

      {entry.topics.length > 0 && (
        <View
          style={[
            styles.chipRow,
            styles.tagRow,
            largeText && [styles.chipRowLarge, styles.readChipRowLarge],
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
  presetRequest,
  onPresetHandled,
}: {
  date: string;
  isToday: boolean;
  entry: ReflectionEntry | null | undefined;
  onCancel: () => void;
  onSave: (draft: ReflectionDraft) => Promise<boolean>;
  presetRequest?: PresetRequest | null;
  onPresetHandled?: () => void;
}) {
  const largeText = useLargeText();
  // The note grows at large text (useLongField).
  const longField = useLongField();
  // The single-line Topics field wraps at large text so the whole value shows (issue #139).
  const wrap = useWrapInput();
  const [feeling, setFeeling] = useState<Feeling | null>(
    entry?.overallFeeling ?? null,
  );
  const [energy, setEnergy] = useState(entry?.energyLevel ?? DEFAULT_ENERGY);
  const [symptoms, setSymptoms] = useState<string[]>([
    ...(entry?.symptoms ?? []),
  ]);
  const [note, setNote] = useState(entry?.notes ?? '');
  const [topicsLine, setTopicsLine] = useState(
    (entry?.topics ?? []).join(', '),
  );
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // The shared rules' refusal (the note is too long), shown instead of the generic save error.
  const [refusal, setRefusal] = useState<string | null>(null);

  // A tapped preset adds its note line, symptom and energy to this draft. It never touches the
  // feeling: the person chooses it, and Save stays off until they do. Each request is taken once
  // (state adjusted while rendering, then the parent is told).
  const [takenRequest, setTakenRequest] = useState<PresetRequest | null>(null);
  if (presetRequest && presetRequest !== takenRequest) {
    setTakenRequest(presetRequest);
    const merged = applyQuickCheckIn(
      {
        // Required by the shared function and thrown away: only symptoms, note and energy are
        // copied back, so a preset never rates the day.
        feeling: feeling ?? 'GOOD',
        note,
        energy,
        symptoms,
        topics: parseTopics(topicsLine),
      },
      presetRequest.id,
    );
    setSymptoms([...(merged.symptoms ?? [])]);
    setNote(merged.note ?? '');
    setEnergy(merged.energy ?? DEFAULT_ENERGY);
  }
  useEffect(() => {
    if (presetRequest) onPresetHandled?.();
    // Once per request; the handler is the parent's latest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetRequest]);

  const title = isToday
    ? 'How was today?'
    : `Write about ${parseDate(date).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
      })}`;

  function toggleSymptom(symptom: string) {
    setSymptoms((current) =>
      current.includes(symptom)
        ? current.filter((item) => item !== symptom)
        : [...current, symptom],
    );
  }

  async function handleSave() {
    if (!feeling || saving) return;
    const draft = { feeling, energy, symptoms, note, topicsLine };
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

  const canSave = feeling !== null && !saving;

  return (
    <View style={[styles.card, styles.formCard]}>
      <View style={styles.formHeader}>
        <Text style={styles.kicker}>
          {entry ? 'EDITING SAVED ENTRY' : 'NEW REFLECTION'}
        </Text>
        <Text
          maxFontSizeMultiplier={HEADING_MAX_SCALE}
          style={styles.formTitle}
        >
          {title}
        </Text>
      </View>

      <View style={styles.formBody}>
        <View>
          <Text style={styles.label}>OVERALL FEELING</Text>
          <View
            style={[styles.feelingRow, largeText && styles.feelingRowStacked]}
          >
            {FEELINGS.map((option) => {
              const selected = feeling === option.value;
              const tint = FEELING_COLORS[option.value];
              return (
                <Touchable
                  key={option.value}
                  style={[
                    styles.feelingButton,
                    largeText && styles.feelingButtonStacked,
                    selected && {
                      borderColor: tint,
                      backgroundColor: `${tint}26`,
                    },
                  ]}
                  onPress={() => setFeeling(option.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.feelingText, { color: tint }]}>
                    {option.label}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </View>

        <View>
          <View style={styles.energyHeader}>
            <Text style={styles.label}>ENERGY</Text>
            <Text style={styles.energyValue}>{energy} / 5</Text>
          </View>
          <View style={[styles.energyRow, largeText && styles.energyRowWrap]}>
            {[1, 2, 3, 4, 5].map((level) => {
              const selected = energy >= level;
              return (
                <Touchable
                  key={level}
                  style={[
                    styles.energyButton,
                    largeText && styles.energyButtonLarge,
                    selected && styles.energyButtonSelected,
                  ]}
                  onPress={() => setEnergy(level)}
                  accessibilityRole="button"
                  accessibilityLabel={`Energy level ${level}`}
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.energyText,
                      selected && styles.energyTextSelected,
                    ]}
                  >
                    {level}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </View>

        <View>
          <Text style={styles.label}>SYMPTOMS NOTICED</Text>
          <View style={[styles.chipRow, largeText && styles.chipRowLarge]}>
            {SYMPTOM_OPTIONS.map((symptom) => {
              const active = symptoms.includes(symptom);
              return (
                <Touchable
                  key={symptom}
                  style={[
                    styles.chip,
                    largeText && styles.chipLarge,
                    active && styles.chipActive,
                  ]}
                  onPress={() => toggleSymptom(symptom)}
                  accessibilityRole="button"
                  accessibilityLabel={`${active ? '✓' : '+'} ${symptom}`}
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    maxFontSizeMultiplier={LABEL_MAX_SCALE}
                    style={[
                      styles.chipText,
                      largeText && largeTextStyles.label,
                      active && styles.chipTextActive,
                    ]}
                  >
                    {/* A plain space: when "+ Breathlessness" is wider than the chip, the + stays on the
                        first line and the word moves whole to the next (a no-break space made iOS break
                        the word itself, issue #138 QA round 1). */}
                    {`${active ? '✓' : '+'} ${symptom}`}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </View>

        <TextInput
          style={[
            styles.noteInput,
            largeText && styles.noteInputLarge,
            longField.style,
          ]}
          multiline
          // The field has no label; at large text the long prompt would be cut off, so it shortens.
          placeholder={
            largeText
              ? 'Start writing…'
              : 'Start writing… How did your body feel? What helped today? Note any changes, wins, or questions for your care team.'
          }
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
            placeholder={largeText ? undefined : 'Family, nutrition, breathing'}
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

        <Text style={styles.privateLine}>
          Saved to your private care timeline
        </Text>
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
  // At the largest iOS size "REFLECTION" (about 325 pt) is narrower than the iPhone SE's full-width
  // card (343 pt) but not than the card minus its 16 pt padding, so it broke as "REFLECTIO / N" (issue
  // #138, QA round 3). At large text the saved card keeps only a little side padding.
  readCardLarge: { paddingHorizontal: 4 },
  kicker: { ...labelText, fontSize: 14, color: colors.accent },
  title: { fontFamily: fonts.serif, fontSize: 16, color: colors.foreground },
  formTitle: {
    fontFamily: fonts.serif,
    fontSize: 18,
    color: colors.foreground,
    marginTop: 2,
  },
  summary: { fontFamily: fonts.mono, fontSize: 14, marginTop: 4 },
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
  section: { gap: 8 },
  label: { ...labelText, marginBottom: 8 },
  labelHint: { textTransform: 'none', letterSpacing: 0 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // At large text each chip has its own row at the full content width (the PO's ruling on #138): the row
  // reaches through the card's 16 padding and 1 border, so a chip may be as wide as the screen's content
  // width. The label stops growing at LABEL_MAX_SCALE, so "Breathlessness" (about 353 pt at the full
  // 3.57x, one letter too wide on an iPhone 17 in QA round 2) is about 316 pt: whole on both phone sizes.
  chipRowLarge: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    marginHorizontal: -17,
  },
  // The saved card has only 4 pt side padding at large text (readCardLarge), so its rows reach through
  // 4 + 1 (border), not 16 + 1, or the chips would start outside the card (#138 review round 4).
  readChipRowLarge: { marginHorizontal: -5 },
  // Almost no side padding (and a smaller radius, so the rounded ends do not cut into a wrapped line).
  chipLarge: { maxWidth: '100%', paddingHorizontal: 1, borderRadius: radii.lg },
  readChip: {
    backgroundColor: colors.muted,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  readChipText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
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

  feelingRow: { flexDirection: 'row', gap: 8 },
  // At large text the three feelings go one under the other, so no word breaks.
  feelingRowStacked: { flexDirection: 'column' },
  feelingButtonStacked: { flex: 0 },
  feelingButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingVertical: 10,
    alignItems: 'center',
  },
  feelingText: { fontFamily: fonts.sansMedium, fontSize: 14 },
  energyHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  energyValue: { fontFamily: fonts.mono, fontSize: 14, color: colors.primary },
  energyRow: { flexDirection: 'row', gap: 8 },
  // At large text the digits are wider than five buttons fit in a row, so they wrap.
  energyRowWrap: { flexWrap: 'wrap', alignItems: 'flex-start' },
  // Fixed-size buttons (no flex: 1), so the second line of a wrapped row counts in the row's height and
  // the 5 does not land on the label below (issue #138).
  energyButtonLarge: {
    flex: 0,
    flexGrow: 0,
    minWidth: 64,
    paddingHorizontal: 8,
  },
  energyButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  energyButtonSelected: {
    backgroundColor: `${colors.accent}1F`,
    borderColor: `${colors.accent}99`,
  },
  energyText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  energyTextSelected: { color: colors.accent },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  chipTextActive: { color: colors.primaryForeground },
  // A fixed line height of 26 is smaller than the letters at large text, which clips them (the
  // placeholder showed only "Start"), so the line height follows the text size.
  // minHeight/maxHeight 160 would show only about 2 lines at 3x text, so the cap grows with the text
  // (useLongField).
  noteInputLarge: { lineHeight: undefined },
  noteInput: {
    minHeight: 160,
    // iOS: a multi-line field keeps a bounded height and scrolls inside itself (issue #136), so the caret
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
  errorText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
  },
  privateLine: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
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
