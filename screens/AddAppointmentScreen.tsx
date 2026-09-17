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

const MODALITY_OPTIONS = [
  { value: 'IN_PERSON', label: 'In-person' },
  { value: 'TELEHEALTH', label: 'Telehealth' },
] as const;

type Modality = (typeof MODALITY_OPTIONS)[number]['value'];

export default function AddAppointmentScreen({
  navigation,
}: NativeStackScreenProps<any>) {
  const { patientId } = useSession();
  const [createAppointment, { loading }] = useMutation(
    CREATE_APPOINTMENT_MUTATION,
  );

  const [title, setTitle] = useState('');
  const [providerName, setProviderName] = useState('');
  const [modality, setModality] = useState<Modality>('IN_PERSON');
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (!patientId) return;
    setError(null);

    if (!scheduledAt) {
      setError('Please select a date and time.');
      return;
    }

    try {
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
            <Text style={styles.submitButtonText}>Save appointment</Text>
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
