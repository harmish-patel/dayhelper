import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';
import { SESSION_NOTE_MAX_LENGTH } from '../../shared/rules/occurrence/sessionNote';

import MedicationNoteEditor, {
  type NoteEditorCopy,
} from './MedicationNoteEditor';
import {
  CARE_ROUTINE_NOTE_REFUSED_ERROR,
  CARE_ROUTINE_NOTE_SAVE_ERROR,
  type CareSessionRow,
  type SetCareRoutineNoteResult,
} from '../careRoutines/hooks/careRoutineHookTypes';
import {
  colors,
  fonts,
  HEADING_MAX_SCALE,
  radii,
  useLargeText,
} from '../../shared/ui';
import CategoryIcon from '../../shared/components/CategoryIcon';
import { healthCategoryLabel } from '../../shared/platformFeatures';
import { formatTimeOfDay } from '../../shared/utils/date';

export type CareSession = CareSessionRow & { done: boolean };

export const NO_CARE_TASKS = 'No tasks scheduled.';

const CATEGORY_LABELS: Record<string, string> = {
  get HEALTH() {
    return healthCategoryLabel();
  },
  HOME: 'Home',
  ERRANDS: 'Errands',
  PERSONAL: 'Personal',
};

// "9:00 AM · 10 min · Health"; a routine with no duration leaves that part out.
function detailLine(session: CareSession): string {
  return [
    formatTimeOfDay(session.timeOfDay),
    session.durationMinutes ? `${session.durationMinutes} min` : null,
    CATEGORY_LABELS[session.routine.category] ?? session.routine.category,
  ]
    .filter(Boolean)
    .join(' · ');
}

const CARE_NOTE_PRESETS = ['Changed today', 'Skipped today'] as const;

// The note editor's wording: a done task has a "task note", a past one nobody ticked a
// "reason skipped", today's untouched one a "session or status note".
function noteCopy(done: boolean, isPast: boolean): NoteEditorCopy {
  return {
    label: done
      ? 'TASK NOTE'
      : isPast
        ? 'REASON SKIPPED'
        : 'TASK OR STATUS NOTE',
    placeholder: done
      ? 'Note what changed, or who helped...'
      : 'Note why this task was skipped, or what changed...',
    accessibilityLabel: 'Task note',
    maxLength: SESSION_NOTE_MAX_LENGTH,
    saveError: CARE_ROUTINE_NOTE_SAVE_ERROR,
    refusedError: CARE_ROUTINE_NOTE_REFUSED_ERROR,
    presets: CARE_NOTE_PRESETS,
  };
}

type Props = {
  sessions: readonly CareSession[];
  isFuture: boolean;
  isPast: boolean;
  onToggle: (session: CareSession) => void;
  onSaveNote: (
    session: CareSession,
    text: string,
  ) => Promise<SetCareRoutineNoteResult>;
  onManageRoutines: () => void;
};

