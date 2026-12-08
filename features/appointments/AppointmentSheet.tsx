import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { earliestStartDate } from '@alsli-lite/shared/dist/date/limits';
import { hasHistory } from '@alsli-lite/shared/dist/occurrence/occurrencePlan';

import {
  addLine,
  editLine,
  NO_CHANGE_YET,
  PREVIEW_ERROR,
} from './hooks/appointmentLine';
import {
  digitsOnly,
  formFromStored,
  hasValidTitle,
  initialForm,
  MODALITY_OPTIONS,
  REPEAT_OPTIONS,
  selectedWeekdays,
  toAppointmentInput,
  WEEKDAYS,
  type AppointmentForm,
  type EndType,
  type StoredAppointment,
} from './hooks/appointmentForm';
import { usePreviewAppointmentChange } from './hooks/usePreviewAppointmentChange';
import { useSaveAppointment } from './hooks/useSaveAppointment';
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
} from '../../shared/ui';

export const SAVE_ERROR = 'Could not save this appointment. Try again.';

const FIELD_DATE = { month: 'short', day: 'numeric', year: 'numeric' } as const;

export type EditableAppointment = StoredAppointment;

type PickerField = 'date' | 'time' | 'endsOn';

const END_OPTIONS: { value: EndType; label: string }[] = [
  { value: 'NEVER', label: 'Never' },
  { value: 'DATE', label: 'On' },
  { value: 'COUNT', label: 'After' },
];

type Props = {
  visible: boolean;
  onClose: () => void;
  // The phone's local date, read when the sheet was opened.
  today: string;
  // The appointment to edit (its next visit and stored schedule); without it the sheet adds one.
  appointment?: EditableAppointment;
  // True when today's visit of the appointment being edited already has an outcome or summary.
  todayLogged?: boolean;
};

