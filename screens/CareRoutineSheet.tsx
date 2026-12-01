import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { earliestStartDate } from '@alsli-lite/shared/dist/date/limits';

import {
  CATEGORY_OPTIONS,
  digitsOnly,
  FREQUENCY_OPTIONS,
  hasValidTitle,
  initialForm,
  selectedWeekdays,
  toCareRoutineInput,
  WEEKDAYS,
  type CareRoutineForm,
} from '../hooks/careRoutines/careRoutineForm';
import {
  PREVIEW_ERROR,
  startLine,
} from '../hooks/careRoutines/careRoutineLine';
import { useCreateCareRoutine } from '../hooks/careRoutines/useCreateCareRoutine';
import { usePreviewCareRoutineChange } from '../hooks/careRoutines/usePreviewCareRoutineChange';
import { badUserInputMessage } from '../utils/apolloErrors';
import {
  formatDate,
  formatTimeOfDay,
  parseDate,
  toISODateString,
  toTimeOfDay,
} from '../utils/date';
import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
} from '../ui';

export const SAVE_ERROR = 'Could not save this routine. Try again.';

const FIELD_DATE = { month: 'short', day: 'numeric', year: 'numeric' } as const;

type Props = { visible: boolean; onClose: () => void };
type PickerField = 'startDate' | 'time';

