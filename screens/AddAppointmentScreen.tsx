import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { graphql } from '../gql';
import { useMutation } from '@apollo/client/react';
import { useSession } from '../context/SessionContext';
import { formatDateTime, toISODateString } from '../utils/date';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

const CREATE_APPOINTMENT_MUTATION = graphql(`
  mutation CreateAppointment($input: CreateAppointmentInput!) {
    createAppointment(input: $input) {
      id
      patientId
      title
      providerName
      modality
      scheduledAt
      location
      notes
      actionRequired
      createdAt
      updatedAt
    }
  }
`);

const UPDATE_APPOINTMENT_MUTATION = graphql(`
  mutation UpdateAppointment($id: ID!, $input: UpdateAppointmentInput!) {
    updateAppointment(id: $id, input: $input) {
      id
      patientId
      title
      providerName
      modality
      scheduledAt
      location
      notes
      actionRequired
      createdAt
      updatedAt
    }
  }
`);

const MODALITY_OPTIONS = [
  { value: 'IN_PERSON', label: 'In-person' },
  { value: 'TELEHEALTH', label: 'Telehealth' },
] as const;

type Modality = (typeof MODALITY_OPTIONS)[number]['value'];

// Passed via route.params when navigating here to edit an existing appointment (from
// AppointmentsScreen's card tap) — absent when navigating here to create a new one (from the "+
// Add" button). The two routes share this one component/form rather than duplicating the
// Android/iOS date-time-picker logic across two files.
type EditableAppointment = {
  id: string;
  title: string;
  providerName: string;
  modality: Modality;
  scheduledAt: string;
  location: string;
  notes?: string | null;
};

export default function AddAppointmentScreen({
  navigation,
  route,
}: NativeStackScreenProps<any>) {
  const { patientId } = useSession();
  const editingAppointment = route.params?.appointment as
    EditableAppointment | undefined;
  const isEditing = Boolean(editingAppointment);

  const [createAppointment, { loading: creating }] = useMutation(
    CREATE_APPOINTMENT_MUTATION,
  );
  const [updateAppointment, { loading: updating }] = useMutation(
    UPDATE_APPOINTMENT_MUTATION,
  );
  const loading = creating || updating;

  const [title, setTitle] = useState(editingAppointment?.title ?? '');
  const [providerName, setProviderName] = useState(
    editingAppointment?.providerName ?? '',
  );
  const [modality, setModality] = useState<Modality>(
    editingAppointment?.modality ?? 'IN_PERSON',
  );
  const [scheduledAt, setScheduledAt] = useState<Date | null>(
    editingAppointment ? new Date(editingAppointment.scheduledAt) : null,
  );
  const [showPicker, setShowPicker] = useState(false);
  const [location, setLocation] = useState(editingAppointment?.location ?? '');
  const [notes, setNotes] = useState(editingAppointment?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (!patientId) return;
    setError(null);

    if (!scheduledAt) {
      setError('Please select a date and time.');
      return;
    }

    try {
      if (editingAppointment) {
        await updateAppointment({
          variables: {
            id: editingAppointment.id,
            input: {
              title,
              providerName,
              modality,
              scheduledAt: scheduledAt.toISOString(),
              scheduledDate: toISODateString(scheduledAt),
              location,
              notes: notes || undefined,
            },
          },
          // Belt-and-suspenders alongside Apollo's own by-id cache normalization (the mutation's
          // selection set mirrors GetAppointments' exactly, so the normalized cache should patch
          // every list instance on its own) — kept because this can't be visually verified against
          // a real device/simulator from this environment, and matches the same defensive pattern
          // createAppointment below already uses.
          refetchQueries: ['GetAppointments'],
          awaitRefetchQueries: true,
        });
      } else {
        await createAppointment({
          variables: {
            input: {
              patientId,
              title,
              providerName,
              modality,
              scheduledAt: scheduledAt.toISOString(),
              scheduledDate: toISODateString(scheduledAt),
              location,
              notes: notes || undefined,
            },
          },
          refetchQueries: ['GetAppointments'],
          awaitRefetchQueries: true,
        });
      }
      navigation.goBack();
    } catch (err) {
      console.error(err);
      setError('Could not save this appointment. Please try again.');
    }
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
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.label}>TITLE</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Neurology Follow-up"
        />

        <Text style={styles.label}>PROVIDER</Text>
        <TextInput
          style={styles.input}
          value={providerName}
          onChangeText={setProviderName}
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
            >
              <Text
                style={[
                  styles.modalityOptionText,
                  modality === option.value &&
                    styles.modalityOptionTextSelected,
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
          placeholder="e.g. Stanford Health Care, Lane 4B"
        />

        <Text style={styles.label}>NOTES</Text>
        <TextInput
          style={[styles.input, styles.notesInput]}
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Optional notes..."
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity
          style={styles.submitButton}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>
              {isEditing ? 'Save changes' : 'Save appointment'}
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f2ede4' },
  scrollArea: { flex: 1 },
  content: { padding: 16 },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 16,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  dateValueText: { fontSize: 16, color: '#000' },
  datePlaceholderText: { fontSize: 16, color: '#999' },
  notesInput: { minHeight: 80, textAlignVertical: 'top' },
  modalityRow: { flexDirection: 'row', gap: 8 },
  modalityOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  modalityOptionSelected: {
    backgroundColor: '#2f5865',
    borderColor: '#2f5865',
  },
  modalityOptionText: { fontSize: 14, fontWeight: '500' },
  modalityOptionTextSelected: { color: '#fff' },
  error: { color: '#b3261e', marginTop: 12 },
  submitButton: {
    backgroundColor: '#2f5865',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 40,
  },
  submitButtonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
});
