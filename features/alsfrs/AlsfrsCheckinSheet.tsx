import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { NEXT_KEY } from '../../shared/ui/nextKey';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  canRemoveFunctionalAssessment,
  FUNCTIONAL_ASSESSMENT_NOTES_MAX_LENGTH,
  functionalAssessmentTotal,
  FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH,
} from '@alsli-lite/shared/dist/alsfrs/assessment';
import {
  normalizeWeightLbs,
  priorWeightLbs,
  stepWeightLbs,
  type WeightedEntry,
} from '@alsli-lite/shared/dist/alsfrs/weight';

import { useAlsfrsVisits, type AlsfrsVisit } from './hooks/useAlsfrsVisits';
import { useCreateFunctionalAssessment } from './hooks/useCreateFunctionalAssessment';
import { useDeleteFunctionalAssessment } from './hooks/useDeleteFunctionalAssessment';
import { useUpdateFunctionalAssessment } from './hooks/useUpdateFunctionalAssessment';
import {
  EARLIEST_PICKER_DATE,
  formatDate,
  parseDate,
  toISODateString,
} from '../../shared/utils/date';
import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
  useDatePickerDisplay,
  useLargeText,
  useLongField,
  usePlaceholder,
} from '../../shared/ui';

type DomainKey = 'bulbar' | 'fineMotor' | 'grossMotor' | 'respiratory';
export type DomainScores = Record<DomainKey, number>;

// The newest entry, which the sheet starts from.
export type LatestAssessment = DomainScores & { assessmentDate: string };

const DOMAINS: {
  key: DomainKey;
  label: string;
  subtitle: string;
  color: string;
}[] = [
  {
    key: 'bulbar',
    label: 'Bulbar',
    subtitle: 'Speech, salivation & swallowing',
    color: '#2D5A6B',
  },
  {
    key: 'fineMotor',
    label: 'Fine Motor',
    subtitle: 'Handwriting, utensils & dressing',
    color: '#4A9B8A',
  },
  {
    key: 'grossMotor',
    label: 'Gross Motor',
    subtitle: 'Turning in bed, walking & stairs',
    color: '#7EB8A8',
  },
  {
    key: 'respiratory',
    label: 'Respiratory',
    subtitle: 'Breathing, orthopnea & BiPAP use',
    color: '#E8A87C',
  },
];

const OTHER = 'other';
const OTHER_LABEL = 'Other clinic visit / after-visit summary';
const SAVE_ERROR = 'Could not save these scores. Try again.';
const WEIGHT_ERROR = 'The weight must be from 40 to 500 lbs.';
const LABEL_ERROR = 'Enter the clinic or provider for this visit.';

const SHORT = { month: 'short', day: 'numeric' } as const;
const SHORT_YEAR = { month: 'short', day: 'numeric', year: 'numeric' } as const;

function signed(delta: number): string {
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}

// An entry the sheet edits: everything it stores.
export type EditableAssessment = LatestAssessment & {
  id: string;
  visitLabel: string;
  appointmentId?: string | null;
  appointmentDate?: string | null;
  notes?: string | null;
  weightLbs?: number | null;
};

type Props = {
  visible: boolean;
  // Every entry's date and weight (any order): the "Prior" hint is the newest earlier weight.
  history?: readonly WeightedEntry[];
  // New-entry mode: the newest entry, which the sheet starts from and compares with.
  latest?: LatestAssessment | null;
  // Edit mode: the entry to change, the one before it (what "Prev", the change and "Reset" use)
  // and how many entries exist (the last one cannot be removed).
  edit?: {
    entry: EditableAssessment;
    previous: LatestAssessment | null;
    entryCount: number;
  };
  // New-entry mode, opened from one visit (its follow-up link): that visit is chosen, and its
  // date shown, until the user picks another. It stays listed even if the shared rule would
  // not offer it (a cancelled visit).
  visit?: AlsfrsVisit;
  onClose: () => void;
  // Called once the sheet has slid away.
  onDismissed?: () => void;
};

