import { useRef, useState } from 'react';
import { StyleSheet, Text, View, FlatList, RefreshControl } from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppointments } from './hooks/useAppointments';
import { shownPrepNotes } from './hooks/appointmentHookTypes';
import { useCanLoadAppointments } from './hooks/useCanLoadAppointments';
import type {
  PastAppointmentsQuery,
  UpcomingAppointmentsQuery,
} from '../../gql/graphql';
import { useJournalRequests } from '../journal/journalStore';
import { useJumpTo } from '../../shared/navigation/useJumpTo';
import { formatVisitDateTime } from '../../shared/utils/date';
import { formatRepeatSummary } from '../../shared/utils/repeat';
import {
  VISIT_OUTCOME_CHIP_COLORS,
  VISIT_OUTCOME_LABELS,
  isClosedWithoutVisit,
} from './visitOutcome';
import {
  PrimaryAddButton,
  colors,
  fonts,
  labelText,
  radii,
  HEADING_MAX_SCALE,
  useLargeText,
} from '../../shared/ui';
import AppointmentSheet, { type EditableAppointment } from './AppointmentSheet';
import VisitOutcomeSheet, { type LoggableVisit } from './VisitOutcomeSheet';
import CarePlanFollowUp from './CarePlanFollowUp';
import { useVisitAlsfrsCheckin } from '../alsfrs/VisitAlsfrsCheckin';
import LoadingView from '../../shared/components/LoadingView';
import ErrorView from '../../shared/components/ErrorView';

type UpcomingVisit = UpcomingAppointmentsQuery['upcomingAppointments'][number];
type PastVisit = PastAppointmentsQuery['pastAppointmentOccurrences'][number];
type Mode = 'upcoming' | 'past';

const MODALITY_LABELS = {
  IN_PERSON: 'In-person',
  TELEHEALTH: 'Telehealth',
} as const;

// The visit as the sheet edits it: the appointment's own id and stored schedule, with the next
// visit's day and time (what the card shows). Provider, location and modality come from the visit.
function toEditable(visit: UpcomingVisit): EditableAppointment {
  return {
    id: visit.appointment.id,
    title: visit.appointment.title,
    providerName: visit.providerName,
    modality: visit.modality,
    date: visit.date,
    timeOfDay: visit.timeOfDay,
    location: visit.location,
    notes: visit.appointment.notes,
    scheduleFrom: visit.appointment.scheduleFrom,
    startDate: visit.appointment.startDate,
    visitsRemaining: visit.appointment.visitsRemaining,
    repeat: visit.appointment.repeat ?? null,
  };
}

