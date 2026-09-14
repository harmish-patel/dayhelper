import { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { formatDate, toISODateString } from '../utils/date';

// ---------------------------------------------------------------------------
// TODO (data wiring — intentionally left to you):
// 1. Add a `graphql()`-tagged JournalScreen query (aliased `calendarStrip` + `dayView`
//    fields, per `Journal Screen - Load.bru`) and wire it with `useQuery`, keyed off
//    `selectedDate` for `dayView`'s `date` variable and the strip's date-range bounds
//    (`STRIP_DAYS_BEFORE`/`STRIP_DAYS_AFTER` below) for `calendarStrip`'s `from`/`to`.
// 2. Replace each day cell's placeholder gray dot with a color derived from
//    `calendarStrip`'s `overallFeeling` for that day (see FEELING_COLORS below).
// 3. Replace the Medications/Appointments cards' hardcoded placeholder content with
//    `dayView.medications`/`dayView.appointments`.
// 4. When `dayView.journalEntry` exists for the selected day, prefill `feeling`/`notes`
//    state from it instead of leaving them blank.
// 5. Wire `handleSaveEntry` below to the `saveJournalEntry` mutation, then make sure
//    both this day's `dayView` and its `calendarStrip` dot reflect the save afterward.
// ---------------------------------------------------------------------------

const STRIP_DAYS_BEFORE = 90;
const STRIP_DAYS_AFTER = 90;
const CELL_WIDTH = 44;
const CELL_GAP = 8;

const FEELINGS: { value: 'GOOD' | 'MODERATE' | 'DIFFICULT'; label: string }[] = [
  { value: 'GOOD', label: 'Good' },
  { value: 'MODERATE', label: 'Moderate' },
  { value: 'DIFFICULT', label: 'Difficult' },
];

// For step 2 above: map each OverallFeeling value to its strip-dot color.
export const FEELING_COLORS: Record<'GOOD' | 'MODERATE' | 'DIFFICULT', string> = {
  GOOD: '#2f7a5c',
  MODERATE: '#e0925a',
  DIFFICULT: '#c0392b',
};

function addDays(base: Date, offset: number): Date {
  const result = new Date(base);
  result.setDate(result.getDate() + offset);
  return result;
}

export default function JournalScreen() {
  const flatListRef = useRef<FlatList<Date>>(null);
  const today = useMemo(() => new Date(), []);
  const days = useMemo(
    () =>
      Array.from(
        { length: STRIP_DAYS_BEFORE + STRIP_DAYS_AFTER + 1 },
        (_, i) => addDays(today, i - STRIP_DAYS_BEFORE),
      ),
    [today],
  );

  const [selectedDate, setSelectedDate] = useState(today);
  const [feeling, setFeeling] = useState<'GOOD' | 'MODERATE' | 'DIFFICULT' | null>(null);
  const [notes, setNotes] = useState('');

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

  function scrollToDate(date: Date) {
    const index = days.findIndex((d) => toISODateString(d) === toISODateString(date));
    if (index === -1) return;
    flatListRef.current?.scrollToIndex({ index, animated: true });
  }

  function goToPreviousWeek() {
    const next = addDays(selectedDate, -7);
    setSelectedDate(next);
    scrollToDate(next);
  }

  function goToNextWeek() {
    const next = addDays(selectedDate, 7);
    setSelectedDate(next);
    scrollToDate(next);
  }

  function goToToday() {
    setSelectedDate(today);
    scrollToDate(today);
  }

  function handleSaveEntry() {
    // TODO (data wiring): call saveJournalEntry with
    // { patientId, entryDate: toISODateString(selectedDate), overallFeeling: feeling, notes }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.stripCard}>
        <View style={styles.monthHeaderRow}>
          <Text style={styles.monthLabel}>{monthLabel}</Text>
          <View style={styles.monthNav}>
            <TouchableOpacity onPress={goToPreviousWeek} hitSlop={8}>
              <Ionicons name="chevron-back" size={18} color="#2f5865" />
            </TouchableOpacity>
            <TouchableOpacity onPress={goToToday} hitSlop={8}>
              <Text style={styles.todayLink}>Today</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={goToNextWeek} hitSlop={8}>
              <Ionicons name="chevron-forward" size={18} color="#2f5865" />
            </TouchableOpacity>
          </View>
        </View>

        <FlatList
          ref={flatListRef}
          data={days}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(date) => toISODateString(date)}
          contentContainerStyle={styles.stripContent}
          initialScrollIndex={STRIP_DAYS_BEFORE}
          getItemLayout={(_, index) => ({
            length: CELL_WIDTH + CELL_GAP,
            offset: (CELL_WIDTH + CELL_GAP) * index,
            index,
          })}
          onScrollToIndexFailed={({ index }) => {
            setTimeout(() => {
              flatListRef.current?.scrollToOffset({
                offset: (CELL_WIDTH + CELL_GAP) * index,
                animated: false,
              });
            }, 50);
          }}
          renderItem={({ item: date }) => {
            const isSelected = toISODateString(date) === toISODateString(selectedDate);
            return (
              <TouchableOpacity style={styles.dayCell} onPress={() => setSelectedDate(date)}>
                <View style={[styles.dayCellInner, isSelected && styles.dayCellInnerSelected]}>
                  <Text style={[styles.dayWeekday, isSelected && styles.dayTextSelected]}>
                    {date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}
                  </Text>
                  <Text style={[styles.dayNumber, isSelected && styles.dayTextSelected]}>
                    {date.getDate()}
                  </Text>
                  <View style={[styles.dayDot, isSelected && styles.dayDotSelected]} />
                </View>
              </TouchableOpacity>
            );
          }}
        />

        <Text style={styles.selectedDateLabel}>
          {isToday ? `Today — ${dayLabel}` : dayLabel}
        </Text>
      </View>

            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardTitleRow}>
                  <Ionicons name="medkit-outline" size={16} color="#2f5865" />
                  <Text style={styles.cardTitle}>Medications</Text>
                </View>
                <View style={styles.takenPill}>
                  <Text style={styles.takenPillText}>4/7 taken</Text>
                </View>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: '57%' }]} />
              </View>

              <View style={styles.medRow}>
                <View>
                  <Text style={styles.medName}>Riluzole</Text>
                  <Text style={styles.medDosage}>50 mg</Text>
                </View>
                <View style={styles.medStatusRow}>
                  <Ionicons name="checkmark-circle" size={18} color="#2f7a5c" />
                  <Ionicons name="alert-circle" size={18} color="#c0392b" />
                </View>
              </View>

              <View style={styles.medRow}>
                <View>
                  <Text style={styles.medName}>Edaravone</Text>
                  <Text style={styles.medDosage}>60 mg/day</Text>
                </View>
                <View style={styles.medStatusRow}>
                  <Ionicons name="checkmark-circle" size={18} color="#2f7a5c" />
                </View>
              </View>

              <View style={styles.medRow}>
                <View>
                  <Text style={styles.medName}>Baclofen</Text>
                  <Text style={styles.medDosage}>10 mg</Text>
                </View>
                <View style={styles.medStatusRow}>
                  <Ionicons name="checkmark-circle" size={18} color="#2f7a5c" />
                  <Ionicons name="checkmark-circle" size={18} color="#2f7a5c" />
                  <Ionicons name="alert-circle" size={18} color="#c0392b" />
                </View>
              </View>

              <View style={[styles.medRow, { marginBottom: 0 }]}>
                <View>
                  <Text style={styles.medName}>Melatonin</Text>
                  <Text style={styles.medDosage}>5 mg</Text>
                </View>
                <View style={styles.medStatusRow}>
                  <Ionicons name="alert-circle" size={18} color="#c0392b" />
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="calendar-outline" size={16} color="#2f5865" />
                <Text style={styles.cardTitle}>Appointments</Text>
              </View>
              <Text style={styles.emptyState}>No appointments scheduled for this day.</Text>
            </View>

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
                      style={[styles.feelingButton, isSelected && styles.feelingButtonSelected]}
                      onPress={() => setFeeling(option.value)}
                    >
                      <Text
                        style={[styles.feelingText, isSelected && styles.feelingTextSelected]}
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
                style={[styles.saveButton, feeling === null && styles.saveButtonDisabled]}
                disabled={feeling === null}
                onPress={handleSaveEntry}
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f2ede4' },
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
  monthLabel: { fontSize: 12, color: '#999', fontWeight: '600', letterSpacing: 0.5 },
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  todayLink: { fontSize: 13, fontWeight: '600', color: '#2f5865' },
  stripContent: { paddingHorizontal: 16 },
  dayCell: { width: CELL_WIDTH, marginRight: CELL_GAP },
  dayCellInner: { alignItems: 'center', paddingVertical: 8, borderRadius: 12 },
  dayCellInnerSelected: { backgroundColor: '#2f5865' },
  dayWeekday: { fontSize: 10, color: '#999', fontWeight: '600' },
  dayNumber: { fontSize: 16, fontWeight: '700', marginTop: 2, color: '#222' },
  dayTextSelected: { color: '#fff' },
  dayDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#ddd', marginTop: 4 },
  dayDotSelected: { backgroundColor: '#fff' },
  selectedDateLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#444',
    paddingHorizontal: 16,
    marginTop: 12,
  },

  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  takenPill: { backgroundColor: '#f5f2ec', borderRadius: 12, paddingVertical: 4, paddingHorizontal: 10 },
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
  medRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  medName: { fontSize: 14, fontWeight: '700' },
  medDosage: { fontSize: 12, color: '#888', marginTop: 2 },
  medStatusRow: { flexDirection: 'row', gap: 6 },
  emptyState: { fontSize: 13, color: '#888', fontStyle: 'italic', marginTop: 10 },

  journalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  heading: { fontSize: 20, fontWeight: '600' },
  voiceNote: { fontSize: 13, color: '#888' },
  label: { fontSize: 12, fontWeight: '600', color: '#888', letterSpacing: 0.5, marginBottom: 8 },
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
