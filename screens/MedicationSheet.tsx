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
import { earliestStartDate } from '@alsli-lite/shared/dist/date/limits';

import type { PreviewMedicationChangeQuery } from '../gql/graphql';
import {
  CATEGORY_OPTIONS,
  toMedicationInput,
  type MedicationForm,
} from '../hooks/medications/medicationForm';
import { useCreateMedication } from '../hooks/medications/useCreateMedication';
import { usePhysicianName } from '../hooks/medications/usePhysicianName';
import { usePreviewMedicationChange } from '../hooks/medications/usePreviewMedicationChange';
import { badUserInputMessage } from '../utils/apolloErrors';
import {
  formatDate,
  formatTimeOfDay,
  parseDate,
  parseDoseTimes,
  toISODateString,
} from '../utils/date';
import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
} from '../ui';

export const SAVE_ERROR = 'Could not save this medication. Try again.';
export const PREVIEW_ERROR = 'Could not check when this change takes effect.';

type Preview = PreviewMedicationChangeQuery['previewMedicationChange'];

const WEEKDAY_DATE = {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
} as const;
const SHORT_DATE = { month: 'short', day: 'numeric' } as const;
const FIELD_DATE = { month: 'short', day: 'numeric', year: 'numeric' } as const;

// The live line above the name: what saving now would do, from the server's dry run of the same
// rule the save uses. Null until the dry run has answered.
export function startLine(
  startDate: string,
  today: string,
  preview: Preview | undefined,
): string | null {
  if (!preview) return null;
  if (startDate === today) {
    const first = preview.today[0];
    return first
      ? `Starts today: the ${formatTimeOfDay(first.timeOfDay)} dose is the first one.`
      : 'Starts today.';
  }
  const start = `Starts ${formatDate(startDate, WEEKDAY_DATE)}.`;
  if (startDate > today) return `${start} Nothing changes before then.`;
  if (preview.backfillFrom) {
    return `${start} Doses from ${formatDate(preview.backfillFrom, SHORT_DATE)} to yesterday will show as not taken until you tick them.`;
  }
  return start;
}

type Props = {
  visible: boolean;
  onClose: () => void;
};

type DateField = 'startDate' | 'refillDate';

// The add-medication form, shown as a bottom sheet. The caller gives it a fresh `key` each time
// it opens, so the fields start from the defaults every time.
export default function MedicationSheet({ visible, onClose }: Props) {
  const today = toISODateString(new Date());
  const physicianName = usePhysicianName(!visible);
  const { createMedication, saving } = useCreateMedication();

  const [form, setForm] = useState<MedicationForm>({
    name: '',
    dosage: '',
    category: 'SYMPTOM_MANAGEMENT',
    schedule: 'Once daily',
    startDate: today,
    times: '8:00 AM',
    refillDate: '',
    prescriber: '',
    instructions: '',
  });
  // The prescriber starts as the profile's physician; once the user types, their text wins (an
  // empty field stays empty and is saved as "Care team").
  const [prescriberEdited, setPrescriberEdited] = useState(false);
  const prescriber = prescriberEdited ? form.prescriber : physicianName;
  const [pickerFor, setPickerFor] = useState<DateField | null>(null);
  const [error, setError] = useState<string | null>(null);

  const timesError = parseDoseTimes(form.times).error;
  const input = toMedicationInput({ ...form, prescriber });
  const {
    preview,
    error: previewError,
    pending,
  } = usePreviewMedicationChange(input, !visible);

  const line = previewError
    ? (badUserInputMessage(previewError) ?? PREVIEW_ERROR)
    : startLine(form.startDate, today, preview);
  const canSave = form.name.trim() !== '' && !timesError && !saving && !pending;

  function update(changes: Partial<MedicationForm>) {
    setError(null);
    setForm((prev) => ({ ...prev, ...changes }));
  }

  async function handleSubmit() {
    if (!input || !canSave) return;
    setError(null);
    try {
      await createMedication(input);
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
      eyebrow="PRESCRIPTION REGIMEN"
      title="Add medication"
      footer={
        <>
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label="Save medication"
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

      <TextInput
        style={styles.nameInput}
        value={form.name}
        onChangeText={(name) => update({ name })}
        placeholder="e.g. Dextromethorphan-quinidine"
        placeholderTextColor={colors.mutedForeground}
      />

      <Text style={styles.label}>DOSE</Text>
      <TextInput
        style={styles.input}
        value={form.dosage}
        onChangeText={(dosage) => update({ dosage })}
        placeholder="e.g. 20 mg"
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

      <Text style={styles.label}>SCHEDULE</Text>
      <TextInput
        style={styles.input}
        value={form.schedule}
        onChangeText={(schedule) => update({ schedule })}
        placeholder="e.g. Twice daily"
      />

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

      <Text style={styles.label}>DOSE TIMES · COMMA SEPARATED</Text>
      <TextInput
        style={styles.input}
        value={form.times}
        onChangeText={(times) => update({ times })}
        placeholder="8:00 AM, 8:00 PM"
        autoCapitalize="none"
      />
      {timesError ? <Text style={styles.error}>{timesError}</Text> : null}

      <Text style={styles.label}>REFILL DATE</Text>
      <TouchableOpacity
        style={styles.input}
        accessibilityRole="button"
        accessibilityLabel="Refill date"
        onPress={() => openPicker('refillDate')}
      >
        <Text style={form.refillDate ? styles.valueText : styles.placeholder}>
          {form.refillDate
            ? formatDate(form.refillDate, FIELD_DATE)
            : 'To be scheduled'}
        </Text>
      </TouchableOpacity>
      {form.refillDate ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => update({ refillDate: '' })}
        >
          <Text style={styles.clear}>Clear refill date</Text>
        </TouchableOpacity>
      ) : null}
      {pickerFor ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setPickerFor(null)}
        >
          <Text style={styles.clear}>Close date picker</Text>
        </TouchableOpacity>
      ) : null}
      {pickerFor ? (
        <DateTimePicker
          value={form[pickerFor] ? parseDate(form[pickerFor]) : new Date()}
          mode="date"
          display="inline"
          minimumDate={
            pickerFor === 'startDate'
              ? parseDate(earliestStartDate(today))
              : undefined
          }
          onValueChange={(_event, date) => {
            setPickerFor(null);
            pickDate(pickerFor, date);
          }}
        />
      ) : null}

      <Text style={styles.label}>PRESCRIBER</Text>
      <TextInput
        style={styles.input}
        value={prescriber}
        onChangeText={(text) => {
          setPrescriberEdited(true);
          update({ prescriber: text });
        }}
        placeholder="Dr. Osei-Bonsu"
      />

      <TextInput
        style={[styles.input, styles.instructionsInput]}
        value={form.instructions}
        onChangeText={(instructions) => update({ instructions })}
        multiline
        placeholder="Food timing, swallowing guidance, or safety notes..."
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
  nameInput: {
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
  instructionsInput: {
    marginTop: 16,
    minHeight: 80,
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
    fontSize: 12,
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
