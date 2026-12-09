import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MedicationsTab_ListQuery } from '../../gql/graphql';
import {
  SHOW_MEDICATION_CATEGORY,
  SHOW_MEDICATION_DOSE,
} from '../../shared/featureFlags';
import { enteredPrescriber, enteredSchedule } from './hooks/medicationForm';
import { useMedications } from './hooks/useMedications';
import { useMedicationsForDay } from './hooks/useMedicationsForDay';
import { useCanLoadMedications } from './hooks/useCanLoadMedications';
import { useJournalRequests } from '../journal/journalStore';
import { useJumpTo } from '../../shared/navigation/useJumpTo';
import {
  formatDate,
  formatTimeOfDay,
  toISODateString,
} from '../../shared/utils/date';
import {
  PrimaryAddButton,
  colors,
  fonts,
  labelText,
  radii,
  useLargeText,
} from '../../shared/ui';
import MedicationSheet from './MedicationSheet';
import LoadingView from '../../shared/components/LoadingView';
import ErrorView from '../../shared/components/ErrorView';
import MedicalNotice from '../../shared/components/MedicalNotice';

type Medication = MedicationsTab_ListQuery['medications'][number];

// The category colours of the design (make-v2 MedicationsView).
const CATEGORY_COLORS: Record<Medication['category'], string> = {
  DISEASE_MODIFYING: '#2D5A6B',
  SYMPTOM_MANAGEMENT: '#4A9B8A',
  SLEEP: '#7EB8A8',
  OTHER: colors.mutedForeground,
};

