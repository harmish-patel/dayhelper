import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import {
  KeyboardAwareScrollView,
  keyboardScrollProps,
  type KeyboardAwareScrollViewRef,
} from '../../shared/ui/keyboardScroll';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import {
  formatDate,
  formatTimeOfDay,
  isAfterToday,
  parseDate,
  startOfWeek,
  toISODateString,
} from '../../shared/utils/date';
import { DOT_LABELS, dayDots } from './dayDots';
import { useJournalRequests } from './journalStore';
import { useJumpTo } from '../../shared/navigation/useJumpTo';
import { useCanLoadJournal } from './hooks/useCanLoadJournal';
import { useJournalDay } from './hooks/useJournalDay';
import { useJournalWeekStrip } from './hooks/useJournalWeekStrip';
import { useQuickCheckIn } from './hooks/useQuickCheckIn';
import { useSaveJournalEntry } from './hooks/useSaveJournalEntry';
import { useLogVisitOutcome } from '../appointments/hooks/useLogVisitOutcome';
import { useSetAppointmentPrepNotes } from '../appointments/hooks/useSetAppointmentPrepNotes';
import { useSetCareRoutineDone } from '../careRoutines/hooks/useSetCareRoutineDone';
import { useSetCareRoutineNote } from '../careRoutines/hooks/useSetCareRoutineNote';
import { useSetDoseTaken } from '../medications/hooks/useSetDoseTaken';
import { useSetMedicationNote } from '../medications/hooks/useSetMedicationNote';
import JournalReflection, { FEELING_COLORS } from './JournalReflection';
import FutureDayCard from './FutureDayCard';
import QuickCheckInCard from './QuickCheckInCard';
import DoseChip, {
  DOSE_CHIP_COLUMN_GAP,
  DOSE_CHIP_ROW_GAP,
  type DoseChipState,
} from '../medications/DoseChip';
import { useVisitAlsfrsCheckin } from '../alsfrs/VisitAlsfrsCheckin';
import CareTasksCard from './CareTasksCard';
import JournalAppointmentsCard from './JournalAppointmentsCard';
import MedicationNoteEditor from './MedicationNoteEditor';
import { colors, fonts, HEADING_MAX_SCALE, radii } from '../../shared/ui';
import LoadingView from '../../shared/components/LoadingView';
import ErrorView from '../../shared/components/ErrorView';

export { FEELING_COLORS };

function addDays(base: Date, offset: number): Date {
  const result = new Date(base);
  result.setDate(result.getDate() + offset);
  return result;
}

// The dose that applied on the day, from that day's stored rows (a past day shows the dose it had
// then, not the medication's current one). Usually every row of a day carries the same dosage,
// shown beside the name; on the day of a dose change the rows differ, and then each time shows its
// own dose (null here). A medication is listed only when it has at least one row.
function dosageOnDay(doses: readonly { dosage: string }[]): string | null {
  const first = doses[0]?.dosage ?? '';
  return doses.every((dose) => dose.dosage === first) ? first : null;
}