// The add form for a care routine, shown as a bottom sheet. The caller gives it a fresh `key`
// each time it opens, so the fields start from the defaults every time.
export default function CareRoutineSheet({ visible, onClose }: Props) {
  // Fixed at mount (the caller gives the sheet a fresh key each time it opens), so the form,
  // the live line and both hooks agree on "today" even if the sheet stays open past midnight.
  const [today] = useState(() => toISODateString(new Date()));
  const { createCareRoutine, saving } = useCreateCareRoutine(today);
  const [form, setForm] = useState<CareRoutineForm>(() => initialForm(today));
  const [pickerFor, setPickerFor] = useState<PickerField | null>(null);
  const [error, setError] = useState<string | null>(null);

  const input = toCareRoutineInput(form);
  const {
    preview,
    error: previewError,
    pending,
  } = usePreviewCareRoutineChange(input, today, !visible);
  const refused = previewError ? badUserInputMessage(previewError) : null;
  const line = previewError
    ? (refused ?? PREVIEW_ERROR)
    : startLine(form.startDate, today, preview);
  const canSave =
    hasValidTitle(form.title) &&
    input !== null &&
    !saving &&
    !pending &&
    !refused;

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
      await createCareRoutine(input);
      onClose();
    } catch (err) {
      console.error(err);
      setError(badUserInputMessage(err) ?? SAVE_ERROR);
    }
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    onClose();
  }

  function pick(field: PickerField, date: Date) {
    if (field === 'startDate') {
      update({ startDate: toISODateString(date) });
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

  function openPicker(field: PickerField) {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: field === 'startDate' ? parseDate(form.startDate) : timeValue(),
        mode: field === 'startDate' ? 'date' : 'time',
        minimumDate:
          field === 'startDate'
            ? parseDate(earliestStartDate(today))
            : undefined,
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
      eyebrow="RECURRING CARE"
      title="Add a care routine"
      footer={
        <>
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label="Save routine"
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

      <TextInput
        style={styles.titleInput}
        value={form.title}
        onChangeText={(title) => update({ title })}
        placeholder="e.g. Seated leg exercises"
        placeholderTextColor={colors.mutedForeground}
      />

      <Text style={styles.label}>CATEGORY</Text>
      <View style={styles.optionRow}>
        {CATEGORY_OPTIONS.map((option) => {
          const selected = form.category === option.value;
          return (
            <TouchableOpacity
              key={option.value}
              style={[styles.option, selected && styles.optionSelected]}
              onPress={() => update({ category: option.value })}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text
                style={[
                  styles.optionText,
                  selected && styles.optionTextSelected,
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>STARTS</Text>
      <TouchableOpacity
        style={styles.input}
        accessibilityRole="button"
        accessibilityLabel="Start date"
        onPress={() => openPicker('startDate')}
      >
        <Text style={styles.valueText}>
          {formatDate(form.startDate, FIELD_DATE)}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.input, styles.fieldGap]}
        accessibilityRole="button"
        accessibilityLabel="Time"
        onPress={() => openPicker('time')}
      >
        <Text style={styles.valueText}>{formatTimeOfDay(form.time)}</Text>
      </TouchableOpacity>

      {pickerFor ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setPickerFor(null)}
        >
          <Text style={styles.clear}>Close picker</Text>
        </TouchableOpacity>
      ) : null}
      {pickerFor ? (
        <DateTimePicker
          value={
            pickerFor === 'startDate' ? parseDate(form.startDate) : timeValue()
          }
          mode={pickerFor === 'startDate' ? 'date' : 'time'}
          display="inline"
          minimumDate={
            pickerFor === 'startDate'
              ? parseDate(earliestStartDate(today))
              : undefined
          }
          onValueChange={(_event, date) => {
            setPickerFor(null);
            pick(pickerFor, date);
          }}
        />
      ) : null}

      <View style={[styles.input, styles.durationRow, styles.fieldGap]}>
        <TextInput
          style={styles.durationInput}
          value={form.duration}
          onChangeText={(text) => update({ duration: digitsOnly(text) })}
          keyboardType="number-pad"
          placeholder="No duration"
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
        <View style={styles.optionRow}>
          {FREQUENCY_OPTIONS.map((option) => {
            const selected = form.frequency === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.option, selected && styles.optionSelected]}
                onPress={() => update({ frequency: option.value })}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text
                  style={[
                    styles.optionText,
                    selected && styles.optionTextSelected,
                  ]}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.everyRow}>
          <Text style={styles.everyText}>Every</Text>
          <TextInput
            style={styles.intervalInput}
            value={form.interval}
            onChangeText={(text) => update({ interval: digitsOnly(text) })}
            keyboardType="number-pad"
            accessibilityLabel="Repeat every"
          />
          <Text style={styles.everyText}>{frequency?.unit}</Text>
        </View>
        {form.frequency === 'WEEKLY' ? (
          <View style={styles.weekdayRow}>
            {WEEKDAYS.map((day) => {
              const selected = weekdays.includes(day.value);
              return (
                <TouchableOpacity
                  key={day.value}
                  style={[styles.weekday, selected && styles.weekdaySelected]}
                  onPress={() => toggleWeekday(day.value)}
                  accessibilityRole="button"
                  accessibilityLabel={day.name}
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.weekdayText,
                      selected && styles.optionTextSelected,
                    ]}
                  >
                    {day.letter}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
      </View>

      <TextInput
        style={[styles.input, styles.instructionsInput]}
        value={form.instructions}
        onChangeText={(instructions) => update({ instructions })}
        multiline
        placeholder="Instructions or safety notes..."
        placeholderTextColor={colors.mutedForeground}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  line: {
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
    backgroundColor: `${colors.primary}0D`,
    borderRadius: radii.lg,
    padding: 10,
    marginBottom: 14,
  },
  lineError: {
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: 18,
    color: colors.destructive,
    marginBottom: 14,
  },
  titleInput: {
    fontFamily: fonts.serif,
    fontSize: 20,
    color: colors.foreground,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 8,
  },
  label: { ...labelText, marginBottom: 6, marginTop: 16 },
  input: {
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 16,
  },
  fieldGap: { marginTop: 10 },
  valueText: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.foreground,
  },
  clear: {
    fontFamily: fonts.mono,
    fontSize: 12,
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
    borderColor: 'rgba(45, 90, 107, 0.15)',
    backgroundColor: 'rgba(45, 90, 107, 0.05)',
  },
  repeatHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  repeatTitle: { fontFamily: fonts.sansMedium, fontSize: 14 },
  everyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  everyText: {
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.mutedForeground,
  },
  intervalInput: {
    width: 56,
    textAlign: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingVertical: 6,
    fontFamily: fonts.mono,
    fontSize: 14,
  },
  weekdayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  weekday: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  weekdaySelected: { backgroundColor: colors.primary },
  weekdayText: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.mutedForeground,
  },
  instructionsInput: {
    marginTop: 16,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  error: { color: colors.destructive, marginTop: 8 },
});