// The Journal's "Tasks" card for the selected day. Mount it with `key` set to the day, so
// switching day closes an open editor and drops its draft.
export default function CareTasksCard({
  sessions,
  isFuture,
  isPast,
  onToggle,
  onSaveNote,
  onManageRoutines,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const largeText = useLargeText();
  const doneCount = sessions.filter((session) => session.done).length;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="clipboard-outline" size={16} color={colors.primary} />
          <Text maxFontSizeMultiplier={HEADING_MAX_SCALE} style={styles.title}>
            Tasks
          </Text>
        </View>
        <View style={styles.headerRight}>
          {sessions.length > 0 && (
            <Text style={styles.count}>
              {isFuture
                ? `${sessions.length} scheduled`
                : `${doneCount}/${sessions.length} complete`}
            </Text>
          )}
          <Touchable
            onPress={onManageRoutines}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.manage}>Manage tasks</Text>
          </Touchable>
        </View>
      </View>

      {sessions.length === 0 ? (
        <Text style={styles.empty}>{NO_CARE_TASKS}</Text>
      ) : (
        sessions.map((session) => {
          const editing = !isFuture && editingId === session.id;
          const title = session.routine.title;
          const toggle = () => onToggle(session);
          const trailing = isFuture ? (
            <Ionicons
              testID="care-repeat-icon"
              name="repeat"
              size={16}
              color={colors.accent}
              style={styles.repeat}
            />
          ) : (
            <Touchable
              style={styles.noteButton}
              onPress={() => setEditingId(editing ? null : session.id)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`${session.note ? 'Edit' : 'Add'} note for ${title}`}
            >
              <Ionicons
                name="pencil-outline"
                size={12}
                color={colors.mutedForeground}
              />
              <Text style={styles.noteButtonText}>
                {session.note ? 'Edit note' : 'Add note'}
              </Text>
            </Touchable>
          );
          const circle = (
            <Touchable
              disabled={isFuture}
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel={
                session.done
                  ? `Mark ${title} ${isPast ? 'skipped' : 'incomplete'}`
                  : `Mark ${title} complete`
              }
              accessibilityState={{
                disabled: isFuture,
                checked: session.done,
              }}
              testID={
                isFuture
                  ? 'care-circle-future'
                  : session.done
                    ? 'care-circle-done'
                    : 'care-circle-open'
              }
              style={styles.circleHit}
            >
              <View
                style={[
                  styles.circle,
                  isFuture && styles.circleFuture,
                  !isFuture && session.done && styles.circleDone,
                ]}
              >
                {!isFuture && session.done && (
                  <Ionicons
                    name="checkmark"
                    size={14}
                    color={colors.primaryForeground}
                  />
                )}
              </View>
              {/* Inside the circle's tap area, so it takes no width from the title and no height
                  from the row. */}
              <CategoryIcon category={session.routine.category} size={14} />
            </Touchable>
          );
          const rowText = (
            <View style={largeText ? undefined : styles.rowText}>
              {/* Tapping the title or detail also toggles; the circle is the one accessible
                  control, so a screen reader does not meet the same action twice. */}
              <Touchable
                accessible={false}
                disabled={isFuture}
                onPress={toggle}
              >
                <View style={styles.titleLine}>
                  <Text
                    style={[
                      styles.routineTitle,
                      session.done && styles.routineTitleDone,
                    ]}
                  >
                    {title}
                  </Text>
                  {isPast && (
                    <View
                      style={[
                        styles.chip,
                        session.done ? styles.chipDone : styles.chipSkipped,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          session.done
                            ? styles.chipTextDone
                            : styles.chipTextSkipped,
                        ]}
                      >
                        {session.done ? 'Completed' : 'Skipped'}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.detail}>{detailLine(session)}</Text>
              </Touchable>
              {!editing && !!session.note && (
                <Text style={styles.noteText}>{session.note}</Text>
              )}
            </View>
          );
          return (
            <View key={session.id} style={styles.row}>
              {/* At large text the circle and the note button share the top line and the title gets
                  the row's whole width below them, instead of a narrow column between them. */}
              {largeText ? (
                <>
                  <View style={styles.topRowLarge}>
                    {circle}
                    {trailing}
                  </View>
                  {rowText}
                </>
              ) : (
                <View style={styles.rowMain}>
                  {circle}
                  {rowText}
                  {trailing}
                </View>
              )}

              {editing && (
                <MedicationNoteEditor
                  copy={noteCopy(session.done, isPast)}
                  note={session.note}
                  onCancel={() => setEditingId(null)}
                  onSave={async (text) => {
                    const saved = await onSaveNote(session, text);
                    if (saved === 'saved') setEditingId(null);
                    return saved;
                  }}
                />
              )}
            </View>
          );
        })
      )}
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
    gap: 8,
    marginBottom: 10,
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
  count: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  manage: { fontFamily: fonts.mono, fontSize: 14, color: colors.primary },
  empty: { fontSize: 14, color: colors.mutedForeground, fontStyle: 'italic' },
  row: {
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  rowMain: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  // The 44 dp tap area; the 20 dp circle and the category icon are drawn inside it.
  circleHit: { width: 44, alignItems: 'center', gap: 4 },
  circle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginTop: 2,
    borderWidth: 1,
    borderColor: colors.mutedForeground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleFuture: {
    borderColor: colors.border,
    backgroundColor: colors.muted,
  },
  circleDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  rowText: { flex: 1 },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  routineTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.foreground,
  },
  routineTitleDone: {
    color: colors.mutedForeground,
    textDecorationLine: 'line-through',
  },
  chip: { borderRadius: 10, paddingVertical: 2, paddingHorizontal: 8 },
  chipDone: { backgroundColor: colors.secondary },
  chipSkipped: { backgroundColor: colors.muted },
  chipText: { fontFamily: fonts.mono, fontSize: 14 },
  chipTextDone: { color: colors.accent },
  chipTextSkipped: { color: colors.mutedForeground },
  detail: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 2,
  },
  noteText: {
    fontSize: 14,
    color: colors.foreground,
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  repeat: { marginTop: 4 },
  topRowLarge: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  noteButton: {
    flexShrink: 1,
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
    flexShrink: 1,
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
});