export default function JournalScreen() {
  const [today, setToday] = useState(() => new Date());
  const canLoad = useCanLoadJournal();
  const jumpTo = useJumpTo('Journal');
  // A day asked for by another tab before this one first opened (e.g. "View in Journal").
  const [selectedDate, setSelectedDate] = useState(() => {
    const requested = useJournalRequests.getState().date;
    return requested ? parseDate(requested) : today;
  });

  // "Open Journal" on the Medications tab asks for today, "View in Journal" on the Appointments
  // tab for a day; otherwise this tab keeps the day it was left on. Adjusting state while
  // rendering (not in an effect) when the request number changes.
  const request = useJournalRequests((s) => s.request);
  const requestedDate = useJournalRequests((s) => s.date);
  const [seenRequest, setSeenRequest] = useState(request);
  if (request !== seenRequest) {
    setSeenRequest(request);
    // `today` moves with the selection, so after midnight the new day is not read as the future.
    const now = new Date();
    setToday(now);
    setSelectedDate(requestedDate ? parseDate(requestedDate) : now);
  }

  // After midnight, "today" must move on when the app comes back to the front: otherwise the new
  // day reads as the future (no ticking) and yesterday's unticked doses as pending. A selection
  // that sat on the old today follows to the new one; any other day the person chose stays.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const now = new Date();
      const oldTodayISO = toISODateString(today);
      if (toISODateString(now) === oldTodayISO) return;
      setToday(now);
      setSelectedDate((current) =>
        toISODateString(current) === oldTodayISO ? now : current,
      );
    });
    return () => subscription.remove();
  }, [today]);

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
  const isFuture = isAfterToday(selectedISO, todayISO);
  const isPast = selectedISO < todayISO;

  const {
    entries: stripEntries,
    visitDates: visitDateSet,
    routineDates: routineDateSet,
    loaded: stripLoaded,
    error: stripError,
    refetch: refetchStrip,
  } = useJournalWeekStrip(
    toISODateString(weekStart),
    toISODateString(addDays(weekStart, 6)),
    !canLoad,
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
    appointmentSummary,
    loading: dayLoading,
    error: dayError,
    refetch: refetchDay,
  } = useJournalDay(selectedISO, !canLoad);
  const [refreshing, setRefreshing] = useState(false);
  // True while the reflection form holds unsaved changes; the one-tap card waits for it.
  const [reflectionUnsaved, setReflectionUnsaved] = useState(false);

  async function handleRefresh() {
    setRefreshing(true);
    await Promise.all([refetchStrip(), refetchDay()]);
    setRefreshing(false);
  }

  const { saveEntry } = useSaveJournalEntry();
  const { applyPreset } = useQuickCheckIn();
  const { setDoseTaken } = useSetDoseTaken();
  const { setMedicationNote } = useSetMedicationNote();
  const { logVisitOutcome } = useLogVisitOutcome();
  const { setPrepNotes } = useSetAppointmentPrepNotes();
  const { setCareRoutineDone } = useSetCareRoutineDone();
  const { setCareRoutineNote } = useSetCareRoutineNote();
  const alsfrs = useVisitAlsfrsCheckin();
  // The medication whose note editor is open, and the day it was opened on: switching day closes it.
  const [noteEditing, setNoteEditing] = useState<{
    date: string;
    medicationId: string;
  } | null>(null);
  // Switching day closes the editor (and drops the draft), also when coming back to the same day.
  const [noteDay, setNoteDay] = useState(selectedISO);
  if (noteDay !== selectedISO) {
    setNoteDay(selectedISO);
    setNoteEditing(null);
  }

  const journalEntry = day?.journalEntry;
  const medications = day?.medications ?? [];
  const appointments = day?.appointments ?? [];
  const careRoutines = day?.careRoutines ?? [];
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

  // A field that grows by a line (Topics at XXXL): the library measures the caret before the field has
  // grown, so the new line could sit under the keyboard (same fix as BottomSheet, issues #137, #139).
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const lastContentHeight = useRef(0);
  const onContentSizeChange = (_width: number, contentHeight: number) => {
    const grew = contentHeight > lastContentHeight.current;
    lastContentHeight.current = contentHeight;
    if (grew) scrollRef.current?.assureFocusedInputVisible();
  };

  if (!canLoad) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <LoadingView label="Loading journal…" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
      <KeyboardAwareScrollView
        ref={scrollRef}
        onContentSizeChange={onContentSizeChange}
        testID="journal-scroll"
        contentContainerStyle={styles.content}
        {...keyboardScrollProps}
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
              <Touchable
                onPress={goToPreviousWeek}
                hitSlop={16}
                accessibilityLabel="Previous week"
              >
                <Ionicons name="chevron-back" size={18} color="#2f5865" />
              </Touchable>
              <Touchable onPress={goToToday} hitSlop={16}>
                <Text style={styles.todayLink}>Today</Text>
              </Touchable>
              <Touchable
                onPress={goToNextWeek}
                hitSlop={16}
                accessibilityLabel="Next week"
              >
                <Ionicons name="chevron-forward" size={18} color="#2f5865" />
              </Touchable>
            </View>
          </View>

          <View style={styles.stripRow}>
            {days.map((date) => {
              const isSelected =
                toISODateString(date) === toISODateString(selectedDate);
              const iso = toISODateString(date);
              const feelingForDate = feelingByDate[iso];
              const dots = dayDots({
                date: iso,
                today: todayISO,
                feelingColor: feelingForDate && FEELING_COLORS[feelingForDate],
                hasAppointment: visitDateSet.has(iso),
                hasRoutine: routineDateSet.has(iso),
                selected: isSelected,
                loaded: stripLoaded,
              });
              return (
                <Touchable
                  key={toISODateString(date)}
                  style={styles.dayCell}
                  onPress={() => setSelectedDate(date)}
                  accessibilityLabel={[
                    date.toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                    }),
                    ...dots.map((dot) => DOT_LABELS[dot.key]),
                  ].join(', ')}
                >
                  <View
                    style={[
                      styles.dayCellInner,
                      isSelected && styles.dayCellInnerSelected,
                    ]}
                  >
                    <Text
                      maxFontSizeMultiplier={1.2}
                      numberOfLines={1}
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
                      maxFontSizeMultiplier={1.2}
                      style={[
                        styles.dayNumber,
                        isSelected && styles.dayTextSelected,
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                    <View style={styles.dayDots}>
                      {dots.map((dot) => (
                        <View
                          key={dot.key}
                          testID={`day-dot-${iso}-${dot.key}`}
                          style={[
                            styles.dayDot,
                            { backgroundColor: dot.color },
                          ]}
                        />
                      ))}
                    </View>
                  </View>
                </Touchable>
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
            onRetry={() =>
              // The week strip may have failed in the same outage; read it again too.
              Promise.all([refetchDay(), stripError && refetchStrip()])
            }
            fullScreen={false}
          />
        ) : (
          <>
            <View style={styles.card}>
              <View
                style={[
                  styles.cardHeaderRow,
                  (isFuture || totalDoses === 0) && styles.cardHeaderGap,
                ]}
              >
                <View style={styles.cardTitleRow}>
                  <Ionicons name="medkit-outline" size={16} color="#2f5865" />
                  <Text
                    maxFontSizeMultiplier={HEADING_MAX_SCALE}
                    style={styles.cardTitle}
                  >
                    Medications
                  </Text>
                </View>
                <View style={styles.cardHeaderRight}>
                  <View style={styles.takenPill}>
                    <Text style={styles.takenPillText}>
                      {isFuture
                        ? `${totalDoses} scheduled`
                        : `${takenDoses}/${totalDoses} taken`}
                    </Text>
                  </View>
                  <Touchable
                    onPress={() => jumpTo('Medications')}
                    hitSlop={8}
                    accessibilityRole="button"
                  >
                    <Text style={styles.manageLink}>Manage medications</Text>
                  </Touchable>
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
                  const editingNote =
                    noteEditing?.date === selectedISO &&
                    noteEditing.medicationId === item.medication.id;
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
                          {dosageOnDay(item.doses) ?? ''}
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
                        {!isFuture && (
                          <Touchable
                            style={styles.noteButton}
                            onPress={() =>
                              setNoteEditing(
                                editingNote
                                  ? null
                                  : {
                                      date: selectedISO,
                                      medicationId: item.medication.id,
                                    },
                              )
                            }
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={`${item.note ? 'Edit' : 'Add'} note for ${item.medication.name}`}
                          >
                            <Ionicons
                              testID="note-button-icon"
                              name="pencil-outline"
                              size={12}
                              color={colors.mutedForeground}
                            />
                            <Text style={styles.noteButtonText}>
                              {item.note ? 'Edit note' : 'Add note'}
                            </Text>
                          </Touchable>
                        )}
                      </View>
                      <View style={styles.doseChips}>
                        {item.doses.map((dose) => (
                          <DoseChip
                            key={dose.id}
                            label={
                              dosageOnDay(item.doses) === null
                                ? `${formatTimeOfDay(dose.timeOfDay)} · ${dose.dosage}`
                                : formatTimeOfDay(dose.timeOfDay)
                            }
                            state={doseState(dose.taken)}
                            accessibilityLabel={`Mark ${item.medication.name} ${formatTimeOfDay(dose.timeOfDay)}${dosageOnDay(item.doses) === null ? ` ${dose.dosage}` : ''} dose ${dose.taken ? 'not taken' : 'taken'}`}
                            onPress={() =>
                              setDoseTaken({ dose, taken: !dose.taken })
                            }
                          />
                        ))}
                      </View>
                      {!editingNote && !!item.note && (
                        <Text style={styles.noteText}>{item.note}</Text>
                      )}
                      {editingNote && (
                        <MedicationNoteEditor
                          note={item.note}
                          onCancel={() => setNoteEditing(null)}
                          onSave={async (text) => {
                            const saved = await setMedicationNote({
                              medicationId: item.medication.id,
                              date: selectedISO,
                              note: text,
                            });
                            if (saved === 'saved') setNoteEditing(null);
                            return saved;
                          }}
                        />
                      )}
                    </View>
                  );
                })
              )}
            </View>

            <JournalAppointmentsCard
              key={`appointments-${selectedISO}`}
              visits={appointments}
              summary={appointmentSummary}
              isFuture={isFuture}
              isToday={isToday}
              onLog={(args) => logVisitOutcome(args, 'journal')}
              onSavePrep={setPrepNotes}
              onManageAppointments={() => jumpTo('Appointments')}
              onUpdateMedications={() => jumpTo('Medications')}
              onUpdateRoutines={() => jumpTo('Tasks')}
              onUpdateAlsfrs={(visit) =>
                alsfrs.open({
                  id: visit.id,
                  date: selectedISO,
                  providerName: visit.providerName,
                  appointment: visit.appointment,
                })
              }
            />

            <CareTasksCard
              key={`care-${selectedISO}`}
              sessions={careRoutines}
              isFuture={isFuture}
              isPast={isPast}
              onToggle={(session) =>
                setCareRoutineDone({ session, done: !session.done })
              }
              onSaveNote={(session, text) =>
                setCareRoutineNote({ sessionId: session.id, note: text })
              }
              onManageRoutines={() => jumpTo('Tasks')}
            />

            {isFuture ? (
              <FutureDayCard />
            ) : (
              <>
                <QuickCheckInCard
                  key={`quick-${selectedISO}`}
                  note={journalEntry?.notes}
                  disabled={reflectionUnsaved}
                  onApply={(presetId) => applyPreset(selectedISO, presetId)}
                />
                <JournalReflection
                  key={selectedISO}
                  date={selectedISO}
                  isToday={isToday}
                  entry={journalEntry}
                  onUnsavedChange={setReflectionUnsaved}
                  onSave={(draft) => saveEntry(selectedISO, draft)}
                />
              </>
            )}
          </>
        )}
      </KeyboardAwareScrollView>
      {alsfrs.sheet}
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
  // Wraps, so at large text "Today" and the week arrows drop under the month instead of being pushed
  // off the card.
  monthHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    rowGap: 8,
    columnGap: 8,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  monthLabel: {
    fontSize: 14,
    color: colors.mutedForeground,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  todayLink: { fontSize: 14, fontWeight: '600', color: colors.accent },
  stripRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  dayCell: { flex: 1, alignItems: 'center' },
  dayCellInner: { alignItems: 'center', paddingVertical: 8, borderRadius: 12 },
  dayCellInnerSelected: { backgroundColor: colors.accent },
  dayWeekday: {
    fontSize: 14,
    color: colors.mutedForeground,
    fontWeight: '600',
  },
  dayNumber: { fontSize: 16, fontWeight: '700', marginTop: 2, color: '#222' },
  dayTextSelected: { color: '#fff' },
  dayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dayDots: { flexDirection: 'row', gap: 2, marginTop: 4, height: 6 },
  selectedDateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
  futureTagText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.mutedForeground,
  },
  stripErrorText: {
    fontSize: 14,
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
    flexWrap: 'wrap',
    rowGap: 6,
    columnGap: 8,
  },
  cardHeaderGap: { marginBottom: 14 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontFamily: fonts.serif, fontSize: 16 },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    flexShrink: 1,
    rowGap: 4,
    columnGap: 12,
  },
  manageLink: { fontFamily: fonts.mono, fontSize: 14, color: colors.accent },
  takenPill: {
    backgroundColor: '#f5f2ec',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  takenPillText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.mutedForeground,
  },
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
  medDosage: { fontSize: 14, color: colors.mutedForeground },
  missedTag: {
    backgroundColor: '#fbeceb',
    borderRadius: 10,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  missedTagText: { fontSize: 14, fontWeight: '600', color: '#c0392b' },
  noteButton: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  noteButtonText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  noteText: {
    fontSize: 14,
    color: colors.foreground,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  doseChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: DOSE_CHIP_COLUMN_GAP,
    rowGap: DOSE_CHIP_ROW_GAP,
  },
  emptyState: {
    fontSize: 14,
    color: colors.mutedForeground,
    fontStyle: 'italic',
    marginTop: 10,
  },
});
