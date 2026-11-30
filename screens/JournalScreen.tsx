import { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import {
  formatDate,
  formatTimeOfDay,
  startOfWeek,
  toISODateString,
} from '../utils/date';
import { useSession } from '../context/SessionContext';
import { useJournalRequests } from '../store/journalStore';
import {
  useJournalDay,
  useJournalWeekStrip,
  useSaveJournalEntry,
} from '../hooks/journal/useJournal';
import { useSetDoseTaken } from '../hooks/medications/useSetDoseTaken';
import DoseChip, { type DoseChipState } from '../components/DoseChip';
import { colors, fonts } from '../ui';
import LoadingView from '../components/LoadingView';
import ErrorView from '../components/ErrorView';

const FEELINGS: { value: 'GOOD' | 'MODERATE' | 'DIFFICULT'; label: string }[] =
  [
    { value: 'GOOD', label: 'Good' },
    { value: 'MODERATE', label: 'Moderate' },
    { value: 'DIFFICULT', label: 'Difficult' },
  ];

// For step 2 above: map each OverallFeeling value to its strip-dot color.
export const FEELING_COLORS: Record<'GOOD' | 'MODERATE' | 'DIFFICULT', string> =
  {
    GOOD: '#2f7a5c',
    MODERATE: '#e0925a',
    DIFFICULT: '#c0392b',
  };

function addDays(base: Date, offset: number): Date {
  const result = new Date(base);
  result.setDate(result.getDate() + offset);
  return result;
}

// The dose that applied on the day, from that day's stored rows (a past day shows the dose it had
// then, not the medication's current one). A dose change starts on a new day, so every row of a
// day carries the same dosage; a medication is listed only when it has at least one row.
function dosageOnDay(doses: readonly { dosage: string }[]): string {
  return doses[0]?.dosage ?? '';
}

type JournalEntryLike =
  | {
      overallFeeling: 'GOOD' | 'MODERATE' | 'DIFFICULT';
      notes: string | null;
    }
  | null
  | undefined;

// Rendered with `key={toISODateString(selectedDate)}` by the parent so React remounts (and
// re-initializes state) whenever the selected day changes, instead of syncing local state from
// `journalEntry` via an effect — this component only ever mounts once `dayView` has already
// resolved for that day (JournalScreen shows a loading state until then), so the initial state
// here is never stale.
function JournalEntryForm({
  journalEntry,
  onSave,
}: {
  journalEntry: JournalEntryLike;
  onSave: (feeling: 'GOOD' | 'MODERATE' | 'DIFFICULT', notes: string) => void;
}) {
  const [feeling, setFeeling] = useState<
    'GOOD' | 'MODERATE' | 'DIFFICULT' | null
  >(journalEntry?.overallFeeling ?? null);
  const [notes, setNotes] = useState(journalEntry?.notes ?? '');

  return (
    <View style={styles.card}>
      <View style={styles.journalHeaderRow}>
        <Text style={styles.heading}>How was today?</Text>
        <Text style={styles.voiceNote}>🎤 Voice note</Text>
      </View>

      <Text style={styles.label}>OVERALL FEELING</Text>
      <View style={styles.feelingRow}>
        {FEELINGS.map((option) => {
          const isSelected = feeling === option.value;
          return (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.feelingButton,
                isSelected && styles.feelingButtonSelected,
              ]}
              onPress={() => setFeeling(option.value)}
            >
              <Text
                style={[
                  styles.feelingText,
                  isSelected && styles.feelingTextSelected,
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TextInput
        style={styles.notesInput}
        multiline
        placeholder="How did your body feel? Any notable symptoms, wins, or observations..."
        value={notes}
        onChangeText={setNotes}
      />

      <TouchableOpacity
        style={[
          styles.saveButton,
          feeling === null && styles.saveButtonDisabled,
        ]}
        disabled={feeling === null}
        onPress={() => feeling && onSave(feeling, notes)}
        hitSlop={8}
      >
        <Text
          style={[
            styles.saveButtonText,
            feeling === null && styles.saveButtonTextDisabled,
          ]}
        >
          Save entry
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default function JournalScreen() {
  const [today, setToday] = useState(() => new Date());
  const { patientId } = useSession();
  const [selectedDate, setSelectedDate] = useState(today);

  // "Open Journal" on the Medications tab asks for today; this tab keeps the day it was left on.
  // Adjusting state while rendering (not in an effect) when the request number changes.
  const todayRequest = useJournalRequests((s) => s.todayRequest);
  const [seenRequest, setSeenRequest] = useState(todayRequest);
  if (todayRequest !== seenRequest) {
    setSeenRequest(todayRequest);
    // `today` moves with the selection, so after midnight the new day is not read as the future.
    const now = new Date();
    setToday(now);
    setSelectedDate(now);
  }

  const weekStart = useMemo(() => startOfWeek(selectedDate), [selectedDate]);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );
  const isToday = toISODateString(selectedDate) === toISODateString(today);
  const monthLabel = selectedDate
    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    .toUpperCase();
  const dayLabel = formatDate(selectedDate.toISOString(), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const selectedISO = toISODateString(selectedDate);
  const todayISO = toISODateString(today);
  // "YYYY-MM-DD" strings compare in date order.
  const isFuture = selectedISO > todayISO;
  const isPast = selectedISO < todayISO;

  const {
    entries: stripEntries,
    error: stripError,
    refetch: refetchStrip,
  } = useJournalWeekStrip(
    toISODateString(weekStart),
    toISODateString(addDays(weekStart, 6)),
    !patientId,
  );

  // entryDate -> overallFeeling, so each day cell can look up its own dot color.
  const feelingByDate = useMemo(() => {
    const lookup: Partial<Record<string, 'GOOD' | 'MODERATE' | 'DIFFICULT'>> =
      {};
    for (const entry of stripEntries) {
      lookup[entry.entryDate] = entry.overallFeeling;
    }
    return lookup;
  }, [stripEntries]);

  const {
    day,
    loading: dayLoading,
    error: dayError,
    refetch: refetchDay,
  } = useJournalDay(selectedISO, !patientId);
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefresh() {
    setRefreshing(true);
    await Promise.all([refetchStrip(), refetchDay()]);
    setRefreshing(false);
  }

  const { saveEntry } = useSaveJournalEntry();
  const { setDoseTaken } = useSetDoseTaken();

  const journalEntry = day?.journalEntry;
  const medications = day?.medications ?? [];
  const appointments = day?.appointments ?? [];
  const totalDoses = medications.reduce((sum, m) => sum + m.doses.length, 0);
  const takenDoses = medications.reduce(
    (sum, m) => sum + m.doses.filter((dose) => dose.taken).length,
    0,
  );
  const takenPct =
    totalDoses > 0 ? Math.round((takenDoses / totalDoses) * 100) : 0;

  function doseState(taken: boolean): DoseChipState {
    if (isFuture) return 'future';
    if (taken) return 'taken';
    return isPast ? 'missed' : 'pending';
  }

  function goToPreviousWeek() {
    setSelectedDate(addDays(selectedDate, -7));
  }

  function goToNextWeek() {
    setSelectedDate(addDays(selectedDate, 7));
  }

  function goToToday() {
    setSelectedDate(today);
  }

  function handleSaveEntry(
    feeling: 'GOOD' | 'MODERATE' | 'DIFFICULT',
    notes: string,
  ) {
    saveEntry(selectedISO, feeling, notes);
  }

  if (!patientId) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <LoadingView label="Loading journal…" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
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
        <View style={styles.stripCard}>
          <View style={styles.monthHeaderRow}>
            <Text style={styles.monthLabel}>{monthLabel}</Text>
            <View style={styles.monthNav}>
              <TouchableOpacity
                onPress={goToPreviousWeek}
                hitSlop={16}
                accessibilityLabel="Previous week"
              >
                <Ionicons name="chevron-back" size={18} color="#2f5865" />
              </TouchableOpacity>
              <TouchableOpacity onPress={goToToday} hitSlop={16}>
                <Text style={styles.todayLink}>Today</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={goToNextWeek}
                hitSlop={16}
                accessibilityLabel="Next week"
              >
                <Ionicons name="chevron-forward" size={18} color="#2f5865" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.stripRow}>
            {days.map((date) => {
              const isSelected =
                toISODateString(date) === toISODateString(selectedDate);
              const feelingForDate = feelingByDate[toISODateString(date)];
              return (
                <TouchableOpacity
                  key={toISODateString(date)}
                  style={styles.dayCell}
                  onPress={() => setSelectedDate(date)}
                >
                  <View
                    style={[
                      styles.dayCellInner,
                      isSelected && styles.dayCellInnerSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayWeekday,
                        isSelected && styles.dayTextSelected,
                      ]}
                    >
                      {date
                        .toLocaleDateString('en-US', { weekday: 'short' })
                        .toUpperCase()}
                    </Text>
                    <Text
                      style={[
                        styles.dayNumber,
                        isSelected && styles.dayTextSelected,
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                    <View
                      style={[
                        styles.dayDot,
                        feelingForDate && {
                          backgroundColor: FEELING_COLORS[feelingForDate],
                        },
                        isSelected && styles.dayDotSelected,
                      ]}
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.selectedDateRow}>
            <Text style={styles.selectedDateLabel}>
              {isToday ? `Today — ${dayLabel}` : dayLabel}
            </Text>
            {isFuture && (
              <View style={styles.futureTag}>
                <Text style={styles.futureTagText}>Future</Text>
              </View>
            )}
          </View>
          {stripError && (
            <Text style={styles.stripErrorText}>
              Could not load the calendar dots.
            </Text>
          )}
        </View>

        {dayLoading ? (
          <LoadingView label="Loading this day…" fullScreen={false} />
        ) : dayError ? (
          <ErrorView
            message="Couldn't load this day."
            onRetry={() => refetchDay()}
            fullScreen={false}
          />
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardTitleRow}>
                  <Ionicons name="medkit-outline" size={16} color="#2f5865" />
                  <Text style={styles.cardTitle}>Medications</Text>
                </View>
                <View style={styles.takenPill}>
                  <Text style={styles.takenPillText}>
                    {isFuture
                      ? `${totalDoses} scheduled`
                      : `${takenDoses}/${totalDoses} taken`}
                  </Text>
                </View>
              </View>
              {!isFuture && totalDoses > 0 && (
                <View style={styles.progressTrack}>
                  <View
                    testID="journal-progress-fill"
                    style={[styles.progressFill, { width: `${takenPct}%` }]}
                  />
                </View>
              )}

              {medications.length === 0 ? (
                <Text style={styles.emptyState}>
                  No medications scheduled for this day.
                </Text>
              ) : (
                medications.map((item, index) => {
                  const missedCount = isPast
                    ? item.doses.filter((dose) => !dose.taken).length
                    : 0;
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.medRow,
                        index === medications.length - 1 && {
                          marginBottom: 0,
                        },
                      ]}
                    >
                      <View style={styles.medNameRow}>
                        <Text style={styles.medName}>
                          {item.medication.name}
                        </Text>
                        <Text style={styles.medDosage}>
                          {dosageOnDay(item.doses)}
                        </Text>
                        {missedCount > 0 && (
                          <View style={styles.missedTag}>
                            <Text style={styles.missedTagText}>
                              {missedCount === item.doses.length
                                ? 'Missed'
                                : `${missedCount} missed`}
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.doseChips}>
                        {item.doses.map((dose) => (
                          <DoseChip
                            key={dose.id}
                            label={formatTimeOfDay(dose.timeOfDay)}
                            state={doseState(dose.taken)}
                            accessibilityLabel={`Mark ${item.medication.name} ${formatTimeOfDay(dose.timeOfDay)} dose ${dose.taken ? 'not taken' : 'taken'}`}
                            onPress={() =>
                              setDoseTaken({ dose, taken: !dose.taken })
                            }
                          />
                        ))}
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="calendar-outline" size={16} color="#2f5865" />
                <Text style={styles.cardTitle}>Appointments</Text>
              </View>
              {appointments.length === 0 ? (
                <Text style={styles.emptyState}>
                  No appointments scheduled for this day.
                </Text>
              ) : (
                appointments.map((appointment) => (
                  <View key={appointment.id} style={styles.medRow}>
                    <Text style={styles.medName}>{appointment.title}</Text>
                    <Text style={styles.medDosage}>
                      {new Date(appointment.scheduledAt).toLocaleTimeString(
                        'en-US',
                        {
                          hour: 'numeric',
                          minute: '2-digit',
                        },
                      )}
                    </Text>
                  </View>
                ))
              )}
            </View>

            <JournalEntryForm
              key={toISODateString(selectedDate)}
              journalEntry={journalEntry}
              onSave={handleSaveEntry}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16 },

  stripCard: {
    backgroundColor: '#fff',
    paddingTop: 16,
    paddingBottom: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  monthHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  monthLabel: {
    fontSize: 12,
    color: '#999',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  todayLink: { fontSize: 13, fontWeight: '600', color: '#2f5865' },
  stripRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  dayCell: { flex: 1, alignItems: 'center' },
  dayCellInner: { alignItems: 'center', paddingVertical: 8, borderRadius: 12 },
  dayCellInnerSelected: { backgroundColor: '#2f5865' },
  dayWeekday: { fontSize: 10, color: '#999', fontWeight: '600' },
  dayNumber: { fontSize: 16, fontWeight: '700', marginTop: 2, color: '#222' },
  dayTextSelected: { color: '#fff' },
  dayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ddd',
    marginTop: 4,
  },
  dayDotSelected: { backgroundColor: '#fff' },
  selectedDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 12,
  },
  selectedDateLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#444',
    flexShrink: 1,
  },
  futureTag: {
    backgroundColor: '#f5f2ec',
    borderRadius: 10,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  futureTagText: { fontSize: 11, fontWeight: '600', color: '#666' },
  stripErrorText: {
    fontSize: 12,
    color: '#c0392b',
    paddingHorizontal: 16,
    marginTop: 6,
  },

  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontFamily: fonts.serif, fontSize: 16 },
  takenPill: {
    backgroundColor: '#f5f2ec',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  takenPillText: { fontSize: 12, fontWeight: '600', color: '#666' },
  progressTrack: {
    height: 6,
    backgroundColor: '#ddd',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 10,
    marginBottom: 14,
  },
  progressFill: { height: 6, backgroundColor: '#2f7a5c' },
  medRow: { marginBottom: 14 },
  medNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  medName: { fontSize: 14, fontWeight: '700' },
  medDosage: { fontSize: 12, color: '#888' },
  missedTag: {
    backgroundColor: '#fbeceb',
    borderRadius: 10,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  missedTagText: { fontSize: 10, fontWeight: '600', color: '#c0392b' },
  doseChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  emptyState: {
    fontSize: 13,
    color: '#888',
    fontStyle: 'italic',
    marginTop: 10,
  },

  journalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  heading: { fontSize: 20, fontWeight: '600' },
  voiceNote: { fontSize: 13, color: '#888' },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  feelingRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  feelingButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  feelingButtonSelected: { backgroundColor: '#2f5865', borderColor: '#2f5865' },
  feelingText: { fontSize: 14, fontWeight: '500' },
  feelingTextSelected: { color: '#fff', fontWeight: '700' },
  notesInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    minHeight: 100,
    textAlignVertical: 'top',
    fontSize: 14,
    marginBottom: 16,
  },
  saveButton: {
    backgroundColor: '#2f5865',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveButtonDisabled: { backgroundColor: '#e5e1d8' },
  saveButtonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  saveButtonTextDisabled: { color: '#aaa' },
});
