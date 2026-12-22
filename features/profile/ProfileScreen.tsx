import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCanLoadProfile } from './hooks/useCanLoadProfile';
import { useProfile } from './hooks/useProfile';
import { getInitials } from './initials';
import {
  AvatarBadge,
  colors,
  fonts,
  HEADING_MAX_SCALE,
  labelText,
  useLargeText,
} from '../../shared/ui';
import type { ProfileData } from '../../shared/types';
import { calculateAge, formatDate } from '../../shared/utils/date';
import { useOnProfileScrollTop } from '../../shared/utils/profileScroll';
import LoadingView from '../../shared/components/LoadingView';
import ErrorView from '../../shared/components/ErrorView';
import YourDataRow from './YourDataRow';
import AboutRow from './AboutRow';
import MedicalNotice from '../../shared/components/MedicalNotice';
import PatientProfileSheet from './PatientProfileSheet';
import { RELATION_LABELS } from './relations';

type Patient = NonNullable<ProfileData['patient']>;
type UpcomingVisit = ProfileData['upcomingAppointments'][number];

// The next visit is the first of the upcoming visits: the data layer picks and orders them, the
// same call that fills the Appointments list.
function getNextVisitLabel(visits: UpcomingVisit[]): string | null {
  return visits[0] ? formatDate(visits[0].date) : null;
}

// The condition chip: the condition, then "Diagnostic evaluation" while it is being evaluated or
// the diagnosis month when one is set. The phone app records no condition, so the chip can be
// empty (then it is not shown).
function diagnosisChipText(patient: Patient): string {
  const diagnosis = patient.underEvaluation
    ? 'Diagnostic evaluation'
    : patient.diagnosisYearMonth
      ? `Diagnosed ${formatDate(`${patient.diagnosisYearMonth}-01`, {
          month: 'short',
          year: 'numeric',
        })}`
      : null;
  return [patient.condition, diagnosis].filter(Boolean).join(' · ');
}

function carePartnerChipText(patient: Patient): string | null {
  if (!patient.carePartnerName) return null;
  const relation = patient.carePartnerRelation
    ? ` (${RELATION_LABELS[patient.carePartnerRelation]})`
    : '';
  return `Care partner: ${patient.carePartnerName}${relation}`;
}

