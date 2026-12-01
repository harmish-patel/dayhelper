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

import { useSession } from '../context/SessionContext';
import { useSaveAppointment } from '../hooks/appointments/useSaveAppointment';
import { combineDateAndTime, formatDateTime } from '../utils/date';
import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
} from '../ui';

const MODALITY_OPTIONS = [
  { value: 'IN_PERSON', label: 'In-person' },
  { value: 'TELEHEALTH', label: 'Telehealth' },
] as const;

type Modality = (typeof MODALITY_OPTIONS)[number]['value'];

// Passed in when the sheet opens from an appointment card (edit); absent for "Add". `id` is the
// appointment's id, not the visit's.
export type EditableAppointment = {
  id: string;
  title: string;
  providerName: string;
  modality: Modality;
  // The visit's day ("YYYY-MM-DD") and local time ("HH:MM"), kept apart as the server has them.
  date: string;
  timeOfDay: string;
  location: string;
  notes?: string | null;
  // A repeating appointment opens read-only until the Repeat field exists (G30): saving it from
  // here would turn the series into a one-off.
  isSeries?: boolean;
};

export const SAVE_ERROR = 'Could not save this appointment. Try again.';

type Props = {
  visible: boolean;
  appointment?: EditableAppointment;
  onClose: () => void;
};

// The appointment form, shown as a bottom sheet. The caller gives it a fresh `key` each time it
// opens, so the fields start from the appointment (or empty) every time.
export default function AppointmentSheet({
  visible,
  appointment,
  onClose,
}: Props) {
  const { patientId } = useSession();
  const { save, saving } = useSaveAppointment();
  const isEditing = Boolean(appointment);
  const readOnly = Boolean(appointment?.isSeries);

  const [title, setTitle] = useState(appointment?.title ?? '');
  const [providerName, setProviderName] = useState(
    appointment?.providerName ?? '',
  );
  const [modality, setModality] = useState<Modality>(
    appointment?.modality ?? 'IN_PERSON',
  );
  // A stored day or time that cannot be read leaves the field unset: the user picks one.
  const [scheduledAt, setScheduledAt] = useState<Date | null>(() => {
    if (!appointment) return null;
    const stored = combineDateAndTime(appointment.date, appointment.timeOfDay);
    return Number.isNaN(stored.getTime()) ? null : stored;
  });
  const [showPicker, setShowPicker] = useState(false);
  const [location, setLocation] = useState(appointment?.location ?? '');
  const [notes, setNotes] = useState(appointment?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (!patientId) return;
    setError(null);

    if (!scheduledAt) {
      setError('Please select a date and time.');
      return;
    }

    try {
      await save(
        { title, providerName, modality, scheduledAt, location, notes },
        appointment?.id,
      );
      onClose();
    } catch (err) {
      console.error(err);
      setError(SAVE_ERROR);
    }
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    onClose();
  }

  function openAndroidPicker() {
    DateTimePickerAndroid.open({
      value: scheduledAt ?? new Date(),
      mode: 'date',
      onValueChange: (_event, pickedDate) => {
        DateTimePickerAndroid.open({
          value: pickedDate,
          mode: 'time',
          onValueChange: (_event2, pickedDateTime) => {
            setScheduledAt(pickedDateTime);
          },
        });
      },
    });
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      eyebrow="CARE CALENDAR"
      title={isEditing ? 'Edit appointment' : 'New appointment'}
      footer={
        <>
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          {readOnly ? null : (
            <SheetButton
              label={isEditing ? 'Save changes' : 'Save appointment'}
              variant="primary"
              onPress={handleSubmit}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : undefined}
            </SheetButton>
          )}
        </>
      }
    >
      <Text style={styles.label}>TITLE</Text>
      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        editable={!readOnly}
        accessibilityState={{ disabled: readOnly }}
        placeholder="e.g. Neurology Follow-up"
      />

      <Text style={styles.label}>PROVIDER</Text>
      <TextInput
        style={styles.input}
        value={providerName}
        onChangeText={setProviderName}
        editable={!readOnly}
        accessibilityState={{ disabled: readOnly }}
        placeholder="e.g. Dr. Alicia Smith"
      />

      <Text style={styles.label}>MODALITY</Text>
      <View style={styles.modalityRow}>
        {MODALITY_OPTIONS.map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[
              styles.modalityOption,
              modality === option.value && styles.modalityOptionSelected,
            ]}
            onPress={() => setModality(option.value)}
            disabled={readOnly}
            accessibilityState={{
              disabled: readOnly,
              selected: modality === option.value,
            }}
          >
            <Text
              style={[
                styles.modalityOptionText,
                modality === option.value && styles.modalityOptionTextSelected,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>DATE & TIME</Text>
      <TouchableOpacity
        style={styles.input}
        disabled={readOnly}
        accessibilityState={{ disabled: readOnly }}
        onPress={() => {
          if (Platform.OS === 'android') {
            openAndroidPicker();
          } else {
            setShowPicker(true);
          }
        }}
      >
        <Text
          style={
            scheduledAt ? styles.dateValueText : styles.datePlaceholderText
          }
        >
          {scheduledAt
            ? formatDateTime(scheduledAt.toISOString())
            : 'Select date & time'}
        </Text>
      </TouchableOpacity>
      {showPicker && (
        <DateTimePicker
          value={scheduledAt ?? new Date()}
          mode="datetime"
          display="inline"
          onValueChange={(_event, date) => {
            setShowPicker(false);
            setScheduledAt(date);
          }}
        />
      )}

      <Text style={styles.label}>LOCATION</Text>
      <TextInput
        style={styles.input}
        value={location}
        onChangeText={setLocation}
        editable={!readOnly}
        accessibilityState={{ disabled: readOnly }}
        placeholder="e.g. Stanford Health Care, Lane 4B"
      />

      <Text style={styles.label}>NOTES</Text>
      <TextInput
        style={[styles.input, styles.notesInput]}
        value={notes}
        onChangeText={setNotes}
        editable={!readOnly}
        accessibilityState={{ disabled: readOnly }}
        multiline
        placeholder="Optional notes..."
      />

      {error && <Text style={styles.error}>{error}</Text>}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { ...labelText, marginBottom: 6, marginTop: 16 },
  input: {
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 16,
  },
  dateValueText: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.foreground,
  },
  datePlaceholderText: {
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.mutedForeground,
  },
  notesInput: { minHeight: 80, textAlignVertical: 'top' },
  modalityRow: { flexDirection: 'row', gap: 8 },
  modalityOption: {
    flex: 1,
    borderRadius: radii.lg,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: colors.inputBackground,
  },
  modalityOptionSelected: { backgroundColor: colors.primary },
  modalityOptionText: { fontFamily: fonts.sansMedium, fontSize: 14 },
  modalityOptionTextSelected: { color: colors.primaryForeground },
  error: { color: colors.destructive, marginTop: 12 },
});
