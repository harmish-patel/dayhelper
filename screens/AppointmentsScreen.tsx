import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, FlatList, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { graphql } from '../gql';
import { useSession } from '../context/SessionContext';
import { useQuery } from '@apollo/client/react';
import { GetAppointmentsQuery } from '../gql/graphql';
import { formatDateTime } from '../utils/date';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import LoadingView from '../components/LoadingView';
import ErrorView from '../components/ErrorView';

const GET_APPOINTMENTS_QUERY = graphql(`
  query GetAppointments($patientId: ID!) {
    appointments(patientId: $patientId) {
      id
      title
      providerName
      modality
      scheduledAt
      location
      notes
      actionRequired
    }
  }
`);

type AppointmentItem = GetAppointmentsQuery['appointments'][number];



function AppointmentCard({ appointment }: { appointment: AppointmentItem }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.title}>{appointment.title}</Text>
        <View style={styles.modalityPill}>
          <Text style={styles.modalityText}>{appointment.modality}</Text>
        </View>
      </View>

      {appointment.actionRequired ? (
        <View style={styles.actionRequiredPill}>
          <Text style={styles.actionRequiredText}>Action Required</Text>
        </View>
      ) : null}

      <Text style={styles.provider}>{appointment.providerName}</Text>

      <View style={styles.detailRow}>
        <View style={styles.detailBox}>
          <Text style={styles.detailLabel}>DATE & TIME</Text>
          <Text style={styles.detailValue}>{formatDateTime(appointment.scheduledAt)}</Text>
        </View>
        <View style={styles.detailBox}>
          <Text style={styles.detailLabel}>LOCATION</Text>
          <Text style={styles.detailValue}>{appointment.location}</Text>
        </View>
      </View>

      <Text style={styles.notes}>{appointment.notes}</Text>

      <View style={styles.footer}>
        <Text style={styles.footerLink}>Add to calendar</Text>
        <Text style={styles.footerLink}>Notes</Text>
        <Text style={styles.footerLinkReschedule}>Reschedule</Text>
      </View>
    </View>
  )
}

export default function AppointmentsScreen({ navigation }: NativeStackScreenProps<any>) {

  const { patientId } = useSession();
  const { data, loading, error, refetch } = useQuery(GET_APPOINTMENTS_QUERY, {
    variables: { patientId: patientId ?? '' },
    skip: !patientId,
  });
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  if (loading || !patientId) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <LoadingView label="Loading appointments…" />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ErrorView message="Couldn't load appointments." onRetry={() => refetch()} />
      </SafeAreaView>
    );
  }

  const appointments = data?.appointments;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        contentContainerStyle={styles.listContent}
        data={appointments}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <AppointmentCard appointment={item} />}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#2f5865" />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>Appointments</Text>
              <Text style={styles.headerSubtitle}>Upcoming care visits</Text>
            </View>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => navigation.navigate('AddAppointment')}
            >
              <Ionicons name="add" size={16} color="#2f5865" />
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f2ede4' },
  listContent: { padding: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  headerTitle: { fontSize: 24, fontWeight: '700' },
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
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { fontSize: 17, fontWeight: '700', flexShrink: 1 },
  modalityPill: {
    backgroundColor: '#e8f1ee',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  modalityText: { fontSize: 12, color: '#2f7a5c', fontWeight: '600' },
  actionRequiredPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#fbe9e7',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginTop: 8,
  },
  actionRequiredText: { fontSize: 12, color: '#c0392b', fontWeight: '600' },
  provider: { fontSize: 13, color: '#666', marginTop: 6, marginBottom: 12 },
  detailRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  detailBox: {
    flex: 1,
    backgroundColor: '#f5f2ec',
    borderRadius: 8,
    padding: 10,
  },
  detailLabel: { fontSize: 10, color: '#999', fontWeight: '600', letterSpacing: 0.5 },
  detailValue: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  notes: { fontSize: 13, color: '#666', fontStyle: 'italic', marginBottom: 12 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingTop: 10,
  },
  footerLink: { fontSize: 13, color: '#444' },
  footerLinkReschedule: { fontSize: 13, color: '#b3261e', fontWeight: '600' },
});
