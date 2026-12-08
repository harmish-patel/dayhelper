import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';

import type {
  JournalScreen_DayViewQuery,
  VisitOutcome,
} from '../../gql/graphql';
import {
  PREP_NOTES_MAX_LENGTH,
  PREP_NOTES_SAVE_ERROR,
  VISIT_SAVE_ERROR,
  VISIT_SUMMARY_MAX_LENGTH,
  shownPrepNotes,
  type LogVisitOutcomeArgs,
} from '../appointments/hooks/appointmentHookTypes';
import { formatTimeOfDay } from '../../shared/utils/date';
import {
  VISIT_OUTCOMES,
  VISIT_OUTCOME_CHIP_COLORS,
  VISIT_OUTCOME_LABELS,
  isClosedWithoutVisit,
} from '../appointments/visitOutcome';
import CarePlanFollowUp from '../appointments/CarePlanFollowUp';
import MedicationNoteEditor, {
  type NoteEditorCopy,
} from './MedicationNoteEditor';
import {
  colors,
  fonts,
  HEADING_MAX_SCALE,
  labelText,
  largeTextStyles,
  radii,
  useLargeText,
} from '../../shared/ui';

export type JournalVisit =
  JournalScreen_DayViewQuery['dayView']['appointments'][number];

// The summary editor's wording: takeaways after a visit, a reason when it did not take place.
function summaryCopy(notHeld: boolean): NoteEditorCopy {
  return {
    label: notHeld
      ? 'REASON OR REBOOKING NOTE'
      : 'POST-VISIT SUMMARY & CLINICAL TAKEAWAYS',
    placeholder: notHeld
      ? 'Record why the visit did not happen and any rescheduling details...'
      : 'Capture clinician recommendations, test values, medication or equipment changes...',
    accessibilityLabel: 'Visit summary',
    maxLength: VISIT_SUMMARY_MAX_LENGTH,
    saveError: VISIT_SAVE_ERROR,
    refusedError: VISIT_SAVE_ERROR,
    clearLabel: 'Clear summary',
    saveLabel: 'Save summary',
  };
}

// The prep editor's wording (the design's).
const PREP_COPY: NoteEditorCopy = {
  label: 'PRE-VISIT PREP NOTES & QUESTIONS',
  placeholder:
    'Questions for your clinician, equipment to bring, or fasting instructions...',
  accessibilityLabel: 'Prep notes',
  maxLength: PREP_NOTES_MAX_LENGTH,
  saveError: PREP_NOTES_SAVE_ERROR,
  refusedError: PREP_NOTES_SAVE_ERROR,
  clearLabel: 'Clear prep',
  saveLabel: 'Save prep notes',
};

type Props = {
  visits: readonly JournalVisit[];
  // The server's count of the day's logged visits; absent until the day has loaded.
  summary: { logged: number; scheduled: number } | undefined;
  isFuture: boolean;
  isToday: boolean;
  // Saves both logged fields of a visit; resolves to false when the save failed.
  onLog: (args: LogVisitOutcomeArgs) => Promise<boolean>;
  // Saves one visit's prep note; resolves to false when the save failed.
  onSavePrep: (occurrenceId: string, text: string) => Promise<boolean>;
  onManageAppointments: () => void;
  // The links under a saved summary.
  onUpdateMedications: () => void;
  onUpdateRoutines: () => void;
  onUpdateAlsfrs: (visit: JournalVisit) => void;
};

