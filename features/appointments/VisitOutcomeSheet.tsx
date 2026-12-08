import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';

import type { Modality, VisitOutcome } from '../../gql/graphql';
import {
  VISIT_SAVE_ERROR,
  VISIT_SUMMARY_MAX_LENGTH,
} from './hooks/appointmentHookTypes';
import { useLogVisitOutcome } from './hooks/useLogVisitOutcome';
import { formatDate, formatTimeOfDay } from '../../shared/utils/date';
import {
  VISIT_OUTCOMES,
  VISIT_OUTCOME_LABELS,
  isClosedWithoutVisit,
} from './visitOutcome';
import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
  useLargeText,
  usePlaceholder,
} from '../../shared/ui';

// The visit the sheet logs, with the details it shows locked. Both cards (Upcoming and Past)
// hand their visit over in this shape; an upcoming visit has nothing logged yet.
export type LoggableVisit = {
  id: string;
  date: string;
  timeOfDay: string;
  providerName: string;
  location: string;
  modality: Modality;
  prepNotes: string | null;
  outcome?: VisitOutcome | null;
  visitSummary?: string | null;
  appointment: { id: string; title: string; notes?: string | null };
};

const MODALITY_LABELS: Record<Modality, string> = {
  IN_PERSON: 'In-person',
  TELEHEALTH: 'Telehealth',
};

const PLACEHOLDER_ATTENDED =
  'Record test results, clinician guidance, medication or BiPAP adjustments, and next steps...';
const PLACEHOLDER_NOT_HELD =
  'Note why the visit did not occur and whether it needs to be rebooked...';

type Props = {
  visible: boolean;
  visit: LoggableVisit;
  onClose: () => void;
  // Called after the visit is saved from "Update ALSFRS-R" in the box under the summary.
  onUpdateAlsfrs: (visit: LoggableVisit) => void;
  // Called once the sheet has slid away, so the caller can open another sheet then.
  onDismissed?: () => void;
};