function MedicationCard({
  medication,
  today,
  onEdit,
}: {
  medication: Medication;
  today: string;
  onEdit: () => void;
}) {
  // A category this app version does not know falls back to the OTHER colour.
  const color = SHOW_MEDICATION_CATEGORY
    ? (CATEGORY_COLORS[medication.category] ?? CATEGORY_COLORS.OTHER)
    : colors.primary;
  // Only what the person entered: the dose and category are hidden by build flags, and a schedule
  // or prescriber that is a stored placeholder is not text they wrote (issue #142).
  const subtitle = [
    SHOW_MEDICATION_DOSE ? medication.dosage : null,
    enteredSchedule(medication.frequencyLabel),
  ]
    .filter((part) => part !== null && part !== '')
    .join(' · ');
  const prescriber = enteredPrescriber(medication.prescriber);
  // At large text the icon, the text and the Edit button stack, so the text has the card's full width and
  // a word such as "infusion" is not broken by a column the icon narrowed (issue #138, QA round 1).
  const largeText = useLargeText();

  return (
    <View style={styles.card}>
      <View style={[styles.cardHeader, largeText && styles.cardHeaderStacked]}>
        <View style={[styles.pillIcon, { backgroundColor: `${color}18` }]}>
          <MaterialCommunityIcons
            testID="medication-pill-icon"
            name="pill"
            size={18}
            color={color}
          />
        </View>
        <View
          style={
            largeText ? styles.cardTitleBlockStacked : styles.cardTitleBlock
          }
        >
          <View style={styles.nameRow}>
            <Text maxFontSizeMultiplier={1.5} style={styles.medName}>
              {medication.name}
            </Text>
            {medication.startDate > today ? (
              <View style={styles.startsTag}>
                <Text style={styles.startsTagText}>
                  Starts{' '}
                  {formatDate(medication.startDate, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </Text>
              </View>
            ) : null}
          </View>
          {subtitle ? <Text style={styles.medSubtitle}>{subtitle}</Text> : null}
        </View>
        <Touchable
          style={styles.editButton}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${medication.name}`}
          onPress={onEdit}
        >
          <Ionicons name="create-outline" size={14} color={colors.primary} />
          <Text maxFontSizeMultiplier={1.3} style={styles.editButtonText}>
            Edit
          </Text>
        </Touchable>
      </View>

      <Text style={styles.sectionLabel}>Scheduled times</Text>
      <View style={styles.chips}>
        {medication.scheduleTimes.map((time) => (
          <View key={time} style={styles.timeChip}>
            <Ionicons name="time-outline" size={14} color={colors.primary} />
            <Text style={styles.timeChipText}>{formatTimeOfDay(time)}</Text>
          </View>
        ))}
      </View>

      {medication.instructions ? (
        <View testID="instructions-box" style={styles.instructionsBox}>
          <Text style={styles.instructionsText}>{medication.instructions}</Text>
        </View>
      ) : null}

      {medication.refillDate != null || prescriber !== null ? (
        <View style={styles.cardFooter}>
          {medication.refillDate != null ? (
            <Text style={styles.footerText}>
              Refill:{' '}
              {formatDate(medication.refillDate, {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </Text>
          ) : null}
          {prescriber !== null ? (
            <Text style={styles.footerText}>Prescriber: {prescriber}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function JournalBanner({
  counts,
  onOpenJournal,
}: {
  counts: { taken: number; total: number } | undefined;
  onOpenJournal: () => void;
}) {
  return (
    <View style={styles.banner}>
      <View style={styles.bannerTop}>
        <View style={styles.bannerIcon}>
          <Ionicons name="book-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.bannerText}>
          <Text style={styles.bannerTitle}>
            Ticking off your medicines lives in Journal
          </Text>
          {counts && counts.total > 0 ? (
            <View style={styles.bannerTag}>
              <Text style={styles.bannerTagText}>
                {counts.taken}/{counts.total} logged today
              </Text>
            </View>
          ) : null}
          <Text style={styles.bannerBody}>
            Tick off the medicines you took, or add a note, for today or any
            past date from your daily timeline.
          </Text>
        </View>
      </View>
      <Touchable
        style={styles.openJournal}
        accessibilityRole="button"
        onPress={onOpenJournal}
      >
        <Text style={styles.openJournalText}>Open Journal →</Text>
      </Touchable>
    </View>
  );
}

export default function MedicationsScreen() {
  const canLoad = useCanLoadMedications();
  const jumpTo = useJumpTo('Medications');
  const showJournalToday = useJournalRequests((s) => s.showToday);
  // The same local date the Journal opens on, so the banner and the Journal read one cache entry.
  const today = toISODateString(new Date());
  const { medications, loading, error, refetch } = useMedications(
    today,
    !canLoad,
  );
  const { counts, refetch: refetchDoses } = useMedicationsForDay(
    today,
    !canLoad,
  );
  const [refreshing, setRefreshing] = useState(false);
  // `key` changes on every open so the sheet's form starts fresh; `open` is false while the sheet
  // slides out, and it stays mounted until the next open.
  const [sheet, setSheet] = useState<{
    key: number;
    open: boolean;
    medication?: Medication;
  } | null>(null);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      // allSettled: a failed request must not leave the spinner running.
      await Promise.allSettled([refetch(), refetchDoses()]);
    } finally {
      setRefreshing(false);
    }
  }

  // Without a medication the sheet adds one; with one it edits it.
  function openSheet(medication?: Medication) {
    setSheet((prev) => ({ key: (prev?.key ?? 0) + 1, open: true, medication }));
  }
  const closeSheet = () =>
    setSheet((prev) => (prev ? { ...prev, open: false } : prev));

  function openJournal() {
    showJournalToday();
    jumpTo('Journal');
  }

  if (loading || !canLoad) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <LoadingView label="Loading medications…" />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <ErrorView
          message="Couldn't load medications."
          onRetry={() => refetch()}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
      <FlatList
        testID="medications-list"
        data={medications}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <MedicationCard
            medication={item}
            today={today}
            onEdit={() => openSheet(item)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.card}>
            <Text style={styles.emptyTitle}>No medicines yet</Text>
            <Text style={styles.emptyText}>
              Add the medicines you take to tick them off in your Journal.
            </Text>
            <PrimaryAddButton
              label="Add first medication"
              onPress={() => openSheet()}
            />
          </View>
        }
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Text maxFontSizeMultiplier={1.6} style={styles.title}>
              Medications
            </Text>
            <Text style={styles.subtitle}>The medicines you take</Text>
            <PrimaryAddButton
              label="Add medication"
              onPress={() => openSheet()}
            />
            <JournalBanner counts={counts} onOpenJournal={openJournal} />
            <MedicalNotice />
          </View>
        }
      />
      {sheet ? (
        <MedicationSheet
          key={sheet.key}
          visible={sheet.open}
          medication={sheet.medication}
          onClose={closeSheet}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    flexShrink: 0,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  editButtonText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
  },
  emptyTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.foreground,
  },
  emptyText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.mutedForeground,
  },
  screen: { flex: 1, backgroundColor: colors.background },
  listContent: { padding: 16 },
  header: { marginBottom: 4 },
  title: {
    fontFamily: fonts.serif,
    fontSize: 20,
    color: colors.foreground,
  },
  subtitle: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 2,
    marginBottom: 12,
  },
  banner: {
    backgroundColor: `${colors.primary}0D`,
    borderColor: `${colors.primary}99`,
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 16,
    marginBottom: 12,
    gap: 12,
  },
  bannerTop: { flexDirection: 'row', gap: 14 },
  bannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${colors.primary}1A`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: { flex: 1, gap: 6 },
  bannerTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.foreground,
  },
  bannerTag: {
    alignSelf: 'flex-start',
    backgroundColor: `${colors.primary}1A`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  bannerTagText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
  },
  bannerBody: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 18,
    color: colors.mutedForeground,
  },
  openJournal: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
    borderColor: `${colors.primary}99`,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  openJournalText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 16,
    marginBottom: 12,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  pillIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleBlock: { flex: 1 },
  cardHeaderStacked: { flexDirection: 'column' },
  cardTitleBlockStacked: { alignSelf: 'stretch' },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  startsTag: {
    backgroundColor: `${colors.primary}1A`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  startsTagText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
  },
  medName: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.foreground,
  },
  medSubtitle: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  sectionLabel: { ...labelText, marginBottom: -6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: `${colors.muted}73`,
    borderColor: `${colors.border}`,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  timeChipText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.foreground,
  },
  instructionsBox: {
    backgroundColor: `${colors.muted}4D`,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  instructionsText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: 12,
    rowGap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  footerText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
});
