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
import { earliestStartDate } from '../../shared/rules/date/limits';
import {
  hasHistory,
  stopAction,
} from '../../shared/rules/occurrence/occurrencePlan';

import type { MedicationListData } from '../../shared/types';
import { editLine, NO_CHANGE_YET, startLine } from './hooks/medicationEditLine';
import {
  formFromMedication,
  toMedicationInput,
  type MedicationForm,
} from './hooks/medicationForm';
import { localToday } from '../../localdb/clock';
import { useToday } from '../../localdb/useToday';
import { useCreateMedication } from './hooks/useCreateMedication';
import { useStopMedication } from './hooks/useStopMedication';
import { useUpdateMedication } from './hooks/useUpdateMedication';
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
  useFormError,
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
  useDatePickerDisplay,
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
export type EditableMedication = MedicationListData['medications'][number];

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
  // Notes grow at large text (useLongField).
  const longField = useLongField();
  const dateDisplay = useDatePickerDisplay();
  // A field whose value is a name or a phrase wraps at large text instead of ending in "...".
  const wrap = useWrapInput();
  // Fixed at mount (the caller gives the sheet a fresh key each time it opens), so the form, the
  // live line and the save agree on "today" even if the sheet stays open past midnight.
  const [today] = useState(localToday);
  const editing = medication !== undefined;
  const { createMedication, saving: creating } = useCreateMedication(today);
  const { updateMedication, saving: updating } = useUpdateMedication(today);
  const { stopMedication, stopping } = useStopMedication();
  // Stop taking and Remove happen at the tap, so unlike the form they go by the date now.
  const currentDay = useToday();
  const saving = creating || updating || stopping;

  const scheduleRef = useRef<TextInput>(null);
  const timesRef = useRef<TextInput>(null);
  const instructionsRef = useRef<TextInput>(null);
  const [form, setForm] = useState<MedicationForm>(() =>
    medication
      ? formFromMedication(medication)
      : {
          name: '',
          schedule: '',
          startDate: today,
          times: '8:00 AM',
          refillDate: '',
          instructions: '',
        },
  );
  const [pickerFor, setPickerFor] = useState<DateField | null>(null);
  const [error, setError] = useFormError();

  const timesError = parseDoseTimes(form.times).error;
  const input = toMedicationInput(form);
  // An edit of a medication with past days keeps its start date, shown as "From today".
  const fromToday = medication
    ? hasHistory(medication.startDate, today)
    : false;
  // Remove or Stop taking (shared's stopAction): a medication with past days or a ticked
  // dose can only be stopped, so exactly one of the two is ever offered and allowed.
  function isEnding(day: string): boolean {
    return medication
      ? stopAction(medication.startDate, day, medication.hasLoggedDose) ===
          'end'
      : false;
  }
  const ending = isEnding(currentDay);
  const original = medication
    ? toMedicationInput(formFromMedication(medication))
    : null;
  // Nothing differs from the stored medication: nothing to ask the data layer.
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
    // A blank name is not yet a medication the data layer can plan (it would answer "The name must
    // not be blank."), so a fresh form asks nothing until the user types a name.
    !visible || unchanged || form.name.trim() === '',
    medication?.id,
    today,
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
    const removing = !isEnding(localToday());
    const verb = removing ? 'Remove' : 'Stop taking';
    Alert.alert(
      removing
        ? `Remove ${medication.name}?`
        : `Stop taking ${medication.name}?`,
      removing
        ? 'It has no past times and will be deleted.'
        : 'It stops from today. Times already ticked off today and past days stay in your Journal.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: verb,
          style: 'destructive',
          onPress: () => handleStop(removing),
        },
      ],
    );
  }

  async function handleStop(removing: boolean) {
    if (!medication) return;
    // Midnight passed while the question was on screen: ask again with the new day's answer.
    if (removing === isEnding(localToday())) return confirmStop();
    setError(null);
    try {
      await stopMedication(medication.id, removing);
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
      error={error}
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
        onSubmitEditing={() => scheduleRef.current?.focus()}
      />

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
          <Text style={styles.label}>STARTS</Text>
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
        onSubmitEditing={() => instructionsRef.current?.focus()}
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

      <Text style={styles.label}>NOTES</Text>
      <TextInput
        ref={instructionsRef}
        style={[styles.input, styles.instructionsInput, longField.style]}
        value={form.instructions}
        onChangeText={(instructions) => update({ instructions })}
        multiline
        placeholder={hint('Anything you want to remember...')}
        accessibilityLabel="Notes"
      />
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
    // iOS: a multi-line field keeps a bounded height and scrolls inside itself, so the caret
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
  error: { color: colors.destructive, marginTop: 8 },
});
