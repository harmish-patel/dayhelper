import { useCallback, useRef, useState } from 'react';
import {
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
  useLargeText,
} from '../../shared/ui';
import type { ProfileData } from '../../shared/types';
import { calculateAge, formatDate } from '../../shared/utils/date';
import { useOnProfileScrollTop } from '../../shared/utils/profileScroll';
import LoadingView from '../../shared/components/LoadingView';
import ErrorView from '../../shared/components/ErrorView';
import YourDataRow from './YourDataRow';
import AboutRow from './AboutRow';
import PatientProfileSheet from './PatientProfileSheet';

type Patient = NonNullable<ProfileData['patient']>;
function drawProfileCard(
  patient: Patient,
  initials: string,
  onEdit: () => void,
  largeText: boolean,
) {
  const birthLine = patient.dateOfBirth
    ? `Born ${formatDate(patient.dateOfBirth)} · ${calculateAge(patient.dateOfBirth)} years old`
    : null;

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
          {birthLine && <Text style={styles.meta}>{birthLine}</Text>}
        </View>
      </View>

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
    </View>
  );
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

  const { patient } = data;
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
        {drawProfileCard(patient, initials, openEdit, largeText)}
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
});
