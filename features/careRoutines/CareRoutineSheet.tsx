import { useEffect, useRef, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { earliestStartDate } from '../../shared/rules/date/limits';
import {
  hasHistory,
  stopAction,
} from '../../shared/rules/occurrence/occurrencePlan';

import {
  CATEGORY_OPTIONS,
  digitsOnly,
  formFromRoutine,
  FREQUENCY_OPTIONS,
  hasValidTitle,
  initialForm,
  selectedWeekdays,
  toCareRoutineInput,
  toEditInput,
  WEEKDAYS,
  YEARLY_UNIT,
  type CareRoutineForm,
  type StoredRoutine,
} from './hooks/careRoutineForm';
import {
  editLine,
  NO_CHANGE_YET,
  PREVIEW_ERROR,
  startLine,
} from './hooks/careRoutineLine';
import { localToday } from '../../localdb/clock';
import { useToday } from '../../localdb/useToday';
import { useCreateCareRoutine } from './hooks/useCreateCareRoutine';
import { usePreviewCareRoutineChange } from './hooks/usePreviewCareRoutineChange';
import { useStopCareRoutine } from './hooks/useStopCareRoutine';
import { useUpdateCareRoutine } from './hooks/useUpdateCareRoutine';
import { reportError } from '../../shared/utils/reportError';
import { badUserInputMessage } from '../../shared/utils/dataErrors';
import {
  formatDate,
  formatTimeOfDay,
  parseDate,
  toISODateString,
  toTimeOfDay,
} from '../../shared/utils/date';
import {
  useFormError,
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  largeTextStyles,
  radii,
  useDatePickerDisplay,
  useLargeText,
  useLongField,
  usePlaceholder,
  useWrapInput,
  oneLine,
  NumberInput,
} from '../../shared/ui';

export const SAVE_ERROR = 'Could not save this task. Try again.';

const FIELD_DATE = { month: 'short', day: 'numeric', year: 'numeric' } as const;

export type EditableRoutine = StoredRoutine & {
  id: string;
  startDate: string;
  hasLoggedSession: boolean;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  // The routine to edit; without it the sheet adds one.
  routine?: EditableRoutine;
};
type PickerField = 'startDate' | 'time';

// The add and edit form for a care routine, shown as a bottom sheet. The caller gives it a fresh
// `key` each time it opens, so the fields start from the defaults (or the routine) every time.
export default function CareRoutineSheet({ visible, onClose, routine }: Props) {
  const hint = usePlaceholder();
  const largeText = useLargeText();
  // Notes grow at large text (useLongField).
  const longField = useLongField();
  const dateDisplay = useDatePickerDisplay();
  const wrap = useWrapInput();
  // Fixed at mount (the caller gives the sheet a fresh key each time it opens), so the form,
  // the live line and the save agree on "today" even if the sheet stays open past midnight.
  const [today] = useState(localToday);
  // End and Remove happen at the tap, so unlike the form they go by the date now.
  const currentDay = useToday();
  const editing = routine !== undefined;
  const { createCareRoutine, saving: creating } = useCreateCareRoutine(today);
  const { updateCareRoutine, saving: updating } = useUpdateCareRoutine(today);
  const { stopCareRoutine, stopping } = useStopCareRoutine();
  const saving = creating || updating || stopping;
  const instructionsRef = useRef<TextInput>(null);
  const [form, setForm] = useState<CareRoutineForm>(() =>
    routine ? formFromRoutine(routine, today) : initialForm(today),
  );
  // The date the user chose for "STARTS" in an edit; null until they do.
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<PickerField | null>(null);
  const [error, setError] = useFormError();
  // True while the End/Remove confirmation is open, so a double tap opens one.
  const confirming = useRef(false);

  // A routine with past sessions keeps its start date: its "STARTS" offers today or later.
  const history = routine ? hasHistory(routine.startDate, today) : false;
  // End or Remove (shared's stopAction): a routine with past days or a logged session can
  // only be ended, so exactly one of the two is ever offered and allowed.
  function isEnding(day: string): boolean {
    return routine
      ? stopAction(routine.startDate, day, routine.hasLoggedSession) === 'end'
      : false;
  }
  const ending = isEnding(currentDay);
  const input = routine
    ? toEditInput(form, routine, today, pickedDate)
    : toCareRoutineInput(form);
  const original = routine
    ? toEditInput(formFromRoutine(routine, today), routine, today, null)
    : null;
  // Nothing differs from the stored routine: nothing to ask the data layer.
  const unchanged =
    original !== null &&
    input !== null &&
    JSON.stringify(input) === JSON.stringify(original);
  const {
    preview,
    error: previewError,
    pending,
    gone,
  } = usePreviewCareRoutineChange(
    input,
    today,
    !visible || unchanged,
    routine?.id,
  );
  // The routine was removed elsewhere: nothing to edit, so close (the list is read again).
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  const refused = previewError ? badUserInputMessage(previewError) : null;
  const line = unchanged
    ? NO_CHANGE_YET
    : previewError
      ? (refused ?? PREVIEW_ERROR)
      : original && input
        ? editLine(input, original, today, preview, {
            hasHistory: history,
            pickedDate,
          })
        : startLine(form.startDate, today, preview);
  const canSave =
    hasValidTitle(form.title) &&
    input !== null &&
    !saving &&
    !pending &&
    !refused &&
    !(editing && unchanged);

  const weekdays = selectedWeekdays(form);
  const frequency = FREQUENCY_OPTIONS.find((f) => f.value === form.frequency);

  function update(changes: Partial<CareRoutineForm>) {
    setError(null);
    setForm((prev) => ({ ...prev, ...changes }));
  }

  // The last selected weekday cannot be unselected: a weekly routine needs a day.
  function toggleWeekday(value: (typeof WEEKDAYS)[number]['value']) {
    const selected = weekdays.includes(value);
    if (selected && weekdays.length === 1) return;
    update({
      weekdays: selected
        ? weekdays.filter((day) => day !== value)
        : [...weekdays, value],
    });
  }

  async function handleSubmit() {
    if (!input || !canSave) return;
    setError(null);
    try {
      if (routine) await updateCareRoutine(routine.id, input);
      else await createCareRoutine(input);
      onClose();
    } catch (err) {
      const refusal = badUserInputMessage(err);
      if (!refusal) reportError(err, 'save a task');
      setError(refusal ?? SAVE_ERROR);
    }
  }

  // "End routine" (past sessions) or "Remove" (none): the phone's own confirmation, then the write.
  function confirmStop() {
    if (!routine || saving || confirming.current) return;
    confirming.current = true;
    const removing = !isEnding(localToday());
    const verb = removing ? 'Remove' : 'End task';
    Alert.alert(
      removing ? `Remove ${routine.title}?` : `End ${routine.title}?`,
      removing
        ? 'It has no past tasks and will be deleted.'
        : 'It stops from today. Past tasks stay in your Journal.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => {
            confirming.current = false;
          },
        },
        {
          text: verb,
          style: 'destructive',
          onPress: () => handleStop(removing),
        },
      ],
      {
        onDismiss: () => {
          confirming.current = false;
        },
      },
    );
  }

  async function handleStop(removing: boolean) {
    if (!routine) return;
    // Midnight passed while the question was on screen: ask again with the new day's answer.
    if (removing === isEnding(localToday())) {
      confirming.current = false;
      return confirmStop();
    }
    setError(null);
    try {
      await stopCareRoutine(routine.id, removing);
      onClose();
    } catch (err) {
      // The service's refusal ("A task that has been ticked off or noted cannot be removed.") shows as
      // is and is not reported as an error; anything else is the generic line.
      const refusal = badUserInputMessage(err);
      if (!refusal) reportError(err, 'stop a task');
      setError(refusal ?? SAVE_ERROR);
    } finally {
      confirming.current = false;
    }
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    onClose();
  }

  function pick(field: PickerField, date: Date) {
    if (field === 'startDate') {
      const picked = toISODateString(date);
      if (editing) setPickedDate(picked);
      update({ startDate: picked });
    } else {
      update({ time: toTimeOfDay(date) });
    }
  }

  function timeValue(): Date {
    const [hours, minutes] = form.time.split(':').map(Number);
    const value = new Date();
    value.setHours(hours, minutes, 0, 0);
    return value;
  }

  function minimumStart(): Date {
    return parseDate(history ? today : earliestStartDate(today));
  }

  function openPicker(field: PickerField) {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: field === 'startDate' ? parseDate(form.startDate) : timeValue(),
        mode: field === 'startDate' ? 'date' : 'time',
        minimumDate: field === 'startDate' ? minimumStart() : undefined,
        onValueChange: (_event, picked) => pick(field, picked),
      });
    } else {
      setPickerFor(field);
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      eyebrow="REPEATING TASK"
      title={editing ? 'Edit task' : 'Add a task'}
      error={error}
      footer={
        <>
          {editing ? (
            <SheetButton
              label={ending ? 'End task' : 'Remove'}
              variant="danger"
              onPress={confirmStop}
              disabled={saving}
            />
          ) : null}
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label={editing ? 'Save changes' : 'Save task'}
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
          style={previewError && !refused ? styles.lineError : styles.line}
        >
          {line}
        </Text>
      ) : null}

      <Text style={[styles.label, styles.firstLabel]}>TASK NAME</Text>
      <TextInput
        style={styles.input}
        value={form.title}
        onChangeText={(title) => update({ title: oneLine(title) })}
        placeholder={hint('e.g. Water the plants')}
        placeholderTextColor={colors.mutedForeground}
        {...NEXT_KEY}
        {...wrap}
        onSubmitEditing={() => instructionsRef.current?.focus()}
      />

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

      <Text style={styles.label}>TIME</Text>
      <Touchable
        style={styles.input}
        accessibilityRole="button"
        accessibilityLabel="Time"
        onPress={() => openPicker('time')}
      >
        <Text style={styles.valueText}>{formatTimeOfDay(form.time)}</Text>
      </Touchable>

      {pickerFor ? (
        <Touchable
          accessibilityRole="button"
          onPress={() => setPickerFor(null)}
        >
          <Text style={styles.clear}>Close picker</Text>
        </Touchable>
      ) : null}
      {pickerFor ? (
        <DateTimePicker
          value={
            pickerFor === 'startDate' ? parseDate(form.startDate) : timeValue()
          }
          mode={pickerFor === 'startDate' ? 'date' : 'time'}
          // iOS: time uses wheels that stay open until "Close picker" (the inline time pill reports
          // every wheel turn, so closing on change makes it vanish); a date closes on the tap.
          // At large text a date is on wheels too (the calendar is wider than the screen).
          display={pickerFor === 'time' ? 'spinner' : dateDisplay.display}
          minimumDate={pickerFor === 'startDate' ? minimumStart() : undefined}
          onValueChange={(_event, date) => {
            if (pickerFor !== 'time' && dateDisplay.closeOnPick)
              setPickerFor(null);
            pick(pickerFor, date);
          }}
        />
      ) : null}

      <Text style={styles.label}>DURATION</Text>
      <View style={[styles.input, styles.durationRow]}>
        <NumberInput
          style={styles.durationInput}
          value={form.duration}
          onChangeText={(text) => update({ duration: digitsOnly(text) })}
          placeholder={hint('No duration')}
          placeholderTextColor={colors.mutedForeground}
          accessibilityLabel="Duration in minutes"
        />
        <Text style={styles.valueText}>min</Text>
      </View>

      <View style={styles.repeatBlock}>
        <View style={styles.repeatHeader}>
          <Ionicons name="repeat" size={16} color={colors.primary} />
          <Text style={styles.repeatTitle}>Repeat schedule</Text>
        </View>
        <View style={[styles.optionRow, largeText && largeTextStyles.column]}>
          {FREQUENCY_OPTIONS.map((option) => {
            const selected = form.frequency === option.value;
            return (
              <Touchable
                key={option.value}
                style={[
                  styles.option,
                  largeText && largeTextStyles.item,
                  selected && styles.optionSelected,
                ]}
                onPress={() => update({ frequency: option.value })}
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
        <View style={styles.everyRow}>
          <Text style={styles.everyText}>Every</Text>
          <NumberInput
            style={styles.intervalInput}
            value={form.interval}
            onChangeText={(text) => update({ interval: digitsOnly(text) })}
            accessibilityLabel="Repeat every"
          />
          <Text style={styles.everyText}>{frequency?.unit ?? YEARLY_UNIT}</Text>
        </View>
        {form.frequency === 'WEEKLY' ? (
          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((day) => {
              const selected = weekdays.includes(day.value);
              return (
                <Touchable
                  key={day.value}
                  style={styles.weekdayHit}
                  onPress={() => toggleWeekday(day.value)}
                  accessibilityRole="button"
                  accessibilityLabel={day.name}
                  accessibilityState={{ selected }}
                >
                  <View
                    style={[styles.weekday, selected && styles.weekdaySelected]}
                  >
                    <Text
                      style={[
                        styles.weekdayText,
                        selected && styles.optionTextSelected,
                      ]}
                    >
                      {day.letter}
                    </Text>
                  </View>
                </Touchable>
              );
            })}
          </View>
        ) : null}
      </View>

      <Text style={styles.label}>NOTES</Text>
      <TextInput
        ref={instructionsRef}
        style={[styles.input, styles.instructionsInput, longField.style]}
        value={form.instructions}
        onChangeText={(instructions) => update({ instructions })}
        multiline
        placeholder={hint('Anything you want to remember...')}
        placeholderTextColor={colors.mutedForeground}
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
  valueText: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.foreground,
  },
  clear: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
    marginTop: 6,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 0,
  },
  durationInput: {
    minHeight: 44,
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 16,
    paddingVertical: 12,
    color: colors.foreground,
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
  repeatBlock: {
    marginTop: 16,
    gap: 12,
    padding: 14,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.6)',
    backgroundColor: 'rgba(45, 90, 107, 0.05)',
  },
  repeatHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  repeatTitle: { fontFamily: fonts.sansMedium, fontSize: 14 },
  everyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  everyText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  intervalInput: {
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: 6,
    textAlign: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingVertical: 6,
    fontFamily: fonts.mono,
    fontSize: 14,
  },
  // Seven 44 dp tap areas fit one row; the 36 dp circle is drawn inside each.
  weekdayRow: { flexDirection: 'row', flexWrap: 'wrap' },
  weekdayHit: { minWidth: 44, minHeight: 44, alignItems: 'center' },
  // Minimum sizes, so at large text the circle grows with its letter instead of clipping it.
  weekday: {
    minWidth: 36,
    minHeight: 36,
    paddingHorizontal: 4,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  weekdaySelected: { backgroundColor: colors.primary },
  weekdayText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  instructionsInput: {
    minHeight: 80,
    // iOS: a multi-line field keeps a bounded height and scrolls inside itself, so the caret
    // stays above the keyboard and the sheet's Save button stays reachable.
    maxHeight: 160,
    textAlignVertical: 'top',
  },
});
