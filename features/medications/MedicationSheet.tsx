import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { NEXT_KEY } from '../../shared/ui/nextKey';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { earliestStartDate } from '@alsli-lite/shared/dist/date/limits';
import {
  hasHistory,
  stopAction,
} from '@alsli-lite/shared/dist/occurrence/occurrencePlan';

import type { MedicationsTab_ListQuery } from '../../gql/graphql';
import {
  SHOW_MEDICATION_CATEGORY,
  SHOW_MEDICATION_DOSE,
} from '../../shared/featureFlags';
import { editLine, NO_CHANGE_YET, startLine } from './hooks/medicationEditLine';
import {
  CATEGORY_OPTIONS,
  formFromMedication,
  toMedicationInput,
  type MedicationForm,
} from './hooks/medicationForm';
import { useCreateMedication } from './hooks/useCreateMedication';
import { useStopMedication } from './hooks/useStopMedication';
import { useUpdateMedication } from './hooks/useUpdateMedication';
import { usePhysicianName } from './hooks/usePhysicianName';
import { usePreviewMedicationChange } from './hooks/usePreviewMedicationChange';
import { reportError } from '../../shared/utils/reportError';
import { badUserInputMessage } from '../../shared/utils/dataErrors';
import {
  formatDate,
  parseDate,
  parseDoseTimes,
  toISODateString,
} from '../../shared/utils/date';
import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
  largeTextStyles,
  useDatePickerDisplay,
  useLargeText,
  useLongField,
  usePlaceholder,
  useWrapInput,
  oneLine,
} from '../../shared/ui';

export const SAVE_ERROR = 'Could not save this medication. Try again.';
export const EDIT_SAVE_ERROR = 'Could not save these changes. Try again.';
export const STOP_ERROR = 'Could not stop this medication. Try again.';
export const PREVIEW_ERROR = 'Could not check when this change takes effect.';

const FIELD_DATE = { month: 'short', day: 'numeric', year: 'numeric' } as const;
export type EditableMedication =
  MedicationsTab_ListQuery['medications'][number];

type Props = {
  visible: boolean;
  onClose: () => void;
  // The medication to edit; without it the sheet adds one.
  medication?: EditableMedication;
};

type DateField = 'startDate' | 'refillDate';

