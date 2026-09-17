import { useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { graphql } from '../gql';
import type { MedicationsScreenQuery } from '../gql/graphql';
import { useMutation, useQuery } from '@apollo/client/react';
import { useSession } from '../context/SessionContext';
import { formatDate, toISODateString } from '../utils/date';
import LoadingView from '../components/LoadingView';
import ErrorView from '../components/ErrorView';

const MEDICATIONS_SCREEN_QUERY = graphql(/* GraphQL */ `
  query MedicationsScreen($patientId: ID!, $date: Date!) {
    medicationsForDate(patientId: $patientId, date: $date) {
      medication {
        id
        name
        dosage
        frequencyLabel
        category
        instructions
        refillDate
      }
      doses {
        scheduleTimeId
        timeOfDay
        date
        taken
        takenAt
      }
    }
  }
`);

const SET_DOSE_TAKEN_MUTATION = graphql(`
  mutation SetDoseTaken($scheduleTimeId: ID!, $date: Date!, $taken: Boolean!) {
    setDoseTaken(scheduleTimeId: $scheduleTimeId, date: $date, taken: $taken) {
      scheduleTimeId
      timeOfDay
      date
      taken
      takenAt
    }
  }
`);

const CATEGORY_LABELS: Record<string, string> = {
  DISEASE_MODIFYING: 'Disease-modifying',
  SYMPTOM_MANAGEMENT: 'Symptom management',
  SLEEP: 'Sleep',
  OTHER: 'Other',
};

type MedicationItem = MedicationsScreenQuery['medicationsForDate'][number];

function MedicationCard({
  item,
  date,
}: {
  item: MedicationItem;
  date: string;
}) {
  const { medication, doses } = item;
  const [setDoseTaken] = useMutation(SET_DOSE_TAKEN_MUTATION);

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.medName}>{medication.name}</Text>
        <View style={styles.categoryPill}>
          <Text style={styles.categoryText}>
            {CATEGORY_LABELS[medication.category]}
          </Text>
        </View>
      </View>
      <Text style={styles.medSubtitle}>
        {medication.dosage} · {medication.frequencyLabel}
      </Text>

      {doses.map((dose) => (
        <View key={dose.scheduleTimeId} style={styles.doseRow}>
          <Text style={styles.doseTime}>{dose.timeOfDay}</Text>
          <TouchableOpacity
            style={dose.taken ? styles.takenPill : styles.markTakenPill}
            hitSlop={10}
            onPress={() => {
              setDoseTaken({
                variables: {
                  scheduleTimeId: dose.scheduleTimeId,
                  date,
                  taken: !dose.taken,
                },
              });
            }}
          >
            <Text style={dose.taken ? styles.takenText : styles.markTakenText}>
              {dose.taken ? 'Taken' : 'Mark Taken'}
            </Text>
          </TouchableOpacity>
        </View>
      ))}

      <View style={styles.cardFooter}>
        {medication.refillDate != null && (
          <Text style={styles.footerText}>
            Refill: {formatDate(medication.refillDate)}
          </Text>
        )}
        {medication.instructions && (
          <Text style={styles.footerInstructions}>
            {medication.instructions}
          </Text>
        )}
      </View>
    </View>
  );
}

export default function MedicationsScreen() {
  const { patientId } = useSession();
  const today = toISODateString(new Date());
  const { data, loading, error, refetch } = useQuery(MEDICATIONS_SCREEN_QUERY, {
    variables: { patientId: patientId ?? '', date: today },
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
        <LoadingView label="Loading medications…" />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ErrorView
          message="Couldn't load medications."
          onRetry={() => refetch()}
        />
      </SafeAreaView>
    );
  }

  const medications = data?.medicationsForDate ?? [];
  const totalDoses = medications.reduce((sum, m) => sum + m.doses.length, 0);
  const takenCount = medications.reduce(
    (sum, m) => sum + m.doses.filter((d) => d.taken).length,
    0,
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={medications}
        keyExtractor={(item) => item.medication.id}
        renderItem={({ item }) => <MedicationCard item={item} date={today} />}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#2f5865"
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <Text style={styles.title}>Medications</Text>
              <View>
                <Text style={styles.takenLabel}>Taken today</Text>
                <Text style={styles.takenCount}>
                  {takenCount}/{totalDoses}
                </Text>
              </View>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: totalDoses
                      ? `${(takenCount / totalDoses) * 100}%`
                      : '0%',
                  },
                ]}
              />
            </View>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f2ede4' },
  listContent: { padding: 16 },
  header: { marginBottom: 16 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  title: { fontSize: 24, fontWeight: '700' },
  takenLabel: { fontSize: 12, color: '#888', textAlign: 'right' },
  takenCount: {
    fontSize: 20,
    fontWeight: '700',
    color: '#2f7a5c',
    textAlign: 'right',
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#ddd',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: { height: 6, backgroundColor: '#2f7a5c' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  medName: { fontSize: 17, fontWeight: '700' },
  categoryPill: {
    backgroundColor: '#e8f1ee',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  categoryText: { fontSize: 11, color: '#2f7a5c', fontWeight: '600' },
  medSubtitle: { fontSize: 13, color: '#666', marginTop: 4, marginBottom: 12 },
  doseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  doseTime: { fontSize: 15, fontWeight: '600' },
  takenPill: {
    backgroundColor: '#e8f1ee',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  takenText: { color: '#2f7a5c', fontSize: 12, fontWeight: '600' },
  markTakenPill: {
    backgroundColor: '#f0f0f0',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  markTakenText: { color: '#888', fontSize: 12, fontWeight: '600' },
  cardFooter: {
    borderTopWidth: 1,
    borderTopColor: '#eee',
    marginTop: 4,
    paddingTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  footerText: { fontSize: 12, color: '#888' },
  footerInstructions: {
    fontSize: 12,
    color: '#888',
    fontStyle: 'italic',
    flexShrink: 1,
  },
});