// The Journal's "Appointments" card for the selected day. Mount it with `key` set to the day, so
// switching day closes an open editor and drops its draft. A future day lists its visits and
// offers no logging.
export default function JournalAppointmentsCard({
  visits,
  summary,
  isFuture,
  isToday,
  onLog,
  onSavePrep,
  onManageAppointments,
  onUpdateMedications,
  onUpdateRoutines,
  onUpdateAlsfrs,
}: Props) {
  const allLogged = summary ? summary.logged === summary.scheduled : false;
  const pill = isFuture
    ? { background: colors.muted, color: colors.mutedForeground }
    : allLogged
      ? { background: colors.accentTint, color: colors.accent }
      : { background: colors.warningTint, color: colors.warning };
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="calendar-outline" size={16} color={colors.primary} />
          <Text maxFontSizeMultiplier={HEADING_MAX_SCALE} style={styles.title}>
            Appointments
          </Text>
        </View>
        <View style={styles.headerRight}>
          {visits.length > 0 && (isFuture || summary) ? (
            <View style={[styles.pill, { backgroundColor: pill.background }]}>
              <Text style={[styles.pillText, { color: pill.color }]}>
                {isFuture
                  ? `${visits.length} scheduled`
                  : `${summary?.logged}/${summary?.scheduled} logged`}
              </Text>
            </View>
          ) : null}
          <Touchable
            onPress={onManageAppointments}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.manage}>Manage appointments</Text>
          </Touchable>
        </View>
      </View>

      {visits.length === 0 ? (
        <Text style={styles.empty}>
          No appointments scheduled for this day.
        </Text>
      ) : (
        visits.map((visit) => (
          <VisitRow
            key={visit.id}
            visit={visit}
            isFuture={isFuture}
            isToday={isToday}
            onLog={onLog}
            onSavePrep={onSavePrep}
            onUpdateMedications={onUpdateMedications}
            onUpdateRoutines={onUpdateRoutines}
            onUpdateAlsfrs={() => onUpdateAlsfrs(visit)}
          />
        ))
      )}
    </View>
  );
}