// The add and edit form, shown as a bottom sheet. The caller gives it a fresh `key` each time it
// opens, so the fields start from the defaults (or the medication) every time.
export default function MedicationSheet({
  visible,
  onClose,
  medication,
}: Props) {
  const hint = usePlaceholder();
  const largeText = useLargeText();
  // Notes grow at large text (useLongField).
  const longField = useLongField();
  const dateDisplay = useDatePickerDisplay();
  // A field whose value is a name or a phrase wraps at large text instead of ending in "...".
  const wrap = useWrapInput();
  const today = toISODateString(new Date());
  const editing = medication !== undefined;
  const physicianName = usePhysicianName(!visible || editing);
  const { createMedication, saving: creating } = useCreateMedication();
  const { updateMedication, saving: updating } = useUpdateMedication();
  const { stopMedication, stopping } = useStopMedication();
  const saving = creating || updating || stopping;

  const dosageRef = useRef<TextInput>(null);
  const scheduleRef = useRef<TextInput>(null);
  const timesRef = useRef<TextInput>(null);
  const prescriberRef = useRef<TextInput>(null);
  const instructionsRef = useRef<TextInput>(null);
  const [form, setForm] = useState<MedicationForm>(() =>
    medication
      ? formFromMedication(medication)
      : {
          name: '',
          dosage: '',
          category: 'SYMPTOM_MANAGEMENT',
          schedule: '',
          startDate: today,
          times: '8:00 AM',
          refillDate: '',
          prescriber: '',
          instructions: '',
        },
  );
  // The prescriber of a new medication starts as the profile's physician; once the user types,
  // their text wins (an empty field stays empty and is saved as no prescriber). An edit starts from
  // the medication's own.
  const [prescriberEdited, setPrescriberEdited] = useState(editing);
  const prescriber = prescriberEdited ? form.prescriber : physicianName;
  const [pickerFor, setPickerFor] = useState<DateField | null>(null);
  const [error, setError] = useState<string | null>(null);

  const timesError = parseDoseTimes(form.times).error;
  const input = toMedicationInput({ ...form, prescriber });
  // An edit of a medication with past days keeps its start date, shown as "From today".
  const fromToday = medication
    ? hasHistory(medication.startDate, today)
    : false;
  // Remove or Stop taking (shared's stopAction, §7.1): a medication with past days or a ticked
  // dose can only be stopped, so exactly one of the two is ever offered and allowed.
  const ending = medication
    ? stopAction(medication.startDate, today, medication.hasLoggedDose) ===
      'end'
    : false;
  const original = medication
    ? toMedicationInput(formFromMedication(medication))
    : null;
  // Nothing differs from the stored medication: nothing to ask the server.
  const unchanged =
    original !== null &&
    input !== null &&
    JSON.stringify(input) === JSON.stringify(original);
  const {
    preview,
    error: previewError,
    pending,
  } = usePreviewMedicationChange(
    input,
    // A blank name is not yet a medication the server can plan (it would answer "The name must
    // not be blank."), so a fresh form asks nothing until the user types a name.
    !visible || unchanged || form.name.trim() === '',
    medication?.id,
  );

  const line = unchanged
    ? NO_CHANGE_YET
    : previewError
      ? (badUserInputMessage(previewError) ?? PREVIEW_ERROR)
      : original && input
        ? editLine(input, original, today, preview)
        : startLine(form.startDate, today, preview);
  const canSave =
    form.name.trim() !== '' &&
    !timesError &&
    !saving &&
    !pending &&
    !(editing && unchanged);

  function update(changes: Partial<MedicationForm>) {
    setError(null);
    setForm((prev) => ({ ...prev, ...changes }));
  }

  async function handleSubmit() {
    if (!input || !canSave) return;
    setError(null);
    try {
      if (medication) await updateMedication(medication.id, input);
      else await createMedication(input);
      onClose();
    } catch (err) {
      const refusal = badUserInputMessage(err);
      if (!refusal) reportError(err, 'save a medication');
      setError(refusal ?? (editing ? EDIT_SAVE_ERROR : SAVE_ERROR));
    }
  }

  // Stop taking (past days) or Remove (none): the phone's own confirmation, then the write.
  function confirmStop() {
    if (!medication || saving) return;
    const removing = !ending;
    const verb = removing ? 'Remove' : 'Stop taking';
    Alert.alert(
      removing
        ? `Remove ${medication.name}?`
        : `Stop taking ${medication.name}?`,
      removing
        ? 'It has no past doses and will be deleted.'
        : 'It stops from today. Doses already taken today and past days stay in your Journal.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: verb, style: 'destructive', onPress: handleStop },
      ],
    );
  }

  async function handleStop() {
    if (!medication) return;
    setError(null);
    try {
      await stopMedication(medication.id, !ending);
      onClose();
    } catch (err) {
      const refusal = badUserInputMessage(err);
      // A refusal is the rule speaking (a permanent answer), not a failure to report.
      if (!refusal) reportError(err, 'stop a medication');
      setError(refusal ?? STOP_ERROR);
    }
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    onClose();
  }

  function pickDate(field: DateField, date: Date) {
    update({ [field]: toISODateString(date) });
  }

  function openPicker(field: DateField) {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: form[field] ? parseDate(form[field]) : new Date(),
        mode: 'date',
        minimumDate:
          field === 'startDate'
            ? parseDate(earliestStartDate(today))
            : undefined,
        onValueChange: (_event, picked) => pickDate(field, picked),
      });
    } else {
      setPickerFor(field);
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      eyebrow="MEDICATION"
      title={editing ? 'Edit medication' : 'Add medication'}
      footer={
        <>
          {editing ? (
            <SheetButton
              label={ending ? 'Stop taking' : 'Remove'}
              variant="danger"
              onPress={confirmStop}
              disabled={saving}
            />
          ) : null}
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label={editing ? 'Save changes' : 'Save medication'}
            variant="primary"
            onPress={handleSubmit}
            disabled={!canSave}
          >
            {saving ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : undefined}
          </SheetButton>
        </>
      }
    >
      {line ? (
        <Text
          testID="start-line"
          style={previewError ? styles.lineError : styles.line}
        >
          {line}
        </Text>
      ) : null}

      <Text style={[styles.label, styles.firstLabel]}>MEDICATION NAME</Text>
      <TextInput
        style={styles.input}
        value={form.name}
        onChangeText={(name) => update({ name: oneLine(name) })}
        placeholder={hint('e.g. the name on the label')}
        placeholderTextColor={colors.mutedForeground}
        {...NEXT_KEY}
        {...wrap}
        onSubmitEditing={() =>
          (SHOW_MEDICATION_DOSE ? dosageRef : scheduleRef).current?.focus()
        }
      />

      {SHOW_MEDICATION_DOSE ? (
        <>
          <Text style={styles.label}>DOSE</Text>
          <TextInput
            ref={dosageRef}
            style={styles.input}
            value={form.dosage}
            onChangeText={(dosage) => update({ dosage: oneLine(dosage) })}
            placeholder={hint('e.g. 20 mg')}
            {...NEXT_KEY}
            {...wrap}
            onSubmitEditing={() => scheduleRef.current?.focus()}
          />
        </>
      ) : null}

      {SHOW_MEDICATION_CATEGORY ? (
        <>
          <Text style={styles.label}>CATEGORY</Text>
          <View style={[styles.optionRow, largeText && largeTextStyles.column]}>
            {CATEGORY_OPTIONS.map((option) => {
              const selected = form.category === option.value;
              return (
                <Touchable
                  key={option.value}
                  style={[
                    styles.option,
                    largeText && largeTextStyles.item,
                    selected && styles.optionSelected,
                  ]}
                  onPress={() => update({ category: option.value })}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      largeText && largeTextStyles.label,
                      selected && styles.optionTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </>
      ) : null}

      <Text style={styles.label}>SCHEDULE</Text>
      <TextInput
        ref={scheduleRef}
        style={styles.input}
        value={form.schedule}
        onChangeText={(schedule) => update({ schedule: oneLine(schedule) })}
        placeholder={hint('Optional')}
        {...NEXT_KEY}
        {...wrap}
        onSubmitEditing={() => timesRef.current?.focus()}
      />

      {fromToday ? (
        <>
          <Text style={styles.label}>EFFECTIVE FROM</Text>
          <View style={styles.input}>
            <Text style={styles.valueText}>From today</Text>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.label}>STARTS</Text>
          <Touchable
            style={styles.input}
            accessibilityRole="button"
            accessibilityLabel="Start date"
            onPress={() => openPicker('startDate')}
          >
            <Text style={styles.valueText}>
              {formatDate(form.startDate, FIELD_DATE)}
            </Text>
          </Touchable>
        </>
      )}

      <Text style={styles.label}>TIMES · COMMA SEPARATED</Text>
      <TextInput
        ref={timesRef}
        style={styles.input}
        value={form.times}
        onChangeText={(times) => update({ times: oneLine(times) })}
        placeholder={hint('8:00 AM, 8:00 PM')}
        autoCapitalize="none"
        {...NEXT_KEY}
        {...wrap}
        onSubmitEditing={() => prescriberRef.current?.focus()}
      />
      {timesError ? <Text style={styles.error}>{timesError}</Text> : null}

      <Text style={styles.label}>REFILL DATE</Text>
      <Touchable
        style={styles.input}
        accessibilityRole="button"
        accessibilityLabel="Refill date"
        onPress={() => openPicker('refillDate')}
      >
        <Text style={form.refillDate ? styles.valueText : styles.placeholder}>
          {form.refillDate
            ? formatDate(form.refillDate, FIELD_DATE)
            : 'Optional'}
        </Text>
      </Touchable>
      {form.refillDate ? (
        <Touchable
          accessibilityRole="button"
          onPress={() => update({ refillDate: '' })}
        >
          <Text style={styles.clear}>Clear refill date</Text>
        </Touchable>
      ) : null}
      {pickerFor ? (
        <Touchable
          accessibilityRole="button"
          onPress={() => setPickerFor(null)}
        >
          <Text style={styles.clear}>Close date picker</Text>
        </Touchable>
      ) : null}
      {pickerFor ? (
        <DateTimePicker
          value={form[pickerFor] ? parseDate(form[pickerFor]) : new Date()}
          mode="date"
          display={dateDisplay.display}
          minimumDate={
            pickerFor === 'startDate'
              ? parseDate(earliestStartDate(today))
              : undefined
          }
          onValueChange={(_event, date) => {
            if (dateDisplay.closeOnPick) setPickerFor(null);
            pickDate(pickerFor, date);
          }}
        />
      ) : null}

      <Text style={styles.label}>PRESCRIBER</Text>
      <TextInput
        ref={prescriberRef}
        style={styles.input}
        value={prescriber}
        onChangeText={(text) => {
          setPrescriberEdited(true);
          update({ prescriber: oneLine(text) });
        }}
        placeholder={hint('Prescriber name')}
        {...NEXT_KEY}
        {...wrap}
        onSubmitEditing={() => instructionsRef.current?.focus()}
      />

      <Text style={styles.label}>INSTRUCTIONS</Text>
      <TextInput
        ref={instructionsRef}
        style={[styles.input, styles.instructionsInput, longField.style]}
        value={form.instructions}
        onChangeText={(instructions) => update({ instructions })}
        multiline
        placeholder={hint('Anything you want to remember...')}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  line: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 18,
    color: colors.primary,
    backgroundColor: `${colors.primary}0D`,
    borderRadius: radii.lg,
    padding: 10,
    marginBottom: 14,
  },
  lineError: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 18,
    color: colors.destructive,
    marginBottom: 14,
  },
  label: { ...labelText, marginBottom: 6, marginTop: 16 },
  firstLabel: { marginTop: 0 },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 16,
  },
  instructionsInput: {
    minHeight: 80,
    // iOS: a multi-line field keeps a bounded height and scrolls inside itself (issue #136), so the caret
    // stays above the keyboard and the sheet's Save button stays reachable.
    maxHeight: 160,
    textAlignVertical: 'top',
  },
  valueText: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.foreground,
  },
  placeholder: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.mutedForeground,
  },
  clear: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
    marginTop: 6,
  },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    borderRadius: radii.lg,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    backgroundColor: colors.inputBackground,
  },
  optionSelected: { backgroundColor: colors.primary },
  optionText: { fontFamily: fonts.sansMedium, fontSize: 14 },
  optionTextSelected: { color: colors.primaryForeground },
  error: { color: colors.destructive, marginTop: 8 },
});