function Chip({
  label,
  background,
  color,
  icon,
}: {
  label: string;
  background: string;
  color: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={[styles.chip, { backgroundColor: background }]}>
      {icon ? <Ionicons name={icon} size={11} color={color} /> : null}
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

function ModalityChip({ modality }: { modality: UpcomingVisit['modality'] }) {
  const telehealth = modality === 'TELEHEALTH';
  return (
    <Chip
      label={MODALITY_LABELS[modality]}
      background={
        telehealth ? 'rgba(46, 114, 100, 0.1)' : 'rgba(45, 90, 107, 0.1)'
      }
      color={telehealth ? colors.accent : colors.primary}
    />
  );
}

function DetailBoxes({
  dateLabel,
  visit,
}: {
  dateLabel: string;
  visit: UpcomingVisit | PastVisit;
}) {
  const largeText = useLargeText();
  return (
    <View style={[styles.detailRow, largeText && styles.stacked]}>
      <View style={[styles.detailBox, largeText && styles.detailBoxStacked]}>
        <Text style={styles.detailLabel}>{dateLabel}</Text>
        <Text style={styles.detailValue}>
          {formatVisitDateTime(visit.date, visit.timeOfDay)}
        </Text>
      </View>
      <View style={[styles.detailBox, largeText && styles.detailBoxStacked]}>
        <Text style={styles.detailLabel}>LOCATION</Text>
        <Text style={styles.detailValue}>{visit.location}</Text>
      </View>
    </View>
  );
}

function ActionButton({
  label,
  icon,
  color,
  onPress,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  color: string;
  onPress: () => void;
}) {
  const largeText = useLargeText();
  return (
    <Touchable
      style={[styles.action, largeText && styles.actionStacked]}
      onPress={onPress}
      accessibilityRole="button"
    >
      {icon ? <Ionicons name={icon} size={14} color={color} /> : null}
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Touchable>
  );
}

function UpcomingCard({
  visit,
  isToday,
  onViewJournal,
  onLogOutcome,
  onEdit,
}: {
  visit: UpcomingVisit;
  isToday: boolean;
  onViewJournal: () => void;
  onLogOutcome: () => void;
  onEdit: () => void;
}) {
  const largeText = useLargeText();
  const notes = shownPrepNotes(visit);
  const repeat = visit.appointment.repeat;
  return (
    <View style={[styles.card, isToday && styles.cardToday]}>
      <View style={[styles.cardHeader, largeText && styles.stacked]}>
        <View style={largeText ? undefined : styles.cardTitleBlock}>
          <View style={styles.chipRow}>
            <Text style={styles.title}>{visit.appointment.title}</Text>
            {isToday ? (
              <Chip
                label="Today"
                background="rgba(45, 90, 107, 0.12)"
                color={colors.primary}
              />
            ) : null}
            {repeat ? (
              <Chip
                label="Recurring"
                background="rgba(46, 114, 100, 0.1)"
                color={colors.accent}
                icon="repeat"
              />
            ) : null}
          </View>
          <Text style={styles.provider}>{visit.providerName}</Text>
        </View>
        {largeText ? (
          <View style={styles.chipAlignStart}>
            <ModalityChip modality={visit.modality} />
          </View>
        ) : (
          <ModalityChip modality={visit.modality} />
        )}
      </View>

      <DetailBoxes
        dateLabel={repeat ? 'NEXT OCCURRENCE' : 'DATE & TIME'}
        visit={visit}
      />

      {repeat ? (
        <View style={styles.repeatLine}>
          <Ionicons name="repeat" size={14} color={colors.primary} />
          <Text style={styles.repeatText}>{formatRepeatSummary(repeat)}</Text>
        </View>
      ) : null}

      {notes ? (
        <View style={styles.notesRow}>
          <Ionicons
            name="document-text-outline"
            size={14}
            color={colors.mutedForeground}
          />
          <Text style={styles.notes}>{notes}</Text>
        </View>
      ) : null}

      <View style={[styles.actionRow, largeText && styles.stacked]}>
        {isToday && !visit.logged ? (
          <ActionButton
            label="Log visit outcome"
            icon="checkmark-circle-outline"
            color={colors.accent}
            onPress={onLogOutcome}
          />
        ) : (
          <ActionButton
            label="View in Journal"
            icon="book-outline"
            color={colors.mutedForeground}
            onPress={onViewJournal}
          />
        )}
        {!largeText && <View style={styles.actionDivider} />}
        <ActionButton
          label="Prep notes"
          color={colors.mutedForeground}
          onPress={onEdit}
        />
        {!largeText && <View style={styles.actionDivider} />}
        <ActionButton
          label="Edit"
          icon="pencil-outline"
          color={colors.primary}
          onPress={onEdit}
        />
      </View>
    </View>
  );
}

function PastCard({
  visit,
  isToday,
  onViewJournal,
  onLogOutcome,
  onUpdateMedications,
  onUpdateRoutines,
  onUpdateAlsfrs,
}: {
  visit: PastVisit;
  // The visit is today's: it is in this list because it was logged.
  isToday: boolean;
  onViewJournal: () => void;
  onLogOutcome: () => void;
  onUpdateMedications: () => void;
  onUpdateRoutines: () => void;
  onUpdateAlsfrs: () => void;
}) {
  const largeText = useLargeText();
  const notes = shownPrepNotes(visit);
  const summary = visit.visitSummary?.trim() ? visit.visitSummary : null;
  const isSeries = visit.appointment.repeat != null;
  const closedWithoutVisit = isClosedWithoutVisit(visit.outcome);
  return (
    <View style={styles.card}>
      <View style={[styles.cardHeader, largeText && styles.stacked]}>
        <View style={largeText ? undefined : styles.cardTitleBlock}>
          <View style={styles.chipRow}>
            <Text style={styles.title}>{visit.appointment.title}</Text>
            {visit.needsOutcome ? (
              <Chip
                label="Needs outcome log"
                background={colors.warningTint}
                color={colors.warning}
              />
            ) : visit.outcome ? (
              <Chip
                label={VISIT_OUTCOME_LABELS[visit.outcome]}
                background={VISIT_OUTCOME_CHIP_COLORS[visit.outcome].background}
                color={VISIT_OUTCOME_CHIP_COLORS[visit.outcome].color}
              />
            ) : null}
            {isToday ? (
              <Chip
                label="Logged today"
                background={colors.primaryTint}
                color={colors.primary}
              />
            ) : null}
            {isSeries ? (
              <Chip
                label="Series occurrence"
                background={colors.muted}
                color={colors.mutedForeground}
                icon="repeat"
              />
            ) : null}
          </View>
          <Text style={styles.provider}>{visit.providerName}</Text>
        </View>
        {largeText ? (
          <View style={styles.chipAlignStart}>
            <ModalityChip modality={visit.modality} />
          </View>
        ) : (
          <ModalityChip modality={visit.modality} />
        )}
      </View>

      <DetailBoxes dateLabel="DATE & TIME" visit={visit} />

      {notes ? (
        <View style={styles.notesRow}>
          <Ionicons
            name="document-text-outline"
            size={14}
            color={colors.mutedForeground}
          />
          <View style={styles.flex}>
            <Text style={styles.smallLabel}>PRE-VISIT PREP NOTES</Text>
            <Text style={styles.notes}>{notes}</Text>
          </View>
        </View>
      ) : null}

      <View style={[styles.summaryBox, !summary && styles.summaryBoxEmpty]}>
        <Text style={[styles.smallLabel, { color: colors.accent }]}>
          {closedWithoutVisit
            ? 'CANCELLATION / FOLLOW-UP NOTE'
            : 'POST-VISIT SUMMARY & TAKEAWAYS'}
        </Text>
        {summary ? (
          <Text style={styles.summaryText}>{summary}</Text>
        ) : (
          <Text style={styles.summaryEmpty}>
            No clinical takeaways recorded yet — add lab results, care
            adjustments, or follow-up steps.
          </Text>
        )}
      </View>

      {summary ? (
        <CarePlanFollowUp
          onUpdateMedications={onUpdateMedications}
          onUpdateRoutines={onUpdateRoutines}
          onUpdateAlsfrs={onUpdateAlsfrs}
        />
      ) : null}

      <View style={styles.pastFooter}>
        <View style={styles.lockLine}>
          <Ionicons
            name="lock-closed-outline"
            size={14}
            color={colors.mutedForeground}
          />
          <Text style={styles.lockText}>
            {isSeries ? 'Part of a series' : 'Single occurrence'} · Schedule
            locked
          </Text>
        </View>
        <Touchable
          style={styles.journalLink}
          onPress={onViewJournal}
          accessibilityRole="button"
        >
          <Ionicons name="book-outline" size={14} color={colors.primary} />
          <Text style={styles.journalLinkText}>View day in Journal</Text>
        </Touchable>
        <Touchable
          style={styles.logButton}
          onPress={onLogOutcome}
          accessibilityRole="button"
        >
          <Ionicons name="pencil-outline" size={14} color={colors.primary} />
          <Text style={styles.logButtonText}>
            {visit.logged ? 'Edit visit log' : 'Log outcome & summary'}
          </Text>
        </Touchable>
      </View>
    </View>
  );
}

// `key` changes on every open so the sheet's form starts fresh; `open` is false while the sheet
// slides away, so the form keeps its content until it is gone.
type SheetState = {
  key: number;
  open: boolean;
  // The phone's local date when the sheet opened, which the list on screen was read with.
  today: string;
  appointment?: EditableAppointment;
  todayLogged: boolean;
};

// The visit whose outcome sheet is open; `key` and `open` work as for SheetState.
type OutcomeSheetState = { key: number; open: boolean; visit: LoggableVisit };

export default function AppointmentsScreen() {
  const canLoad = useCanLoadAppointments();
  const jumpTo = useJumpTo('Appointments');
  const showJournalDate = useJournalRequests((s) => s.showDate);
  const { today, upcoming, past, needsOutcomeCount, loading, error, refetch } =
    useAppointments(!canLoad);
  const [mode, setMode] = useState<Mode>('upcoming');
  const largeText = useLargeText();
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [outcomeSheet, setOutcomeSheet] = useState<OutcomeSheetState | null>(
    null,
  );

  // Today's visit of the appointment has an outcome or summary: the upcoming card is today's
  // visit, or today's visit is already in the past list.
  function isLoggedToday(appointmentId: string): boolean {
    return (
      upcoming.some(
        (v) =>
          v.appointment.id === appointmentId && v.date === today && v.logged,
      ) ||
      past.some(
        (v) =>
          v.appointment.id === appointmentId && v.date === today && v.logged,
      )
    );
  }

  function openSheet(appointment?: EditableAppointment) {
    setSheet((prev) => ({
      key: (prev?.key ?? 0) + 1,
      open: true,
      today,
      appointment,
      todayLogged: appointment ? isLoggedToday(appointment.id) : false,
    }));
  }
  const closeSheet = () =>
    setSheet((prev) => (prev ? { ...prev, open: false } : prev));

  function openOutcomeSheet(visit: LoggableVisit) {
    setOutcomeSheet((prev) => ({
      key: (prev?.key ?? 0) + 1,
      open: true,
      visit,
    }));
  }
  const closeOutcomeSheet = () =>
    setOutcomeSheet((prev) => (prev ? { ...prev, open: false } : prev));

  const alsfrs = useVisitAlsfrsCheckin();
  // "Update ALSFRS-R" in the outcome sheet: the ALSFRS-R sheet opens only after the outcome sheet
  // has slid away, because a second Modal opened while the first is still showing may not present
  // on iOS.
  const pendingAlsfrs = useRef<LoggableVisit | null>(null);
  function openPendingAlsfrs() {
    const visit = pendingAlsfrs.current;
    pendingAlsfrs.current = null;
    if (visit) alsfrs.open(visit);
  }

  function openJournalOn(date: string) {
    showJournalDate(date);
    jumpTo('Journal');
  }

  async function handleRefresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  if (loading || !canLoad) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <LoadingView label="Loading appointments…" />
      </SafeAreaView>
    );
  }
  if (error) {
    return (
      <SafeAreaView style={styles.screen} edges={[]}>
        <ErrorView
          message="Couldn't load appointments."
          onRetry={() => refetch()}
        />
      </SafeAreaView>
    );
  }

  const header = (
    <View>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text
            maxFontSizeMultiplier={HEADING_MAX_SCALE}
            style={styles.headerTitle}
          >
            Appointments
          </Text>
          <Text style={styles.headerSubtitle}>
            Schedule upcoming visits and review clinical takeaways across your
            care history
          </Text>
        </View>
        <PrimaryAddButton label="Add appointment" onPress={() => openSheet()} />
      </View>

      <View style={largeText ? [styles.banner, styles.stacked] : styles.banner}>
        <View style={styles.bannerIcon}>
          <Ionicons name="medkit-outline" size={16} color={colors.primary} />
        </View>
        <View style={largeText ? undefined : styles.flex}>
          <Text style={styles.bannerTitle}>
            Log visit outcomes here or directly from your daily Journal
          </Text>
          {needsOutcomeCount > 0 ? (
            <View style={styles.bannerTag}>
              <Text style={styles.bannerTagText}>
                {needsOutcomeCount}{' '}
                {needsOutcomeCount === 1 ? 'visit needs' : 'visits need'}{' '}
                summary
              </Text>
            </View>
          ) : null}
          <Text style={styles.bannerBody}>
            Prep notes help before your visit; attendance and clinical takeaways
            sync automatically between Past appointments and that day&apos;s
            Journal entry.
          </Text>
          {needsOutcomeCount > 0 && mode !== 'past' ? (
            <Touchable
              style={styles.bannerLink}
              onPress={() => setMode('past')}
              accessibilityRole="button"
            >
              <Text style={styles.bannerLinkText}>Review past visits →</Text>
            </Touchable>
          ) : null}
        </View>
      </View>

      {/* At large text the two options go one under the other, so neither runs off the screen. */}
      <View style={largeText ? [styles.switch, styles.stacked] : styles.switch}>
        {(
          [
            ['upcoming', 'Upcoming', upcoming.length],
            ['past', 'Past appointments', past.length],
          ] as const
        ).map(([value, label, count]) => (
          <Touchable
            key={value}
            style={[
              largeText
                ? [styles.switchOption, styles.switchOptionStacked]
                : styles.switchOption,
              mode === value && styles.switchOn,
            ]}
            onPress={() => setMode(value)}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === value }}
          >
            <Text
              style={[styles.switchText, mode === value && styles.switchTextOn]}
            >
              {label}
            </Text>
            <View
              style={[styles.switchCount, mode === value && styles.countOn]}
            >
              <Text
                style={[
                  styles.switchCountText,
                  mode === value && styles.switchTextOn,
                ]}
              >
                {count}
              </Text>
            </View>
          </Touchable>
        ))}
      </View>
    </View>
  );

  const listProps = {
    contentContainerStyle: styles.listContent,
    ListHeaderComponent: header,
    refreshControl: (
      <RefreshControl
        refreshing={refreshing}
        onRefresh={handleRefresh}
        tintColor={colors.primary}
      />
    ),
  };

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
      {mode === 'upcoming' ? (
        <FlatList
          {...listProps}
          data={upcoming}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <EmptyState message="No upcoming appointments scheduled." />
          }
          renderItem={({ item }) => (
            <UpcomingCard
              visit={item}
              isToday={item.date === today}
              onViewJournal={() => openJournalOn(item.date)}
              onLogOutcome={() => openOutcomeSheet(item)}
              onEdit={() => openSheet(toEditable(item))}
            />
          )}
        />
      ) : (
        <FlatList
          {...listProps}
          data={past}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <EmptyState message="No past appointments have been recorded." />
          }
          renderItem={({ item }) => (
            <PastCard
              visit={item}
              isToday={item.date === today}
              onViewJournal={() => openJournalOn(item.date)}
              onLogOutcome={() => openOutcomeSheet(item)}
              onUpdateMedications={() => jumpTo('Medications')}
              onUpdateRoutines={() => jumpTo('Tasks')}
              onUpdateAlsfrs={() => alsfrs.open(item)}
            />
          )}
        />
      )}
      {sheet ? (
        <AppointmentSheet
          key={`appointment-${sheet.key}`}
          visible={sheet.open}
          today={sheet.today}
          appointment={sheet.appointment}
          todayLogged={sheet.todayLogged}
          onClose={closeSheet}
        />
      ) : null}
      {outcomeSheet ? (
        <VisitOutcomeSheet
          key={`outcome-${outcomeSheet.key}`}
          visible={outcomeSheet.open}
          visit={outcomeSheet.visit}
          onClose={closeOutcomeSheet}
          onUpdateAlsfrs={(visit) => {
            pendingAlsfrs.current = visit;
          }}
          onDismissed={openPendingAlsfrs}
        />
      ) : null}
      {alsfrs.sheet}
    </SafeAreaView>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons
        name="calendar-outline"
        size={24}
        color={colors.mutedForeground}
      />
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  listContent: { padding: 16 },
  header: { marginBottom: 0 },
  headerText: { marginBottom: 16 },
  headerTitle: { fontFamily: fonts.serif, fontSize: 24 },
  headerSubtitle: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 2,
  },
  banner: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: 'rgba(45, 90, 107, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.6)',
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
    backgroundColor: colors.warningTint,
    borderRadius: 12,
    paddingVertical: 2,
    paddingHorizontal: 8,
    marginTop: 6,
  },
  bannerTagText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.warning,
  },
  bannerBody: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 18,
    color: colors.mutedForeground,
    marginTop: 6,
  },
  bannerLink: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.6)',
    borderRadius: radii.lg,
    paddingVertical: 8,
    paddingHorizontal: 14,
    marginTop: 10,
  },
  bannerLinkText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
  },
  switch: {
    flexDirection: 'row',
    backgroundColor: 'rgba(230, 226, 218, 0.6)',
    borderRadius: radii.lg,
    padding: 4,
    marginBottom: 16,
  },
  switchOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    borderRadius: radii.md,
  },
  switchOptionStacked: { flex: 0, flexWrap: 'wrap' },
  switchOn: { backgroundColor: colors.card },
  switchText: {
    flexShrink: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  switchTextOn: { color: colors.primary },
  switchCount: {
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 10,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  countOn: { backgroundColor: 'rgba(45, 90, 107, 0.1)' },
  switchCountText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 12,
    gap: 12,
  },
  cardToday: {
    borderColor: 'rgba(45, 90, 107, 0.6)',
    borderWidth: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardTitleBlock: { flex: 1 },
  // At large text side-by-side parts go one under the other, so each keeps the full width.
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  chipAlignStart: { alignSelf: 'flex-start' },
  actionStacked: { flex: 0, justifyContent: 'flex-start' },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  title: { fontFamily: fonts.serif, fontSize: 17, flexShrink: 1 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 12,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  chipText: { fontFamily: fonts.mono, fontSize: 14 },
  provider: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 4,
  },
  detailRow: { flexDirection: 'row', gap: 8 },
  detailBox: {
    flex: 1,
    backgroundColor: 'rgba(230, 226, 218, 0.4)',
    borderRadius: radii.lg,
    padding: 10,
  },
  detailBoxStacked: { flex: 0 },
  detailLabel: { ...labelText, fontSize: 14 },
  detailValue: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    marginTop: 2,
  },
  repeatLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(45, 90, 107, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.6)',
    borderRadius: radii.lg,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  repeatText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.primary,
    flexShrink: 1,
  },
  notesRow: { flexDirection: 'row', gap: 8 },
  notes: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    fontStyle: 'italic',
    flex: 1,
  },
  smallLabel: { ...labelText, fontSize: 14, marginBottom: 2 },
  summaryBox: {
    backgroundColor: 'rgba(46, 114, 100, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(46, 114, 100, 0.6)',
    borderRadius: radii.lg,
    padding: 12,
  },
  summaryBoxEmpty: {
    backgroundColor: 'rgba(230, 226, 218, 0.25)',
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  summaryText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 21,
    color: colors.foreground,
  },
  summaryEmpty: {
    fontFamily: fonts.sans,
    fontSize: 14,
    fontStyle: 'italic',
    color: colors.mutedForeground,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 4,
  },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    // Three actions share one row: on a narrow phone (iPhone SE) a label wraps inside its cell
    // instead of spilling over the divider and the card edge.
    paddingHorizontal: 4,
  },
  actionText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: fonts.sans,
    fontSize: 14,
  },
  actionDivider: { width: 1, height: 16, backgroundColor: colors.border },
  pastFooter: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    gap: 8,
  },
  lockLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lockText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  journalLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  journalLinkText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.primary,
  },
  logButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(45, 90, 107, 0.6)',
    borderRadius: radii.lg,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  logButtonText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.primary,
  },
  empty: {
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 32,
  },
  emptyText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    textAlign: 'center',
  },
});
