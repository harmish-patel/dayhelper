import { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';

import ErrorView from '../components/ErrorView';
import LoadingView from '../components/LoadingView';
import { useSession } from '../context/SessionContext';
import { useCareRoutines } from '../hooks/careRoutines/useCareRoutines';
import { useJournalRequests } from '../store/journalStore';
import type { TabName } from '../store/prefStore';
import { colors, fonts, radii } from '../ui';
import { formatTimeOfDay } from '../utils/date';
import { formatRoutineRepeat } from '../utils/repeat';
import CareRoutineSheet, { type EditableRoutine } from './CareRoutineSheet';

type Category = 'BREATHING' | 'MOBILITY' | 'SPEECH' | 'SELF_CARE';

// Each category's chip, as in the design: Breathing green, Speech orange, Mobility and Self-care
// grey.
const CATEGORY_CHIPS: Record<
  Category,
  { label: string; background: string; color: string }
> = {
  BREATHING: {
    label: 'Breathing',
    background: 'rgba(74, 155, 138, 0.12)',
    color: colors.accent,
  },
  MOBILITY: {
    label: 'Mobility',
    background: colors.muted,
    color: colors.mutedForeground,
  },
  SPEECH: {
    label: 'Speech',
    background: 'rgba(232, 168, 124, 0.2)',
    color: '#9A582C',
  },
  SELF_CARE: {
    label: 'Self-care',
    background: colors.muted,
    color: colors.mutedForeground,
  },
};

export default function TasksScreen() {
  const { patientId } = useSession();
  const navigation =
    useNavigation<BottomTabNavigationProp<Record<TabName, undefined>>>();
  const showJournalToday = useJournalRequests((s) => s.showToday);
  const { routines, loggedToday, scheduledToday, loading, error, refetch } =
    useCareRoutines(!patientId);
  const [refreshing, setRefreshing] = useState(false);
  // `key` changes on every open so the sheet's form starts fresh; `open` is false while the sheet
  // slides out, and it stays mounted until the next open.
  const [sheet, setSheet] = useState<{
    key: number;
    open: boolean;
    routine?: EditableRoutine;
  } | null>(null);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refetch();
    } catch {
      // The error view shows it; the spinner must still stop.
    } finally {
      setRefreshing(false);
    }
  }

  // Without a routine the sheet adds one; with one it edits it.
  function openSheet(routine?: EditableRoutine) {
    setSheet((prev) => ({ key: (prev?.key ?? 0) + 1, open: true, routine }));
  }
  function closeSheet() {
    setSheet((prev) => (prev ? { ...prev, open: false } : prev));
  }

  if (loading || !patientId) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <LoadingView label="Loading routines…" />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <ErrorView
          message="Couldn't load your routines."
          onRetry={() => refetch()}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        testID="routines-scroll"
        style={styles.screen}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <Text style={styles.title}>Care routines</Text>
        <Text style={styles.subtitle}>
          Manage exercises and recurring schedules prescribed by your care team
        </Text>
        <TouchableOpacity
          style={styles.addButton}
          accessibilityRole="button"
          onPress={() => openSheet()}
        >
          <Ionicons name="add" size={16} color={colors.primary} />
          <Text style={styles.addButtonText}>Add routine</Text>
        </TouchableOpacity>

        <View style={styles.banner}>
          <View style={styles.bannerIcon}>
            <Ionicons name="book-outline" size={16} color={colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.bannerTitle}>
              Daily check-offs & session notes live in Journal
            </Text>
            <View style={styles.bannerTag}>
              <Text style={styles.bannerTagText}>
                {loggedToday}/{scheduledToday} logged today
              </Text>
            </View>
            <Text style={styles.bannerBody}>
              Mark routines complete or skipped and record session notes for
              today or any past date from your daily timeline.
            </Text>
            <TouchableOpacity
              style={styles.bannerLink}
              onPress={() => {
                showJournalToday();
                navigation.navigate('Journal');
              }}
              accessibilityRole="button"
            >
              <Text style={styles.bannerLinkText}>Open Journal →</Text>
            </TouchableOpacity>
          </View>
        </View>

        {routines.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="clipboard-outline"
                size={24}
                color={colors.mutedForeground}
              />
            </View>
            <Text style={styles.emptyTitle}>
              No care routines scheduled yet
            </Text>
            <Text style={styles.emptyBody}>
              Create recurring breathing, mobility, speech, or comfort routines
              to check off from your daily Journal.
            </Text>
          </View>
        ) : null}

        {routines.map((routine) => {
          const chip = CATEGORY_CHIPS[routine.category];
          return (
            <View key={routine.id} style={styles.card}>
              <View style={styles.cardIcon}>
                <Ionicons
                  name="barbell-outline"
                  size={16}
                  color={colors.primary}
                />
              </View>
              <View style={styles.flex}>
                <View style={styles.chipRow}>
                  <Text style={styles.cardTitle}>{routine.title}</Text>
                  <View
                    testID={`category-chip-${routine.id}`}
                    style={[styles.chip, { backgroundColor: chip.background }]}
                  >
                    <Text style={[styles.chipText, { color: chip.color }]}>
                      {chip.label}
                    </Text>
                  </View>
                  {routine.scheduledToday ? (
                    <View
                      style={[
                        styles.chip,
                        { backgroundColor: 'rgba(74, 155, 138, 0.12)' },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: colors.accent }]}>
                        Scheduled today
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.timeLine}>
                  {formatTimeOfDay(routine.timeOfDay)}
                  {routine.durationMinutes != null
                    ? ` · ${routine.durationMinutes} min`
                    : ''}
                </Text>
                <View style={styles.repeatLine}>
                  <Ionicons name="repeat" size={14} color={colors.primary} />
                  <Text style={styles.repeatText}>
                    {formatRoutineRepeat(routine.repeat)}
                  </Text>
                </View>
                {routine.instructions ? (
                  <Text style={styles.instructions}>
                    {routine.instructions}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity
                style={styles.editButton}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${routine.title}`}
                hitSlop={8}
                onPress={() => openSheet(routine)}
              >
                <Ionicons
                  name="create-outline"
                  size={14}
                  color={colors.primary}
                />
                <Text style={styles.editButtonText}>Edit</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
      {sheet ? (
        <CareRoutineSheet
          key={sheet.key}
          visible={sheet.open}
          routine={sheet.routine}
          onClose={closeSheet}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
  flex: { flex: 1 },
  title: { fontFamily: fonts.serif, fontSize: 24, color: colors.foreground },
  subtitle: {
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: colors.mutedForeground,
    marginTop: 6,
    marginBottom: 20,
  },
  addButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderColor: `${colors.primary}4D`,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: -8,
    marginBottom: 16,
  },
  addButtonText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.primary,
  },
  banner: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: 'rgba(45, 90, 107, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.2)',
    borderRadius: radii.xl,
    padding: 14,
    marginBottom: 16,
  },
  bannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(45, 90, 107, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.foreground,
  },
  bannerTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(45, 90, 107, 0.1)',
    borderRadius: 12,
    paddingVertical: 2,
    paddingHorizontal: 8,
    marginTop: 6,
  },
  bannerTagText: {
    fontFamily: fonts.mono,
    fontSize: 11,
    color: colors.primary,
  },
  bannerBody: {
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: colors.mutedForeground,
    marginTop: 6,
  },
  bannerLink: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.25)',
    borderRadius: radii.lg,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginTop: 10,
  },
  bannerLinkText: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.primary,
  },
  card: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
  },
  cardIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(45, 90, 107, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  cardTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.foreground,
    flexShrink: 1,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  editButtonText: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.primary,
  },
  chip: { borderRadius: 12, paddingVertical: 2, paddingHorizontal: 8 },
  chipText: { fontFamily: fonts.mono, fontSize: 10 },
  timeLine: {
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.mutedForeground,
    marginTop: 6,
  },
  repeatLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  repeatText: { fontFamily: fonts.sans, fontSize: 12, color: colors.primary },
  instructions: {
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: colors.mutedForeground,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: radii.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.foreground,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.mutedForeground,
    textAlign: 'center',
    marginTop: 6,
  },
});