function drawProfileCard(
  patient: Patient,
  initials: string,
  nextVisitLabel: string | null,
  onEdit: () => void,
  largeText: boolean,
) {
  const birthLine = patient.dateOfBirth
    ? `Born ${formatDate(patient.dateOfBirth)} · ${calculateAge(patient.dateOfBirth)} years old`
    : 'Primary patient care profile';
  const partnerText = carePartnerChipText(patient);
  const diagnosisText = diagnosisChipText(patient);

  return (
    <View style={styles.card}>
      <View style={styles.identityRow}>
        <AvatarBadge
          initials={initials}
          uri={patient.avatarUrl}
          style={styles.avatarLarge}
          textStyle={styles.avatarInitials}
        />
        <View style={styles.identityText}>
          <Text
            maxFontSizeMultiplier={HEADING_MAX_SCALE}
            style={styles.name}
            numberOfLines={largeText ? undefined : 2}
            ellipsizeMode="tail"
          >
            {patient.name}
          </Text>
          <Text style={styles.meta}>{birthLine}</Text>
        </View>
      </View>

      {diagnosisText !== '' && (
        <View testID="condition-pill" style={styles.conditionPill}>
          <Ionicons name="pulse-outline" size={14} color="#2f5865" />
          <Text style={styles.conditionText}>{diagnosisText}</Text>
        </View>
      )}

      <Touchable
        style={styles.editButton}
        onPress={onEdit}
        accessibilityRole="button"
      >
        <Ionicons
          name="create-outline"
          size={14}
          color={colors.mutedForeground}
        />
        <Text style={styles.editButtonText}>Edit profile</Text>
      </Touchable>

      {partnerText && (
        <View style={styles.partnerPill}>
          <Ionicons name="people-outline" size={14} color={colors.accent} />
          <Text style={styles.partnerText}>{partnerText}</Text>
        </View>
      )}

      {/* At large text the two columns go one under the other, so neither is squeezed. */}
      <View style={[styles.infoRow, largeText && styles.stacked]}>
        <View style={largeText ? undefined : styles.infoCol}>
          <Text style={styles.infoLabel}>PHYSICIAN</Text>
          <Text style={styles.infoValue}>
            {patient.physicianName ?? 'Not added yet'}
          </Text>
        </View>
        <View style={largeText ? undefined : styles.infoCol}>
          <Text style={styles.infoLabel}>CENTER</Text>
          <Text style={styles.infoValue}>
            {patient.careCenterName ?? 'Not added yet'}
          </Text>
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

function drawContactCard(patient: Patient, onEdit: () => void) {
  if (!patient.physicianName && !patient.careCenterName) {
    return (
      <View style={[styles.card, styles.contactCard, styles.contactEmpty]}>
        <View style={[styles.contactInfo, styles.contactInfoShrink]}>
          <View style={styles.contactIcon}>
            <Ionicons name="medkit-outline" size={18} color={colors.primary} />
          </View>
          <View style={styles.contactText}>
            <Text style={styles.contactName}>
              Add your clinic or neurologist
            </Text>
            <Text style={styles.contactCenter}>
              Keep your clinic&apos;s phone number and your clinician&apos;s
              name one tap away
            </Text>
          </View>
        </View>
        <Touchable
          style={styles.callButton}
          onPress={onEdit}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={14} color={colors.primary} />
          <Text maxFontSizeMultiplier={1.3} style={styles.callButtonText}>
            Add care team
          </Text>
        </Touchable>
      </View>
    );
  }

  const phone = patient.physicianPhone;
  return (
    <View style={[styles.card, styles.contactCard]}>
      <View style={[styles.contactInfo, styles.contactInfoShrink]}>
        <View style={styles.contactIcon}>
          <Ionicons name="medkit-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.contactText}>
          <Text style={styles.contactName}>
            {patient.physicianName ?? patient.careCenterName}
          </Text>
          {patient.physicianName && patient.careCenterName && (
            <Text style={styles.contactCenter}>{patient.careCenterName}</Text>
          )}
        </View>
      </View>

      {phone ? (
        <Touchable
          style={styles.callButton}
          onPress={() => void call(phone)}
          accessibilityRole="button"
        >
          <Ionicons name="call-outline" size={14} color={colors.primary} />
          <Text style={styles.callButtonText}>{phone}</Text>
        </Touchable>
      ) : (
        <Touchable
          style={styles.callButton}
          onPress={onEdit}
          accessibilityRole="button"
        >
          <Text style={styles.callButtonText}>Add clinic phone</Text>
        </Touchable>
      )}
    </View>
  );
}

// A device that cannot place calls (an iPad, a phone with no dialer) cannot open a tel: link:
// say so instead of doing nothing.
const CALL_UNAVAILABLE = "Calling isn't available on this device";
async function call(phone: string): Promise<void> {
  const url = `tel:${phone.replace(/[^\d+]/g, '')}`;
  if (Platform.OS === 'ios') {
    // canOpenURL('tel:') is false where there is no Phone app, including an iPad running the app
    // in "Designed for iPhone" mode (Platform.isPad is false there). It needs 'tel' in
    // LSApplicationQueriesSchemes (app.config.js). Checking first means a later openURL failure
    // is only the person tapping Cancel on iOS's Call prompt, which stays silent.
    let canCall = false;
    try {
      canCall = await Linking.canOpenURL(url);
    } catch {
      canCall = false;
    }
    if (!canCall) {
      Alert.alert(CALL_UNAVAILABLE);
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      // Cancel on the Call prompt: say nothing.
    }
    return;
  }
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(CALL_UNAVAILABLE);
  }
}

export default function ProfileScreen() {
  const canLoad = useCanLoadProfile();
  const largeText = useLargeText();
  const { data, loading, error, refetch } = useProfile(!canLoad);
  const [refreshing, setRefreshing] = useState(false);
  // The header avatar scrolls the screen back to the top.
  const scrollRef = useRef<ScrollView>(null);
  useOnProfileScrollTop(
    useCallback(
      () => scrollRef.current?.scrollTo({ y: 0, animated: true }),
      [],
    ),
  );
  const [editOpen, setEditOpen] = useState(false);
  const [editKey, setEditKey] = useState(0);

  async function handleRefresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  const initials = getInitials(data?.patient?.name ?? '');

  if (loading || !canLoad) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <LoadingView label="Loading profile…" />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <ErrorView
          message="Couldn't load your profile."
          onRetry={() => refetch()}
        />
      </SafeAreaView>
    );
  }
  if (!data?.patient) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <ErrorView message="No profile found." />
      </SafeAreaView>
    );
  }

  const { patient, upcomingAppointments } = data;
  const nextVisitLabel = getNextVisitLabel(upcomingAppointments);
  // A fresh key on every open, so the sheet starts from the saved values.
  function openEdit() {
    setEditKey((k) => k + 1);
    setEditOpen(true);
  }

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#2f5865"
          />
        }
      >
        {drawProfileCard(
          patient,
          initials,
          nextVisitLabel,
          openEdit,
          largeText,
        )}
        {drawContactCard(patient, openEdit)}
        <YourDataRow />
        <AboutRow />
      </ScrollView>
      <PatientProfileSheet
        key={`edit-${editKey}`}
        visible={editOpen}
        patient={patient}
        onClose={() => setEditOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16 },
  avatarInitials: { color: '#fff', fontWeight: '700', fontSize: 14 },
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
  name: { fontFamily: fonts.serif, fontSize: 20 },
  meta: { fontSize: 14, color: colors.mutedForeground, marginTop: 2 },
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
  conditionText: {
    flexShrink: 1,
    fontSize: 14,
    color: '#2f5865',
    fontWeight: '600',
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    minHeight: 44,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginTop: 8,
  },
  editButtonText: {
    flexShrink: 1,
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  partnerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.accentTint,
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginTop: 8,
  },
  partnerText: {
    flexShrink: 1,
    fontSize: 14,
    color: colors.accent,
    fontWeight: '600',
  },
  infoRow: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 12 },
  infoCol: { flex: 1 },
  stacked: { flexDirection: 'column' },
  infoLabel: { ...labelText, fontSize: 14 },
  infoValue: { fontSize: 14, fontWeight: '600', marginTop: 2 },

  contactCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  contactEmpty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  contactText: { flexShrink: 1 },
  contactInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contactInfoShrink: { flexShrink: 1 },
  contactIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e8f1ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactName: { fontSize: 14, fontWeight: '700' },
  contactCenter: { fontSize: 14, color: colors.mutedForeground, marginTop: 2 },
  callButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    minHeight: 44,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  callButtonText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
});