// "Update visit summary": logs the outcome and summary of one visit from the Appointments tab. The
// caller gives it a fresh `key` each time it opens, so the fields start from the visit's log
// ("Attended" when it has no outcome yet). A failed save keeps the sheet open with what was
// entered.
export default function VisitOutcomeSheet({
  visible,
  visit,
  onClose,
  onUpdateAlsfrs,
  onDismissed,
}: Props) {
  const hint = usePlaceholder();
  const { logVisitOutcome, saving } = useLogVisitOutcome();
  // A new log starts on "Attended"; a visit that has only a summary keeps no outcome until the
  // user picks one, so editing its summary never sets one.
  const largeText = useLargeText();
  const [outcome, setOutcome] = useState<VisitOutcome | null>(
    visit.outcome ?? (visit.visitSummary?.trim() ? null : 'ATTENDED'),
  );
  const savingRef = useRef(false);
  const [summary, setSummary] = useState(visit.visitSummary ?? '');
  const [error, setError] = useState<string | null>(null);
  const notHeld = isClosedWithoutVisit(outcome);
  const prepNotes = visit.prepNotes ?? visit.appointment.notes;

  // Saves the outcome and summary; on failure the sheet stays open with what was entered.
  async function save(): Promise<boolean> {
    if (savingRef.current) return false;
    savingRef.current = true;
    setError(null);
    let saved = false;
    try {
      saved = await logVisitOutcome(
        { occurrenceId: visit.id, outcome, visitSummary: summary },
        'appointments',
      );
    } finally {
      savingRef.current = false;
    }
    if (!saved) setError(VISIT_SAVE_ERROR);
    return saved;
  }

  async function handleSave() {
    if (await save()) onClose();
  }

  // "Update ALSFRS-R": the outcome is saved first; a failed save keeps this sheet and opens nothing.
  async function handleUpdateAlsfrs() {
    if (await save()) {
      onClose();
      onUpdateAlsfrs(visit);
    }
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    onClose();
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      onDismissed={onDismissed}
      eyebrow="COMPLETED VISIT RECORD"
      title="Update visit summary"
      footer={
        <>
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label="Save visit summary"
            variant="primary"
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : undefined}
          </SheetButton>
        </>
      }
    >
      <View style={styles.locked}>
        <View style={[styles.lockedHeader, largeText && styles.wrapRow]}>
          <View style={styles.lockedTitleRow}>
            <Ionicons
              name="lock-closed-outline"
              size={14}
              color={colors.primary}
            />
            <Text style={styles.smallLabel}>LOCKED APPOINTMENT DETAILS</Text>
          </View>
          <Text style={styles.modality}>{MODALITY_LABELS[visit.modality]}</Text>
        </View>
        <Text style={styles.visitTitle}>{visit.appointment.title}</Text>
        <Text style={styles.provider}>{visit.providerName}</Text>
        <View style={[styles.lockedRow, largeText && styles.stackColumn]}>
          <View style={[styles.lockedCell, largeText && styles.flexNone]}>
            <Text style={styles.cellLabel}>Occurred</Text>
            <Text style={styles.cellValue}>
              {`${formatDate(visit.date, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })} · ${formatTimeOfDay(visit.timeOfDay)}`}
            </Text>
          </View>
          <View style={[styles.lockedCell, largeText && styles.flexNone]}>
            <Text style={styles.cellLabel}>Location</Text>
            <Text style={styles.cellValue}>{visit.location}</Text>
          </View>
        </View>
        {prepNotes ? (
          <View style={styles.prep}>
            <Text style={styles.cellLabel}>Original pre-visit prep notes</Text>
            <Text style={styles.prepText}>{prepNotes}</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.label}>ATTENDANCE STATUS</Text>
      <View style={[styles.outcomeRow, largeText && styles.stackColumn]}>
        {VISIT_OUTCOMES.map((value) => (
          <Touchable
            key={value}
            style={[
              styles.outcomeOption,
              largeText && styles.flexNone,
              outcome === value && styles.outcomeOptionSelected,
            ]}
            onPress={() => setOutcome(value)}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="button"
            accessibilityLabel={`Visit outcome: ${VISIT_OUTCOME_LABELS[value]}`}
            accessibilityState={{ selected: outcome === value }}
          >
            <Text
              style={[
                styles.outcomeText,
                outcome === value && styles.outcomeTextSelected,
              ]}
            >
              {VISIT_OUTCOME_LABELS[value]}
            </Text>
          </Touchable>
        ))}
      </View>

      <Text style={styles.label}>
        {notHeld
          ? 'REASON OR FOLLOW-UP PLAN'
          : 'POST-VISIT SUMMARY & TAKEAWAYS'}
      </Text>
      <TextInput
        style={styles.input}
        value={summary}
        onChangeText={setSummary}
        multiline
        maxLength={VISIT_SUMMARY_MAX_LENGTH}
        placeholder={hint(
          notHeld ? PLACEHOLDER_NOT_HELD : PLACEHOLDER_ATTENDED,
        )}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Visit summary"
      />

      {outcome === 'ATTENDED' && (
        <View style={styles.alsfrsBox}>
          <View style={styles.alsfrsText}>
            <Text style={styles.alsfrsTitle}>
              Did your care team score ALSFRS-R at this visit?
            </Text>
            <Text style={styles.alsfrsHint}>
              Pre-filled with your last check-in so you only adjust changed
              domains.
            </Text>
          </View>
          <Touchable
            style={styles.alsfrsButton}
            onPress={handleUpdateAlsfrs}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Update ALSFRS-R"
          >
            <Text style={styles.alsfrsButtonText}>Update ALSFRS-R</Text>
          </Touchable>
        </View>
      )}

      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  locked: {
    backgroundColor: colors.mutedTint,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.xl,
    padding: 14,
    gap: 6,
  },
  lockedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lockedTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  smallLabel: { ...labelText, fontSize: 14 },
  modality: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  visitTitle: { fontFamily: fonts.serif, fontSize: 16 },
  provider: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  lockedRow: {
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
    marginTop: 4,
  },
  lockedCell: { flex: 1 },
  cellLabel: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  cellValue: { fontFamily: fonts.sans, fontSize: 14, marginTop: 2 },
  prep: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  prepText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    fontStyle: 'italic',
    color: colors.mutedForeground,
    marginTop: 2,
  },
  label: { ...labelText, marginBottom: 6, marginTop: 16 },
  // At large text the title and modality wrap, and side-by-side parts go one under the other.
  wrapRow: { flexWrap: 'wrap', gap: 6 },
  flexNone: { flex: 0 },
  stackColumn: { flexDirection: 'column' },
  outcomeRow: { flexDirection: 'row', gap: 8 },
  outcomeOption: {
    flex: 1,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  outcomeOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryTint,
  },
  outcomeText: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  outcomeTextSelected: { color: colors.primary },
  input: {
    minHeight: 120,
    // iOS: bounded height, scrolls inside itself (issue #136), so the caret stays above the keyboard.
    maxHeight: 200,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    textAlignVertical: 'top',
    fontFamily: fonts.sans,
    fontSize: 16,
    color: colors.foreground,
  },
  alsfrsBox: {
    marginTop: 16,
    gap: 10,
    padding: 14,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.6)',
    backgroundColor: colors.primaryTint,
  },
  alsfrsText: { gap: 2 },
  alsfrsTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.foreground,
  },
  alsfrsHint: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  alsfrsButton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.6)',
    backgroundColor: colors.card,
  },
  alsfrsButtonText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
  },
  error: { color: colors.destructive, marginTop: 12 },
});
