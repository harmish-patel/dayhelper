import { useCallback, useLayoutEffect, useState } from 'react';
import {
  Alert,
  Dimensions,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { LineChart } from 'react-native-gifted-charts';
import { useQuery } from '@apollo/client/react';

import { useSession } from '../context/SessionContext';
import { graphql } from '../gql';
import type { ProfileScreenQuery } from '../gql/graphql';
import { calculateAge, formatDate, formatShortMonthYear } from '../utils/date';
import LoadingView from '../components/LoadingView';
import ErrorView from '../components/ErrorView';

const LOAD_PROFILE_QUERY = graphql(`
  query ProfileScreen($userId: ID!, $patientId: ID!) {
    patient(userId: $userId) {
      id
      name
      avatarUrl
      dateOfBirth
      condition
      diagnosedDate
      physicianName
      careCenterName
      physicianPhone
    }
    functionalAssessments(patientId: $patientId) {
      assessmentDate
      bulbar
      fineMotor
      grossMotor
      respiratory
      total
    }
    appointments(patientId: $patientId) {
      title
      scheduledAt
    }
  }
`);

type Patient = NonNullable<ProfileScreenQuery['patient']>;
type Assessment = ProfileScreenQuery['functionalAssessments'][number];
type Appointment = ProfileScreenQuery['appointments'][number];

// "Margaret Chen" -> "MC"; single-word names fall back to its first two letters.
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Average points/month between the earliest and latest assessment. `functionalAssessments`
// is guaranteed ordered by assessmentDate ASC by profile-service's own query (see
// `listFunctionalAssessments`'s `ORDER BY assessment_date ASC`), so first/last here really are
// the oldest/newest. Returns null with fewer than 2 points — there's no rate of change yet.
function computeTrendPerMonth(assessments: Assessment[]): number | null {
  if (assessments.length < 2) return null;
  const first = assessments[0];
  const last = assessments[assessments.length - 1];
  const msElapsed =
    new Date(last.assessmentDate).getTime() -
    new Date(first.assessmentDate).getTime();
  const monthsElapsed = msElapsed / (1000 * 60 * 60 * 24 * 30.44);
  if (monthsElapsed <= 0) return null;
  return (last.total - first.total) / monthsElapsed;
}

// The earliest still-upcoming appointment, per the `.bru` collection's documented rule:
// "there's no dedicated 'next appointment' field — it's always derived client-side from the
// full appointments list."
function getNextVisitLabel(appointments: Appointment[]): string | null {
  const now = Date.now();
  const upcoming = appointments
    .filter((a) => new Date(a.scheduledAt).getTime() > now)
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
  return upcoming[0] ? formatDate(upcoming[0].scheduledAt) : null;
}

function drawProfileCard(
  patient: Patient,
  initials: string,
  nextVisitLabel: string | null,
) {
  const age = calculateAge(patient.dateOfBirth);
  const diagnosedLabel = formatDate(patient.diagnosedDate, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <View style={styles.card}>
      <View style={styles.identityRow}>
        <View style={styles.avatarLarge}>
          <Text style={styles.avatarInitials}>{initials}</Text>
        </View>
        <View style={styles.identityText}>
          <Text style={styles.name}>{patient.name}</Text>
          <Text style={styles.meta}>
            Born {formatDate(patient.dateOfBirth)} · {age} years old
          </Text>
        </View>
      </View>

      <View style={styles.conditionPill}>
        <Ionicons name="pulse-outline" size={14} color="#2f5865" />
        <Text style={styles.conditionText}>
          {patient.condition} · Diagnosed {diagnosedLabel}
        </Text>
      </View>

      <View style={styles.infoRow}>
        <View style={styles.infoCol}>
          <Text style={styles.infoLabel}>PHYSICIAN</Text>
          <Text style={styles.infoValue}>{patient.physicianName}</Text>
        </View>
        <View style={styles.infoCol}>
          <Text style={styles.infoLabel}>CENTER</Text>
          <Text style={styles.infoValue}>{patient.careCenterName}</Text>
        </View>
      </View>

      <View>
        <Text style={styles.infoLabel}>NEXT VISIT</Text>
        <Text style={styles.infoValue}>
          {nextVisitLabel ?? 'None scheduled'}
        </Text>
      </View>
    </View>
  );
}

function drawChartCard(
  assessments: Assessment[],
  trendPerMonth: number | null,
) {
  const chartWidth = Dimensions.get('window').width - 64; // screen padding + card padding, both sides
  const yAxisLabelWidth = 32;

  const scoreData = assessments.map((a) => ({
    value: a.total,
    label: formatShortMonthYear(a.assessmentDate),
  }));
  const latestScore = assessments[assessments.length - 1]?.total ?? 0;

  // gifted-charts renders the y-axis label column *outside* the `width` prop, so the
  // plot area passed as `width` must already have that column's space carved out.
  const plotAreaWidth = chartWidth - yAxisLabelWidth;
  const initialSpacing = 20;
  const rightLabelReserve = 24; // room for the last point's label so it doesn't overflow the card
  const spacing =
    scoreData.length > 1
      ? (plotAreaWidth - initialSpacing - rightLabelReserve) /
        (scoreData.length - 1)
      : plotAreaWidth;

  return (
    <View style={styles.card}>
      <View style={styles.chartHeaderRow}>
        <Text style={styles.cardTitle}>ALS Functional Rating Scale</Text>
        {trendPerMonth !== null && (
          <View style={styles.trendPill}>
            <Ionicons
              name={
                trendPerMonth < 0
                  ? 'trending-down-outline'
                  : 'trending-up-outline'
              }
              size={12}
              color={trendPerMonth < 0 ? '#c0392b' : '#2f7a5c'}
            />
            <Text
              style={[
                styles.trendText,
                trendPerMonth >= 0 && { color: '#2f7a5c' },
              ]}
            >
              {trendPerMonth >= 0 ? '+' : ''}
              {trendPerMonth.toFixed(1)}/mo avg
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.chartSubtitle}>
        18-month trajectory — current score:{' '}
        <Text style={styles.chartSubtitleBold}>{latestScore}/48</Text>
      </Text>

      <LineChart
        data={scoreData}
        width={plotAreaWidth}
        height={140}
        maxValue={48}
        noOfSections={4}
        spacing={spacing}
        initialSpacing={initialSpacing}
        endSpacing={0}
        disableScroll
        yAxisLabelWidth={yAxisLabelWidth}
        color="#2f5865"
        thickness={2}
        dataPointsColor="#2f5865"
        yAxisColor="#ddd"
        xAxisColor="#ddd"
        rulesType="solid"
        rulesColor="#eee"
        yAxisTextStyle={styles.axisText}
        xAxisLabelTextStyle={styles.axisText}
        showReferenceLine1
        referenceLine1Position={24}
        referenceLine1Config={{
          color: '#c0392b',
          type: 'dashed',
          dashWidth: 4,
          dashGap: 4,
          thickness: 1,
        }}
      />

      <Text style={styles.chartCaption}>
        Dashed line = moderate-severe threshold (24)
      </Text>
    </View>
  );
}

function drawFunctionCard(latest: Assessment) {
  const domains: { label: string; value: number; color: string }[] = [
    { label: 'BULBAR', value: latest.bulbar, color: '#2f5865' },
    { label: 'FINE MOTOR', value: latest.fineMotor, color: '#3f8f7c' },
    { label: 'GROSS MOTOR', value: latest.grossMotor, color: '#7fc9a0' },
    { label: 'RESPIRATORY', value: latest.respiratory, color: '#e0925a' },
  ];

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Function by Domain</Text>

      {domains.map((domain, index) => (
        <View
          key={domain.label}
          style={[
            styles.domainRow,
            index === domains.length - 1 && { marginBottom: 0 },
          ]}
        >
          <View style={styles.domainLabelRow}>
            <Text style={styles.domainLabel}>{domain.label}</Text>
            <Text style={styles.domainValue}>{domain.value}/12</Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${(domain.value / 12) * 100}%`,
                  backgroundColor: domain.color,
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

function drawContactCard(patient: Patient) {
  const dialablePhone = patient.physicianPhone.replace(/[^\d+]/g, '');

  return (
    <View style={[styles.card, styles.contactCard]}>
      <View style={styles.contactInfo}>
        <View style={styles.contactIcon}>
          <Ionicons name="medkit-outline" size={18} color="#2f5865" />
        </View>
        <View>
          <Text style={styles.contactName}>{patient.physicianName}</Text>
          <Text style={styles.contactCenter}>{patient.careCenterName}</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.callButton}
        onPress={() => Linking.openURL(`tel:${dialablePhone}`)}
      >
        <Ionicons name="call-outline" size={14} color="#2f5865" />
        <Text style={styles.callButtonText}>{patient.physicianPhone}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function ProfileScreen({
  navigation,
}: BottomTabScreenProps<any>) {
  const { user, patientId, logout } = useSession();
  const { data, loading, error, refetch } = useQuery(LOAD_PROFILE_QUERY, {
    variables: { userId: user?.id ?? '', patientId: patientId ?? '' },
    skip: !user?.id || !patientId,
  });
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  const initials = getInitials(data?.patient?.name ?? '');

  const confirmLogout = useCallback(() => {
    Alert.alert('Log out?', 'You will need to sign in again to continue.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => logout() },
    ]);
  }, [logout]);

  // `initials` is in the dependency array (not just `navigation`) deliberately: `data` starts
  // undefined while the query is loading, so the header must re-render once the real name
  // arrives, not just once at mount with a stale empty closure. `confirmLogout` is stabilized
  // via useCallback above so it can honestly sit in this array too, without re-registering
  // the header on every render.
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity onPress={confirmLogout} style={styles.avatarButton}>
          <Text style={styles.avatarInitials}>{initials}</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, initials, confirmLogout]);

  if (loading || !patientId) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <LoadingView label="Loading profile…" />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ErrorView
          message="Couldn't load your profile."
          onRetry={() => refetch()}
        />
      </SafeAreaView>
    );
  }
  if (!data?.patient) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ErrorView message="No profile found." />
      </SafeAreaView>
    );
  }

  const { patient, functionalAssessments, appointments } = data;
  const latestAssessment =
    functionalAssessments[functionalAssessments.length - 1];
  const trendPerMonth = computeTrendPerMonth(functionalAssessments);
  const nextVisitLabel = getNextVisitLabel(appointments);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#2f5865"
          />
        }
      >
        {drawProfileCard(patient, initials, nextVisitLabel)}
        {functionalAssessments.length > 0 &&
          drawChartCard(functionalAssessments, trendPerMonth)}
        {latestAssessment && drawFunctionCard(latestAssessment)}
        {drawContactCard(patient)}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f2ede4' },
  content: { padding: 16 },
  avatarButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2f5865',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  avatarInitials: { color: '#fff', fontWeight: '700', fontSize: 13 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarLarge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2f5865',
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: { flex: 1 },
  name: { fontSize: 20, fontWeight: '700' },
  meta: { fontSize: 13, color: '#666', marginTop: 2 },
  conditionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#e8f1ee',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginTop: 12,
  },
  conditionText: { fontSize: 12, color: '#2f5865', fontWeight: '600' },
  infoRow: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 12 },
  infoCol: { flex: 1 },
  infoLabel: {
    fontSize: 10,
    color: '#999',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  infoValue: { fontSize: 14, fontWeight: '600', marginTop: 2 },

  //chart card
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  trendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  trendText: { fontSize: 12, fontWeight: '700', color: '#c0392b' },
  chartSubtitle: { fontSize: 13, color: '#666', marginBottom: 12 },
  chartSubtitleBold: { fontWeight: '700', color: '#333' },
  chartCaption: { fontSize: 11, color: '#999', marginTop: 8 },
  axisText: { fontSize: 10, color: '#999' },

  //function card
  cardTitle: { fontSize: 17, fontWeight: '700', marginBottom: 16 },
  domainRow: { marginBottom: 14 },
  domainLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  domainLabel: {
    fontSize: 12,
    color: '#666',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  domainValue: { fontSize: 13, fontWeight: '700' },
  progressTrack: {
    height: 6,
    backgroundColor: '#ddd',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: { height: 6 },

  //physician card
  contactCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  contactInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contactIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e8f1ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactName: { fontSize: 14, fontWeight: '700' },
  contactCenter: { fontSize: 12, color: '#666', marginTop: 2 },
  callButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  callButtonText: { fontSize: 13, fontWeight: '600', color: '#2f5865' },
});