// The appointment form, shown as a bottom sheet, for adding one or editing one. The caller gives
// it a fresh `key` each time it opens, so the fields start from the defaults (or the appointment)
// every time. The line above the title is the server's dry run of what Save would do.
export default function AppointmentSheet({
  visible,
  onClose,
  today,
  appointment,
  todayLogged = false,
}: Props) {
  const hint = usePlaceholder();
  // At large text, Date and Time and each "Ends" choice and its field go one under the other.
  const largeText = useLargeText();
  // Notes grow at large text, except while typed in (keeps the caret above the keyboard).
  const longField = useLongField();
  const dateDisplay = useDatePickerDisplay();
  const wrap = useWrapInput();
  const editing = appointment !== undefined;
  const { save, saving } = useSaveAppointment(today);
  const providerRef = useRef<TextInput>(null);
  const locationRef = useRef<TextInput>(null);
  const notesRef = useRef<TextInput>(null);
  const [form, setForm] = useState<AppointmentForm>(() =>
    appointment ? formFromStored(appointment) : initialForm(today),
  );
  // The date the user chose in an edit; null until they do.
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<PickerField | null>(null);
  const [error, setError] = useState<string | null>(null);

  const edit = appointment
    ? { stored: appointment, todayLogged, pickedDate }
    : undefined;
  const input = toAppointmentInput(form, today, edit);
  const original = appointment
    ? toAppointmentInput(formFromStored(appointment), today, {
        stored: appointment,
        todayLogged,
        pickedDate: null,
      })
    : null;
  // Nothing differs from what is stored: nothing to ask the server.
  const unchanged =
    original !== null &&
    input !== null &&
    JSON.stringify(input) === JSON.stringify(original);
  const {
    preview,
    error: previewError,
    pending,
    gone,
  } = usePreviewAppointmentChange(
    input,
    today,
    !visible || unchanged,
    appointment?.id,
  );
  // The appointment was removed elsewhere: nothing to edit, so close (the lists are read again).
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);

  const weekdays = selectedWeekdays(form);
  const refused = previewError ? badUserInputMessage(previewError) : null;
  const line = unchanged
    ? NO_CHANGE_YET
    : previewError
      ? (refused ?? PREVIEW_ERROR)
      : original && input
        ? editLine(input, original, today, preview)
        : addLine(form, weekdays, preview);
  const canSave =
    hasValidTitle(form.title) &&
    input !== null &&
    !saving &&
    !pending &&
    !refused &&
    !(editing && unchanged);

  const repeating = form.frequency !== 'NEVER';
  const unit = REPEAT_OPTIONS.find((o) => o.value === form.frequency)?.unit;

  function update(changes: Partial<AppointmentForm>) {
    setError(null);
    setForm((prev) => ({ ...prev, ...changes }));
  }

  // The last selected weekday cannot be unselected: a weekly appointment needs a day.
  function toggleWeekday(value: (typeof WEEKDAYS)[number]['value']) {
    const selected = weekdays.includes(value);
    if (selected && weekdays.length === 1) return;
    update({
      weekdays: selected
        ? weekdays.filter((d) => d !== value)
        : [...weekdays, value],
    });
  }

  async function handleSubmit() {
    if (!input || !canSave) return;
    setError(null);
    try {
      await save(input, appointment?.id);
      onClose();
    } catch (err) {
      reportError(err, 'save an appointment');
      setError(badUserInputMessage(err) ?? SAVE_ERROR);
    }
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    onClose();
  }

  function pick(field: PickerField, picked: Date) {
    if (field === 'date') {
      const date = toISODateString(picked);
      if (editing) setPickedDate(date);
      update({ date });
    } else if (field === 'endsOn') {
      update({ endsOn: toISODateString(picked), endType: 'DATE' });
    } else {
      update({ time: toTimeOfDay(picked) });
    }
  }

  function timeValue(): Date {
    const [hours, minutes] = form.time.split(':').map(Number);
    const value = new Date();
    value.setHours(hours, minutes, 0, 0);
    return value;
  }

  // A repeating appointment's start is at most a year back; one with past visits restarts today or
  // later, so its date cannot go before today. A one-off has no limit.
  function minimumFor(field: PickerField): Date | undefined {
    // An end date may be before the next visit when editing (it ends the series now); a new
    // appointment cannot end before it starts.
    if (field === 'endsOn') return editing ? undefined : parseDate(form.date);
    if (field !== 'date' || !repeating) return undefined;
    const history = appointment?.repeat
      ? hasHistory(appointment.startDate, today)
      : false;
    return parseDate(history ? today : earliestStartDate(today));
  }

  function valueFor(field: PickerField): Date {
    if (field === 'time') return timeValue();
    return parseDate(field === 'date' ? form.date : form.endsOn);
  }

  function openPicker(field: PickerField) {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: valueFor(field),
        mode: field === 'time' ? 'time' : 'date',
        minimumDate: minimumFor(field),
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
      eyebrow="CARE CALENDAR"
      title={editing ? 'Edit appointment' : 'New appointment'}
      footer={
        <>
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label={editing ? 'Save changes' : 'Save appointment'}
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
          accessibilityLiveRegion="polite"
          style={previewError && !refused ? styles.lineError : styles.line}
        >
          {line}
        </Text>
      ) : null}

      <Text style={[styles.label, styles.firstLabel]}>APPOINTMENT TITLE</Text>
      <TextInput
        style={styles.input}
        value={form.title}
        onChangeText={(title) => update({ title: oneLine(title) })}
        placeholder={hint('Appointment title')}
        placeholderTextColor={colors.mutedForeground}
        {...NEXT_KEY}
        {...wrap}
        onSubmitEditing={() => providerRef.current?.focus()}
      />
      <Text style={styles.label}>PROVIDER</Text>
      <TextInput
        ref={providerRef}
        style={styles.input}
        value={form.providerName}
        onChangeText={(providerName) =>
          update({ providerName: oneLine(providerName) })
        }
        placeholder={hint('Provider or care team')}
        placeholderTextColor={colors.mutedForeground}
        {...NEXT_KEY}
        {...wrap}
        onSubmitEditing={() => locationRef.current?.focus()}
      />

      <View style={[styles.pairRow, largeText && styles.stacked]}>
        <View style={largeText ? undefined : styles.pairCell}>
          <Text style={styles.label}>DATE</Text>
          <Touchable
            style={styles.input}
            accessibilityRole="button"
            accessibilityLabel="Date"
            onPress={() => openPicker('date')}
          >
            <Text style={styles.valueText}>
              {formatDate(form.date, FIELD_DATE)}
            </Text>
          </Touchable>
        </View>
        <View style={largeText ? undefined : styles.pairCell}>
          <Text style={styles.label}>TIME</Text>
          <Touchable
            style={styles.input}
            accessibilityRole="button"
            accessibilityLabel="Time"
            onPress={() => openPicker('time')}
          >
            <Text style={styles.valueText}>{formatTimeOfDay(form.time)}</Text>
          </Touchable>
        </View>
      </View>

      {pickerFor ? (
        <>
          <Touchable
            accessibilityRole="button"
            onPress={() => setPickerFor(null)}
          >
            <Text style={styles.clear}>Close picker</Text>
          </Touchable>
          <DateTimePicker
            value={valueFor(pickerFor)}
            mode={pickerFor === 'time' ? 'time' : 'date'}
            // iOS: the inline time picker is a small pill that opens a popover and reports every
            // wheel turn, so a closing picker would vanish under the first turn. Time uses wheels that
            // stay open until "Close picker"; a date closes on the tap that picks it.
            // At large text a date is on wheels too (the calendar is wider than the screen, #138).
            display={pickerFor === 'time' ? 'spinner' : dateDisplay.display}
            minimumDate={minimumFor(pickerFor)}
            onValueChange={(_event, date) => {
              if (pickerFor !== 'time' && dateDisplay.closeOnPick)
                setPickerFor(null);
              pick(pickerFor, date);
            }}
          />
        </>
      ) : null}

      <View
        style={[
          styles.optionRow,
          styles.fieldGap,
          largeText && largeTextStyles.column,
        ]}
      >
        {MODALITY_OPTIONS.map((option) => {
          const selected = form.modality === option.value;
          return (
            <Touchable
              key={option.value}
              style={[
                styles.option,
                largeText ? largeTextStyles.item : styles.optionFlex,
                selected && styles.optionSelected,
              ]}
              onPress={() => update({ modality: option.value })}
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

      <Text style={styles.label}>LOCATION</Text>
      <TextInput
        ref={locationRef}
        style={styles.input}
        value={form.location}
        onChangeText={(location) => update({ location: oneLine(location) })}
        placeholder={hint(
          form.modality === 'TELEHEALTH'
            ? 'Meeting link or platform'
            : 'Clinic or address',
        )}
        placeholderTextColor={colors.mutedForeground}
        {...NEXT_KEY}
        {...wrap}
        onSubmitEditing={() => notesRef.current?.focus()}
      />

      <View style={styles.repeatBlock}>
        <View style={styles.repeatHeader}>
          <Ionicons name="repeat" size={16} color={colors.primary} />
          <View style={styles.repeatHeaderText}>
            <Text style={styles.repeatTitle}>Repeat</Text>
            <Text style={styles.repeatSubtitle}>
              Create a recurring care schedule
            </Text>
          </View>
        </View>
        <View
          style={[styles.optionRow, largeText && largeTextStyles.column]}
          testID="repeat-options"
        >
          {REPEAT_OPTIONS.map((option) => {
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
                accessibilityLabel={`Repeat ${option.label}`}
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

        {repeating ? (
          <>
            <View style={styles.everyRow}>
              <Text style={styles.everyText}>Repeat every</Text>
              <TextInput
                style={styles.intervalInput}
                value={form.interval}
                onChangeText={(text) => update({ interval: digitsOnly(text) })}
                keyboardType="number-pad"
                accessibilityLabel="Repeat every"
              />
              <Text style={styles.everyText}>{unit}</Text>
            </View>

            {form.frequency === 'WEEKLY' ? (
              <View>
                <Text style={styles.subLabel}>REPEAT ON</Text>
                <View style={styles.weekdayRow}>
                  {WEEKDAYS.map((weekday) => {
                    const selected = weekdays.includes(weekday.value);
                    return (
                      <Touchable
                        key={weekday.value}
                        style={styles.weekdayHit}
                        onPress={() => toggleWeekday(weekday.value)}
                        accessibilityRole="button"
                        accessibilityLabel={weekday.name}
                        accessibilityState={{ selected }}
                      >
                        <View
                          style={[
                            styles.weekday,
                            selected && styles.weekdaySelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.weekdayText,
                              selected && styles.optionTextSelected,
                            ]}
                          >
                            {weekday.letter}
                          </Text>
                        </View>
                      </Touchable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View testID="ends-options">
              <Text style={styles.subLabel}>ENDS</Text>
              {END_OPTIONS.map((option) => {
                const selected = form.endType === option.value;
                return (
                  <View
                    key={option.value}
                    style={[styles.endRow, largeText && styles.endRowStacked]}
                  >
                    <Touchable
                      style={styles.endChoice}
                      onPress={() => update({ endType: option.value })}
                      accessibilityRole="radio"
                      accessibilityLabel={`Ends ${option.label}`}
                      accessibilityState={{ selected }}
                    >
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={20}
                        color={
                          selected ? colors.primary : colors.mutedForeground
                        }
                      />
                      <Text style={styles.endLabel}>{option.label}</Text>
                    </Touchable>
                    {option.value === 'DATE' ? (
                      <Touchable
                        style={[
                          styles.endField,
                          largeText && styles.endFieldStacked,
                          !selected && styles.dimmed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="End date"
                        onPress={() => openPicker('endsOn')}
                      >
                        <Text style={styles.endFieldText}>
                          {formatDate(form.endsOn, FIELD_DATE)}
                        </Text>
                      </Touchable>
                    ) : null}
                    {option.value === 'COUNT' ? (
                      <View style={styles.countField}>
                        <TextInput
                          style={[
                            styles.intervalInput,
                            !selected && styles.dimmed,
                          ]}
                          value={form.count}
                          onChangeText={(text) =>
                            update({
                              count: digitsOnly(text),
                              endType: 'COUNT',
                            })
                          }
                          keyboardType="number-pad"
                          accessibilityLabel="Number of occurrences"
                        />
                        <Text style={styles.everyText}>occurrences</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </>
        ) : null}
      </View>

      <Text style={styles.label}>NOTES</Text>
      <TextInput
        ref={notesRef}
        style={[styles.input, styles.notesInput, longField.style]}
        value={form.notes}
        onChangeText={(notes) => update({ notes })}
        multiline
        onFocus={longField.onFocus}
        onBlur={longField.onBlur}
        placeholder={hint('Preparation notes, questions, or reminders...')}
        placeholderTextColor={colors.mutedForeground}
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
  subLabel: { ...labelText, marginBottom: 8 },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.foreground,
  },
  fieldGap: { marginTop: 12 },
  pairRow: { flexDirection: 'row', gap: 10 },
  pairCell: { flex: 1 },
  stacked: { flexDirection: 'column', gap: 0 },
  endRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 4,
    marginBottom: 8,
  },
  endFieldStacked: { flex: 0, alignSelf: 'stretch' },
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
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    borderRadius: radii.lg,
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.inputBackground,
  },
  optionFlex: { flex: 1 },
  optionSelected: { backgroundColor: colors.primary },
  optionText: { fontFamily: fonts.sansMedium, fontSize: 14 },
  optionTextSelected: { color: colors.primaryForeground },
  repeatBlock: {
    marginTop: 16,
    gap: 14,
    padding: 14,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.6)',
    backgroundColor: 'rgba(45, 90, 107, 0.05)',
  },
  repeatHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  repeatHeaderText: { flex: 1 },
  repeatTitle: { fontFamily: fonts.sansMedium, fontSize: 14 },
  repeatSubtitle: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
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
  endRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  endChoice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    minWidth: 96,
  },
  endLabel: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.foreground,
  },
  endField: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 10,
  },
  endFieldText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.foreground,
  },
  countField: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  dimmed: { opacity: 0.5 },
  notesInput: {
    minHeight: 80,
    // iOS: a multi-line field keeps a bounded height and scrolls inside itself (issue #136), so the caret
    // stays above the keyboard and the sheet's Save button stays reachable.
    maxHeight: 160,
    textAlignVertical: 'top',
  },
  error: { color: colors.destructive, marginTop: 8 },
});
