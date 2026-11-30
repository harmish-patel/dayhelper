import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  FlatList,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSession } from '../context/SessionContext';
import { useUpcomingAppointments } from '../hooks/appointments/useUpcomingAppointments';
import { UpcomingAppointmentsQuery } from '../gql/graphql';
import { formatVisitDateTime } from '../utils/date';
import { colors, fonts, labelText } from '../ui';
import AppointmentSheet, { type EditableAppointment } from './AppointmentSheet';
import LoadingView from '../components/LoadingView';
import ErrorView from '../components/ErrorView';

type Visit = UpcomingAppointmentsQuery['upcomingAppointments'][number];

// The visit as the sheet edits it: the appointment's own id, and whether it is a series. Provider,
// location and modality come from the visit: only a one-off is editable, and a one-off's single
// visit never differs from its appointment.
function toEditable(visit: Visit): EditableAppointment {
  return {
    id: visit.appointment.id,
    title: visit.appointment.title,
    providerName: visit.providerName,
    modality: visit.modality,
    date: visit.date,
    timeOfDay: visit.timeOfDay,
    location: visit.location,
    notes: visit.appointment.notes,
    isSeries: visit.appointment.repeat != null,
  };
}

function AppointmentCard({
  visit,
  onPress,
}: {
  visit: Visit;
  onPress: () => void;
}) {
  // The visit's own prep note, or the appointment's default one when it has none.
  const notes = visit.prepNotes ?? visit.appointment.notes;
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${visit.appointment.title}, ${formatVisitDateTime(
        visit.date,
        visit.timeOfDay,
      ).replace('\n', ', ')}`}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.title}>{visit.appointment.title}</Text>
        <View style={styles.modalityPill}>
          <Text style={styles.modalityText}>{visit.modality}</Text>
        </View>
      </View>

      <Text style={styles.provider}>{visit.providerName}</Text>

      <View style={styles.detailRow}>
        <View style={styles.detailBox}>
          <Text style={styles.detailLabel}>DATE & TIME</Text>
          <Text style={styles.detailValue}>
            {formatVisitDateTime(visit.date, visit.timeOfDay)}
          </Text>
        </View>
        <View style={styles.detailBox}>
          <Text style={styles.detailLabel}>LOCATION</Text>
          <Text style={styles.detailValue}>{visit.location}</Text>
        </View>
      </View>

      {notes ? <Text style={styles.notes}>{notes}</Text> : null}
    </TouchableOpacity>
  );
}

// `key` changes on every open so the sheet's form starts fresh; `open` is false while the sheet
// slides away, so the form keeps its content until it is gone.
type SheetState = {
  key: number;
  open: boolean;
  appointment?: EditableAppointment;
};

export default function AppointmentsScreen() {
  const { patientId } = useSession();
  const { appointments, loading, error, refetch } =
    useUpcomingAppointments(!patientId);
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState<SheetState | null>(null);

  function openSheet(appointment?: EditableAppointment) {
    setSheet((prev) => ({
      key: (prev?.key ?? 0) + 1,
      open: true,
      appointment,
    }));
  }
  const closeSheet = () =>
    setSheet((prev) => (prev ? { ...prev, open: false } : prev));

  async function handleRefresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  if (loading || !patientId) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <LoadingView label="Loading appointments…" />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <ErrorView
          message="Couldn't load appointments."
          onRetry={() => refetch()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
      <FlatList
        contentContainerStyle={styles.listContent}
        data={appointments}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <AppointmentCard
            visit={item}
            onPress={() => openSheet(toEditable(item))}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#2f5865"
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>Appointments</Text>
              <Text style={styles.headerSubtitle}>Upcoming care visits</Text>
            </View>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => openSheet()}
            >
              <Ionicons name="add" size={16} color="#2f5865" />
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
          </View>
        }
      />
      {sheet ? (
        <AppointmentSheet
          key={sheet.key}
          visible={sheet.open}
          appointment={sheet.appointment}
          onClose={closeSheet}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  listContent: { padding: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  headerTitle: { fontFamily: fonts.serif, fontSize: 24 },
  headerSubtitle: { fontSize: 13, color: '#888', marginTop: 2 },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  addButtonText: { fontSize: 13, fontWeight: '600', color: '#2f5865' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  title: { fontFamily: fonts.serif, fontSize: 17, flexShrink: 1 },
  modalityPill: {
    backgroundColor: '#e8f1ee',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  modalityText: { fontSize: 12, color: '#2f7a5c', fontWeight: '600' },
  provider: { fontSize: 13, color: '#666', marginTop: 6, marginBottom: 12 },
  detailRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  detailBox: {
    flex: 1,
    backgroundColor: '#f5f2ec',
    borderRadius: 8,
    padding: 10,
  },
  detailLabel: { ...labelText, fontSize: 10 },
  detailValue: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  notes: { fontSize: 13, color: '#666', fontStyle: 'italic', marginBottom: 12 },
});