function VisitRow({
  visit,
  isFuture,
  isToday,
  onLog,
  onSavePrep,
  onUpdateMedications,
  onUpdateRoutines,
  onUpdateAlsfrs,
}: {
  visit: JournalVisit;
  isFuture: boolean;
  isToday: boolean;
  onLog: (args: LogVisitOutcomeArgs) => Promise<boolean>;
  onSavePrep: (occurrenceId: string, text: string) => Promise<boolean>;
  onUpdateMedications: () => void;
  onUpdateRoutines: () => void;
  onUpdateAlsfrs: () => void;
}) {
  // The outcome tapped while its save runs, shown at once; it goes away when the save ends, and
  // the saved outcome (or, after a failure, the old one) shows again.
  const [pending, setPending] = useState<{ value: VisitOutcome | null } | null>(
    null,
  );
  const [editing, setEditing] = useState(false);
  const [prepEditing, setPrepEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One save at a time per visit: each save sends the other field's current value, so two saves
  // in flight could write one field back to its old value. A ref, so a double tap in the same
  // render is caught too.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);

  const summary = visit.visitSummary?.trim() ? visit.visitSummary : null;
  const outcome = pending ? pending.value : visit.outcome;
  const logged = pending
    ? pending.value !== null || summary !== null
    : visit.logged;
  const prep = shownPrepNotes(visit);
  const largeText = useLargeText();
  const notHeld = isClosedWithoutVisit(outcome);

  async function pressOutcome(value: VisitOutcome) {
    if (busyRef.current) return;
    const next = outcome === value ? null : value;
    setError(null);
    setPending({ value: next });
    const saved = await locked(() =>
      onLog({
        occurrenceId: visit.id,
        outcome: next,
        visitSummary: visit.visitSummary ?? null,
      }),
    );
    setPending(null);
    if (!saved) setError(VISIT_SAVE_ERROR);
  }

  async function locked(save: () => Promise<boolean>): Promise<boolean> {
    busyRef.current = true;
    setBusy(true);
    try {
      return await save();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={[styles.visit, largeText && styles.visitLarge]}>
      <View style={[styles.visitHeader, largeText && styles.stacked]}>
        <View style={largeText ? undefined : styles.visitTitleBlock}>
          <View style={styles.chipRow}>
            <Text style={styles.visitTitle}>{visit.appointment.title}</Text>
            {!isFuture && outcome ? (
              <View
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      VISIT_OUTCOME_CHIP_COLORS[outcome].background,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: VISIT_OUTCOME_CHIP_COLORS[outcome].color },
                  ]}
                >
                  {VISIT_OUTCOME_LABELS[outcome]}
                </Text>
              </View>
            ) : null}
            {!isFuture && !logged ? (
              <View
                style={[styles.chip, { backgroundColor: colors.warningTint }]}
              >
                <Text style={[styles.chipText, { color: colors.warning }]}>
                  {isToday ? 'Today · Log outcome' : 'Outcome unlogged'}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={[styles.timeBlock, largeText && styles.timeBlockStacked]}>
          <Text style={styles.time}>{formatTimeOfDay(visit.timeOfDay)}</Text>
          {isFuture ? (
            <Touchable
              style={styles.summaryButton}
              onPress={() => setPrepEditing(!prepEditing)}
              hitSlop={{ top: 4, bottom: 4 }}
              accessibilityRole="button"
            >
              <Ionicons
                name="pencil-outline"
                size={12}
                color={colors.mutedForeground}
              />
              <Text
                style={[
                  styles.summaryButtonText,
                  largeText && largeTextStyles.label,
                ]}
              >
                {prep ? 'Edit prep' : 'Add prep'}
              </Text>
            </Touchable>
          ) : null}
        </View>
      </View>

      {prep && !prepEditing ? (
        <View style={[styles.prepRow, largeText && styles.stacked]}>
          <Ionicons
            name="document-text-outline"
            size={14}
            color={colors.mutedForeground}
          />
          <Text style={[styles.prepText, largeText && styles.prepTextStacked]}>
            <Text style={styles.prepLabel}>PREP: </Text>
            {prep}
          </Text>
        </View>
      ) : null}

      {isFuture && prepEditing ? (
        <MedicationNoteEditor
          copy={PREP_COPY}
          note={prep}
          onCancel={() => setPrepEditing(false)}
          onSave={async (text) => {
            const saved = await onSavePrep(visit.id, text);
            if (!saved) return 'failed';
            setPrepEditing(false);
            return 'saved';
          }}
        />
      ) : null}

      {!isFuture ? (
        <>
          <View
            style={[styles.outcomeRow, largeText && largeTextStyles.column]}
          >
            {VISIT_OUTCOMES.map((value) => {
              const active = outcome === value;
              return (
                <Touchable
                  key={value}
                  style={[
                    styles.outcomeButton,
                    largeText && styles.outcomeButtonLarge,
                    active && {
                      borderColor: VISIT_OUTCOME_CHIP_COLORS[value].color,
                      backgroundColor:
                        VISIT_OUTCOME_CHIP_COLORS[value].background,
                    },
                  ]}
                  onPress={() => pressOutcome(value)}
                  disabled={busy}
                  hitSlop={{ top: 4, bottom: 4 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Visit outcome: ${VISIT_OUTCOME_LABELS[value]}`}
                  accessibilityState={{ selected: active, disabled: busy }}
                >
                  <Text
                    style={[
                      styles.outcomeText,
                      largeText && largeTextStyles.label,
                      active && {
                        color: VISIT_OUTCOME_CHIP_COLORS[value].color,
                      },
                    ]}
                  >
                    {VISIT_OUTCOME_LABELS[value]}
                  </Text>
                </Touchable>
              );
            })}
            <Touchable
              style={[
                styles.summaryButton,
                largeText && styles.summaryButtonLarge,
              ]}
              onPress={() => setEditing(!editing)}
              hitSlop={{ top: 4, bottom: 4 }}
              accessibilityRole="button"
            >
              <Ionicons
                name="pencil-outline"
                size={12}
                color={colors.mutedForeground}
              />
              <Text
                style={[
                  styles.summaryButtonText,
                  largeText && largeTextStyles.label,
                ]}
              >
                {summary ? 'Edit summary' : 'Add summary'}
              </Text>
            </Touchable>
          </View>
          {logged ? (
            <Text style={styles.synced}>Synced with Appointments history</Text>
          ) : null}
          {error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </>
      ) : null}

      {!isFuture && !editing && summary ? (
        <View style={styles.summaryBox}>
          <Text style={styles.summaryLabel}>VISIT SUMMARY & TAKEAWAYS</Text>
          <Text style={styles.summaryText}>{summary}</Text>
          <CarePlanFollowUp
            onUpdateMedications={onUpdateMedications}
            onUpdateRoutines={onUpdateRoutines}
            onUpdateAlsfrs={onUpdateAlsfrs}
          />
        </View>
      ) : null}

      {!isFuture && editing ? (
        <MedicationNoteEditor
          copy={summaryCopy(notHeld)}
          note={summary}
          onCancel={() => setEditing(false)}
          onSave={async (text) => {
            if (busyRef.current) return 'failed';
            const saved = await locked(() =>
              onLog({
                occurrenceId: visit.id,
                outcome: visit.outcome,
                visitSummary: text,
              }),
            );
            if (!saved) return 'failed';
            setEditing(false);
            return 'saved';
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    rowGap: 6,
    columnGap: 8,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontFamily: fonts.serif, fontSize: 16 },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    flexShrink: 1,
    rowGap: 4,
    columnGap: 12,
  },
  manage: { fontFamily: fonts.mono, fontSize: 14, color: colors.primary },
  pill: { borderRadius: 12, paddingVertical: 4, paddingHorizontal: 10 },
  pillText: { fontFamily: fonts.mono, fontSize: 14 },
  empty: {
    fontSize: 14,
    color: colors.mutedForeground,
    fontStyle: 'italic',
    marginTop: 10,
  },
  // At large text the visit reaches into the outer card's padding and keeps less of its own, so a word
  // such as "modifications" that fits the screen's content width is not broken by the nested card
  // (issue #138, QA round 1).
  visitLarge: { marginHorizontal: -14, paddingHorizontal: 8 },
  visit: {
    marginTop: 12,
    padding: 12,
    gap: 10,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.mutedTint,
  },
  visitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  visitTitleBlock: { flex: 1 },
  // At large text the time and its button go under the title, so the title keeps the card's width.
  stacked: { flexDirection: 'column' },
  timeBlockStacked: { alignItems: 'flex-start' },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  visitTitle: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  chip: {
    maxWidth: '100%',
    borderRadius: 12,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  chipText: { fontFamily: fonts.mono, fontSize: 14 },
  time: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  outcomeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  outcomeButton: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
  },
  // Full width, little side padding: "Cancelled" is wider than the button at the largest text size.
  outcomeButtonLarge: {
    paddingHorizontal: 6,
    alignItems: 'center',
    paddingVertical: 4,
  },
  summaryButtonLarge: { marginLeft: 0, justifyContent: 'center' },
  outcomeText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  timeBlock: { alignItems: 'flex-end', gap: 6 },
  prepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  // At large text the icon sits above the note, so the note has the visit's full width.
  prepTextStacked: { flex: 0, alignSelf: 'stretch' },
  prepText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    fontStyle: 'italic',
    color: colors.mutedForeground,
  },
  prepLabel: {
    fontFamily: fonts.mono,
    fontSize: 14,
    fontStyle: 'normal',
    letterSpacing: 0.5,
  },
  summaryButton: {
    marginLeft: 'auto',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 10,
  },
  summaryButtonText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  synced: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  error: { fontSize: 14, color: colors.destructive },
  summaryBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  summaryLabel: { ...labelText, fontSize: 14, color: colors.accent },
  summaryText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 19,
    color: colors.foreground,
    marginTop: 2,
  },
});