const CURRENT = 'current';

// "Update scores after a visit": enters the four domain totals from an after-visit summary and
// links them to the visit. The caller gives it a fresh `key` each time it opens, so it starts
// from the newest entry every time. A failed save keeps the sheet open with what was entered.
// With `edit` it changes (or removes) an existing entry instead of adding one.
export default function AlsfrsCheckinSheet({
  visible,
  latest = null,
  history = [],
  edit,
  visit,
  onClose,
  onDismissed,
}: Props) {
  const entry = edit?.entry ?? null;
  // What the summary and the "Prev" values compare with.
  const baseline = edit ? edit.previous : latest;
  const start = entry ?? latest;
  const today = toISODateString(new Date());
  // Stay enabled after the first open: `visible` turns false during the slide-out and the list
  // must not vanish then.
  const largeText = useLargeText();
  // Notes grow at large text (useLongField).
  const longField = useLongField();
  const dateDisplay = useDatePickerDisplay();
  const hint = usePlaceholder();
  const [opened, setOpened] = useState(visible);
  if (visible && !opened) setOpened(true);
  const { visits } = useAlsfrsVisits(today, !opened);
  const { create, saving: creating } = useCreateFunctionalAssessment();
  const { update, saving: updating } = useUpdateFunctionalAssessment();
  const { remove, removing } = useDeleteFunctionalAssessment();
  const saving = creating || updating || removing;
  const savingRef = useRef(false);
  const notesRef = useRef<TextInput>(null);

  const [scores, setScores] = useState<DomainScores>({
    bulbar: start?.bulbar ?? 0,
    fineMotor: start?.fineMotor ?? 0,
    grossMotor: start?.grossMotor ?? 0,
    respiratory: start?.respiratory ?? 0,
  });
  // Until the user picks, the newest visit is chosen (or "Other" when there is none).
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const [dateOverride, setDateOverride] = useState<string | null>(
    entry?.assessmentDate ?? null,
  );
  const [listOpen, setListOpen] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [customLabel, setCustomLabel] = useState(
    entry && !entry.appointmentId ? entry.visitLabel : '',
  );
  const [notes, setNotes] = useState(entry?.notes ?? '');
  // The weight box holds text, so a half-typed number is kept as typed.
  const [weightText, setWeightText] = useState(
    entry?.weightLbs == null ? '' : String(entry.weightLbs),
  );
  const [error, setError] = useState<string | null>(null);
  // A weight the rule refuses shows under the weight box: the sheet's other messages sit at the
  // bottom of a long form, out of sight while the number keyboard is open.
  const [weightError, setWeightError] = useState<string | null>(null);

  // An entry linked to a visit keeps that visit in the list, even once the visit no longer
  // qualifies (it was cancelled since) or has not loaded yet.
  const ownVisit =
    entry?.appointmentId && entry.appointmentDate
      ? (visits.find(
          (v) =>
            v.appointmentId === entry.appointmentId &&
            v.date === entry.appointmentDate,
        ) ?? {
          key: CURRENT,
          date: entry.appointmentDate,
          label: entry.visitLabel,
          appointmentId: entry.appointmentId,
        })
      : null;
  // The visit the sheet was opened for: the list's own entry once loaded, else the one given.
  const presetVisit =
    !entry && visit ? (visits.find((v) => v.key === visit.key) ?? visit) : null;
  const pinned = ownVisit ?? presetVisit;
  const choices =
    pinned && !visits.some((v) => v.key === pinned.key)
      ? [pinned, ...visits]
      : visits;
  const selectedKey =
    chosenKey ??
    (entry
      ? (ownVisit?.key ?? OTHER)
      : (presetVisit?.key ?? visits[0]?.key ?? OTHER));
  const selectedVisit = choices.find((v) => v.key === selectedKey) ?? null;
  const date = dateOverride ?? selectedVisit?.date ?? today;

  const prior = priorWeightLbs(history, date);

  function stepWeight(direction: 1 | -1) {
    const typed = weightText.trim() === '' ? NaN : Number(weightText);
    const current = Number.isFinite(typed) ? typed : null;
    setWeightText(String(stepWeightLbs(current, prior, direction)));
    setWeightError(null);
  }

  const total = functionalAssessmentTotal(scores);
  const previous = baseline ? functionalAssessmentTotal(baseline) : null;
  const totalDelta = previous === null ? null : total - previous;

  function visitText(visit: { date: string; label: string }) {
    const when =
      visit.date === today
        ? `Today (${formatDate(visit.date, SHORT)})`
        : formatDate(visit.date, SHORT);
    return `${when} — ${visit.label}`;
  }

  function setScore(key: DomainKey, value: number) {
    setScores((prev) => ({ ...prev, [key]: Math.max(0, Math.min(12, value)) }));
  }

  function resetToPrevious() {
    if (!baseline) return;
    setScores({
      bulbar: baseline.bulbar,
      fineMotor: baseline.fineMotor,
      grossMotor: baseline.grossMotor,
      respiratory: baseline.respiratory,
    });
  }

  function chooseVisit(key: string) {
    setChosenKey(key);
    setDateOverride(null);
    setListOpen(false);
  }

  function openPicker() {
    const value = parseDate(date);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value,
        mode: 'date',
        minimumDate: EARLIEST_PICKER_DATE,
        maximumDate: new Date(),
        onValueChange: (_event, picked) =>
          setDateOverride(toISODateString(picked)),
      });
    } else {
      setShowPicker(true);
    }
  }

  async function handleSave() {
    if (savingRef.current) return;
    setWeightError(null);
    const label = selectedVisit ? selectedVisit.label : customLabel.trim();
    if (!label) {
      setError(LABEL_ERROR);
      return;
    }
    // Empty is "no weight"; anything else must be a number the shared rule accepts.
    let weightLbs: number | null = null;
    try {
      weightLbs = normalizeWeightLbs(
        weightText.trim() === '' ? null : Number(weightText),
      );
    } catch (e) {
      setError(null);
      // The keyboard covers the message under the weight box: close it so the message shows.
      Keyboard.dismiss();
      setWeightError(e instanceof Error ? e.message : WEIGHT_ERROR);
      return;
    }
    savingRef.current = true;
    setError(null);
    let result;
    try {
      const values = {
        weightLbs,
        assessmentDate: date,
        ...scores,
        visitLabel: label,
        appointmentId: selectedVisit?.appointmentId ?? null,
        appointmentDate: selectedVisit?.date ?? null,
        notes,
      };
      result = entry ? await update(entry.id, values) : await create(values);
    } finally {
      savingRef.current = false;
    }
    if (result === 'saved') onClose();
    else if (result === 'duplicate')
      setError(
        `There is already an entry for ${formatDate(date, SHORT_YEAR)}. Edit that entry instead.`,
      );
    else setError(SAVE_ERROR);
  }

  function confirmRemove() {
    if (!entry || savingRef.current) return;
    Alert.alert(
      'Remove this entry?',
      `The ${formatDate(entry.assessmentDate, SHORT_YEAR)} scores will be deleted from your history.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: handleRemove },
      ],
    );
  }

  async function handleRemove() {
    if (!entry || savingRef.current) return;
    savingRef.current = true;
    setError(null);
    let result;
    try {
      result = await remove(entry.id);
    } finally {
      savingRef.current = false;
    }
    if (result === 'removed') onClose();
    else setError(SAVE_ERROR);
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    onClose();
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      onDismissed={onDismissed}
      eyebrow="ALSFRS-R POST-VISIT CHECK-IN"
      title={
        entry ? 'Edit visit ALSFRS-R scores' : 'Update scores after a visit'
      }
      footer={
        <>
          {edit && canRemoveFunctionalAssessment(edit.entryCount) && (
            <SheetButton
              label="Remove entry"
              variant="danger"
              onPress={confirmRemove}
              disabled={saving}
            />
          )}
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label={entry ? 'Save changes' : 'Save post-visit scores'}
            variant="primary"
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : undefined}
          </SheetButton>
        </>
      }
    >
      <Text style={styles.label}>CLINIC VISIT</Text>
      <Touchable
        style={styles.select}
        onPress={() => setListOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityLabel="Clinic visit"
      >
        <Text
          style={styles.selectText}
          numberOfLines={largeText ? undefined : 1}
        >
          {selectedVisit ? visitText(selectedVisit) : OTHER_LABEL}
        </Text>
        <Ionicons
          name={listOpen ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.mutedForeground}
        />
      </Touchable>
      {listOpen && (
        <View style={styles.options}>
          {[
            ...choices.map((v) => ({ key: v.key, text: visitText(v) })),
            { key: OTHER, text: OTHER_LABEL },
          ].map((option) => (
            <Touchable
              key={option.key}
              style={[
                styles.option,
                option.key === selectedKey && styles.optionSelected,
              ]}
              onPress={() => chooseVisit(option.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: option.key === selectedKey }}
            >
              <Text style={styles.optionText}>{option.text}</Text>
            </Touchable>
          ))}
        </View>
      )}

      <Text style={styles.label}>VISIT DATE</Text>
      <Touchable
        style={styles.select}
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel="Visit date"
      >
        <Text style={styles.selectText}>{formatDate(date, SHORT_YEAR)}</Text>
        <Ionicons
          name="calendar-outline"
          size={16}
          color={colors.mutedForeground}
        />
      </Touchable>
      {showPicker && !dateDisplay.closeOnPick && (
        <Touchable
          accessibilityRole="button"
          onPress={() => setShowPicker(false)}
        >
          <Text style={styles.closePicker}>Close date picker</Text>
        </Touchable>
      )}
      {showPicker && (
        <DateTimePicker
          value={parseDate(date)}
          mode="date"
          display={dateDisplay.display}
          minimumDate={EARLIEST_PICKER_DATE}
          maximumDate={new Date()}
          onValueChange={(_event, picked) => {
            if (dateDisplay.closeOnPick) setShowPicker(false);
            setDateOverride(toISODateString(picked));
          }}
        />
      )}

      {!selectedVisit && (
        <>
          <Text style={styles.label}>CLINIC / PROVIDER LABEL</Text>
          <TextInput
            style={styles.input}
            value={customLabel}
            onChangeText={setCustomLabel}
            maxLength={FUNCTIONAL_ASSESSMENT_LABEL_MAX_LENGTH}
            placeholder={hint(
              'e.g. Neurology — ALS Clinic · Dr. Amara Osei-Bonsu',
            )}
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Clinic or provider label"
            {...NEXT_KEY}
            onSubmitEditing={() => notesRef.current?.focus()}
          />
        </>
      )}

      <View style={styles.weightBox}>
        <View style={[styles.weightHeader, largeText && styles.wrapRow]}>
          <Text style={styles.weightLabel}>WEIGHT (LBS)</Text>
          {prior !== null && (
            <Text style={styles.weightPrior}>{`Prior: ${prior} lbs`}</Text>
          )}
        </View>
        <View style={[styles.weightRow, largeText && styles.wrapRow]}>
          <Touchable
            style={styles.weightButton}
            onPress={() => stepWeight(-1)}
            accessibilityRole="button"
            accessibilityLabel="Decrease weight by 1 lb"
          >
            <Text style={styles.weightButtonText}>- 1 lb</Text>
          </Touchable>
          <TextInput
            style={[
              styles.input,
              styles.weightInput,
              largeText && styles.weightInputLarge,
            ]}
            value={weightText}
            onChangeText={(text) => {
              setWeightText(text);
              setWeightError(null);
            }}
            keyboardType="decimal-pad"
            accessibilityLabel="Weight in pounds"
          />
          <Touchable
            style={styles.weightButton}
            onPress={() => stepWeight(1)}
            accessibilityRole="button"
            accessibilityLabel="Increase weight by 1 lb"
          >
            <Text style={styles.weightButtonText}>+ 1 lb</Text>
          </Touchable>
        </View>
        {weightError && (
          <Text style={styles.weightErrorText} accessibilityRole="alert">
            {weightError}
          </Text>
        )}
      </View>

      <View style={styles.summary}>
        <View style={[styles.summaryRow, largeText && styles.wrapRow]}>
          <Text style={styles.total}>
            {total}
            <Text style={styles.totalOf}>/48</Text>
          </Text>
          {totalDelta !== null && (
            <Text
              style={[
                styles.pill,
                totalDelta > 0 && styles.pillUp,
                totalDelta < 0 && styles.pillDown,
              ]}
            >
              {totalDelta === 0
                ? 'Unchanged from last check-in'
                : `${signed(totalDelta)} vs ${previous}/48`}
            </Text>
          )}
        </View>
        {baseline && (
          <Text style={styles.summaryNote}>
            {`Pre-filled from ${formatDate(baseline.assessmentDate, SHORT_YEAR)} — only adjust values that changed at this visit.`}
          </Text>
        )}
        {edit && baseline && (
          <Touchable
            style={styles.reset}
            onPress={resetToPrevious}
            accessibilityRole="button"
          >
            <Ionicons name="refresh" size={14} color={colors.foreground} />
            <Text style={styles.resetText}>{`Reset to ${previous}/48`}</Text>
          </Touchable>
        )}
      </View>

      {DOMAINS.map((domain) => {
        const value = scores[domain.key];
        const prev = baseline ? baseline[domain.key] : null;
        const delta = prev === null ? 0 : value - prev;
        return (
          <View key={domain.key} style={styles.domain}>
            <View style={[styles.domainTop, largeText && styles.stackColumn]}>
              <View style={[styles.domainText, largeText && styles.flexNone]}>
                <View style={styles.domainTitleRow}>
                  <View
                    style={[styles.dot, { backgroundColor: domain.color }]}
                  />
                  <Text style={styles.domainName}>{domain.label}</Text>
                  {prev !== null && (
                    <Text style={styles.prev}>Prev {prev}/12</Text>
                  )}
                  {delta !== 0 && (
                    <Text
                      style={[
                        styles.tag,
                        delta > 0 ? styles.pillUp : styles.pillDown,
                      ]}
                    >
                      {signed(delta)}
                    </Text>
                  )}
                </View>
                <Text style={styles.subtitle}>{domain.subtitle}</Text>
              </View>
              <View style={styles.stepper}>
                <Touchable
                  style={[styles.step, value <= 0 && styles.stepDisabled]}
                  onPress={() => setScore(domain.key, value - 1)}
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${domain.label} score`}
                >
                  <Ionicons name="remove" size={18} color={colors.foreground} />
                </Touchable>
                <Text style={styles.value}>
                  {value}
                  <Text style={styles.valueOf}>/12</Text>
                </Text>
                <Touchable
                  style={[styles.step, value >= 12 && styles.stepDisabled]}
                  onPress={() => setScore(domain.key, value + 1)}
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${domain.label} score`}
                >
                  <Ionicons name="add" size={18} color={colors.foreground} />
                </Touchable>
              </View>
            </View>
            <View style={styles.scale}>
              {Array.from({ length: 13 }, (_, n) => (
                <Touchable
                  key={n}
                  style={[
                    styles.cell,
                    n > 0 &&
                      n <= value && { backgroundColor: `${domain.color}26` },
                    n === value && { backgroundColor: domain.color },
                  ]}
                  onPress={() => setScore(domain.key, n)}
                  accessibilityRole="button"
                  accessibilityLabel={`${domain.label} score ${n}`}
                  accessibilityState={{ selected: n === value }}
                >
                  <Text
                    style={[
                      styles.cellText,
                      n === value && styles.cellSelected,
                    ]}
                  >
                    {n}
                  </Text>
                </Touchable>
              ))}
            </View>
          </View>
        );
      })}

      <Text style={styles.label}>OPTIONAL VISIT NOTE</Text>
      <TextInput
        ref={notesRef}
        style={[styles.input, styles.notes, longField.style]}
        value={notes}
        onChangeText={setNotes}
        multiline
        maxLength={FUNCTIONAL_ASSESSMENT_NOTES_MAX_LENGTH}
        placeholder={hint(
          'Any clinician context (e.g., FVC 68%, switched dinner texture, adjusted nightly BiPAP)...',
        )}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Optional visit note"
      />

      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { ...labelText, marginBottom: 6, marginTop: 16 },
  // Shown only when the date is on wheels (large text), which stay open until closed.
  closePicker: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
    marginTop: 6,
  },
  select: {
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.foreground,
  },
  options: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  option: { padding: 12 },
  optionSelected: { backgroundColor: colors.primaryTint },
  optionText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.foreground,
  },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.foreground,
  },
  notes: {
    minHeight: 70,
    // iOS: a multi-line field keeps a bounded height and scrolls inside itself (issue #136), so the caret
    // stays above the keyboard and the sheet's Save button stays reachable.
    maxHeight: 160,
    textAlignVertical: 'top',
  },
  weightBox: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.xl,
    padding: 14,
    gap: 10,
  },
  weightHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weightLabel: { ...labelText },
  weightPrior: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  // At large text parts that shared a row wrap or go one under the other, so no control is clipped.
  wrapRow: { flexWrap: 'wrap', gap: 6 },
  flexNone: { flex: 0 },
  stackColumn: { flexDirection: 'column' },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  weightInput: { flex: 1 },
  // At large text a weight such as "128.5" is wider than the room left between "- 1 lb" and "+ 1 lb",
  // and a one-line field ends it in "1..." (issue #138, QA round 3): the field takes its own full line
  // under "- 1 lb", and "+ 1 lb" wraps below it.
  weightInputLarge: { flexBasis: '100%' },
  weightErrorText: { color: colors.destructive, marginTop: 8 },
  weightButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightButtonText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.foreground,
  },
  summary: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.primaryTint,
    backgroundColor: colors.primaryTint,
    borderRadius: radii.xl,
    padding: 14,
    gap: 6,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  total: { fontFamily: fonts.serif, fontSize: 24, color: colors.foreground },
  totalOf: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  pill: {
    flexShrink: 1,
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
    backgroundColor: colors.mutedTint,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  pillUp: { color: colors.accent, backgroundColor: colors.accentTint },
  pillDown: {
    color: colors.destructive,
    backgroundColor: colors.destructiveTint,
  },
  reset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  resetText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.foreground,
  },
  summaryNote: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  domain: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.xl,
    padding: 14,
    gap: 12,
  },
  domainTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  domainText: { flex: 1, gap: 2 },
  domainTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  domainName: { fontFamily: fonts.sansMedium, fontSize: 14 },
  prev: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  tag: {
    fontFamily: fonts.mono,
    fontSize: 14,
    borderRadius: 4,
    paddingHorizontal: 5,
    overflow: 'hidden',
  },
  subtitle: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: {
    width: 36,
    height: 36,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: { opacity: 0.35 },
  value: {
    minWidth: 46,
    textAlign: 'center',
    fontFamily: fonts.mono,
    fontSize: 14,
  },
  valueOf: { fontSize: 14, color: colors.mutedForeground },
  // 13 cells of 44 dp wrap onto several rows instead of overflowing the sheet.
  scale: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  cell: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  cellSelected: { color: '#fff' },
  error: { color: colors.destructive, marginTop: 12 },
});
