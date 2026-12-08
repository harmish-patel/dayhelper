import { useCallback, useRef, useState } from 'react';
import {
  Dimensions,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LineChart, type yAxisSides } from 'react-native-gifted-charts';

import { useCanLoadProfile } from './hooks/useCanLoadProfile';
import { usePhotoSupported } from './hooks/usePhotoSupported';
import { useProfile } from './hooks/useProfile';
import { getInitials } from './initials';
import {
  AvatarBadge,
  colors,
  fonts,
  HEADING_MAX_SCALE,
  labelText,
  PrimaryAddButton,
  useLargeText,
} from '../../shared/ui';
import type { ProfileScreenQuery } from '../../gql/graphql';
import {
  calculateAge,
  formatDate,
  formatShortMonthYear,
} from '../../shared/utils/date';
import {
  computeTrendPerMonth,
  formatSignedChange,
  type AssessmentChange,
} from '../alsfrs/assessmentTrend';
import { labelStep, showsLabel } from '../../shared/utils/chartLabels';
import { useAlsfrsChart } from '../alsfrs/hooks/useAlsfrsChart';
import AlsfrsLog from '../alsfrs/AlsfrsLog';
import { ChartLegend, SCORE_COLOR, WEIGHT_COLOR } from '../alsfrs/ChartLegend';
import { weightLine } from '../alsfrs/weightLine';
import {
  buildWeightChart,
  weightBoxText,
  WEIGHT_AXIS_SECTIONS,
} from '../alsfrs/weightChart';
import { useOnProfileScrollTop } from '../../shared/utils/profileScroll';
import LoadingView from '../../shared/components/LoadingView';
import ErrorView from '../../shared/components/ErrorView';
import AlsfrsCheckinSheet from '../alsfrs/AlsfrsCheckinSheet';
import YourDataRow from './YourDataRow';
import PatientProfileSheet, { RELATION_LABELS } from './PatientProfileSheet';

type Patient = NonNullable<ProfileScreenQuery['patient']>;
type Assessment = ProfileScreenQuery['functionalAssessments'][number];
const SHORT_DATE: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
};
type UpcomingVisit = ProfileScreenQuery['upcomingAppointments'][number];

// The next visit is the first of the upcoming visits: the server picks and orders them, the
// same call that fills the Appointments list.
function getNextVisitLabel(visits: UpcomingVisit[]): string | null {
  return visits[0] ? formatDate(visits[0].date) : null;
}

// The condition chip: the month when one is set, "Diagnostic evaluation" while it is being
// evaluated, and the condition alone otherwise.
function diagnosisChipText(patient: Patient): string {
  if (patient.underEvaluation)
    return `${patient.condition} · Diagnostic evaluation`;
  if (patient.diagnosisYearMonth) {
    const month = formatDate(`${patient.diagnosisYearMonth}-01`, {
      month: 'short',
      year: 'numeric',
    });
    return `${patient.condition} · Diagnosed ${month}`;
  }
  return patient.condition;
}

function carePartnerChipText(patient: Patient): string | null {
  if (!patient.carePartnerName) return null;
  const relation = patient.carePartnerRelation
    ? ` (${RELATION_LABELS[patient.carePartnerRelation]})`
    : '';
  return `Care partner: ${patient.carePartnerName}${relation}`;
}

function drawProfileCard(
  patient: Patient,
  initials: string,
  nextVisitLabel: string | null,
  onEdit: () => void,
  photoSupported: boolean,
  largeText: boolean,
) {
  const birthLine = patient.dateOfBirth
    ? `Born ${formatDate(patient.dateOfBirth)} · ${calculateAge(patient.dateOfBirth)} years old`
    : 'Primary patient care profile';
  const partnerText = carePartnerChipText(patient);

  return (
    <View style={styles.card}>
      <View style={styles.identityRow}>
        <AvatarBadge
          initials={initials}
          uri={photoSupported ? patient.avatarUrl : null}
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
          <Text style={styles.meta}>{birthLine}</Text>
        </View>
      </View>

      <View style={styles.conditionPill}>
        <Ionicons name="pulse-outline" size={14} color="#2f5865" />
        <Text style={styles.conditionText}>{diagnosisChipText(patient)}</Text>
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

      {partnerText && (
        <View style={styles.partnerPill}>
          <Ionicons name="people-outline" size={14} color={colors.accent} />
          <Text style={styles.partnerText}>{partnerText}</Text>
        </View>
      )}

      {/* At large text the two columns go one under the other, so neither is squeezed. */}
      <View style={[styles.infoRow, largeText && styles.stacked]}>
        <View style={largeText ? undefined : styles.infoCol}>
          <Text style={styles.infoLabel}>PHYSICIAN</Text>
          <Text style={styles.infoValue}>
            {patient.physicianName ?? 'Not added yet'}
          </Text>
        </View>
        <View style={largeText ? undefined : styles.infoCol}>
          <Text style={styles.infoLabel}>CENTER</Text>
          <Text style={styles.infoValue}>
            {patient.careCenterName ?? 'Not added yet'}
          </Text>
        </View>
      </View>

      <View>
        <Text style={styles.infoLabel}>NEXT VISIT</Text>
        <Text style={styles.infoValue}>
          {nextVisitLabel ?? 'None scheduled'}
        </Text>
      </View>
    </View>
  );
}

// The red / green / grey chip next to the chart title. Nothing with fewer than two entries.
function drawChangeChip(change: AssessmentChange | null) {
  if (!change) return null;
  const delta = change.total;
  const tone = delta === 0 ? 'flat' : delta > 0 ? 'up' : 'down';
  return (
    <View
      style={[
        styles.changeChip,
        tone === 'up' && { backgroundColor: colors.accentTint },
        tone === 'down' && { backgroundColor: colors.destructiveTint },
        tone === 'flat' && { backgroundColor: colors.muted },
      ]}
    >
      <Text
        style={[
          styles.changeChipText,
          tone === 'up' && { color: colors.accent },
          tone === 'down' && { color: colors.destructive },
        ]}
      >
        {delta === 0
          ? 'Stable vs prior visit'
          : `${formatSignedChange(delta)} vs prior visit`}
      </Text>
    </View>
  );
}

const AXIS_MAX_SCALE = 1.3;
const X_LABEL_WIDTH = 64; // room for "Mar '25" at the axis font size

function drawChartCard(
  assessments: Assessment[],
  trendPerMonth: number | null,
  change: AssessmentChange | null,
  selected: Assessment | null,
  onSelect: (id: string) => void,
  onClear: () => void,
  onUpdateAfterVisit: () => void,
  largeText: boolean,
) {
  const chartWidth = Dimensions.get('window').width - 64; // screen padding + card padding, both sides
  const yAxisLabelWidth = 36;
  // The axis labels sit in fixed-width columns (36 and 64 wide), so they stop growing at 1.3x: at 3x
  // "48" and "Mar '25" would overlap their neighbours. Everything else on the card scales fully.
  const fontScale = Dimensions.get('window').fontScale;
  const axisTextStyle = [
    styles.axisText,
    { fontSize: (14 * Math.min(fontScale, AXIS_MAX_SCALE)) / fontScale },
  ];

  // gifted-charts renders the y-axis label column *outside* the `width` prop, so the
  // plot area passed as `width` must already have that column's space carved out.
  const weightChart = buildWeightChart(assessments);
  // The weight axis, when there is one, takes a second label column on the right.
  const plotAreaWidth =
    chartWidth - yAxisLabelWidth - (weightChart ? yAxisLabelWidth : 0);
  const initialSpacing = 20;
  const rightLabelReserve = X_LABEL_WIDTH / 2; // room for the last point's label so it doesn't overflow the card
  const spacing =
    assessments.length > 1
      ? (plotAreaWidth - initialSpacing - rightLabelReserve) /
        (assessments.length - 1)
      : plotAreaWidth;
  // Only some points get a month label, so each one has room and is not cut off.
  const step = labelStep(spacing, X_LABEL_WIDTH);

  const scoreData = assessments.map((a, index) => ({
    value: a.total,
    label: formatShortMonthYear(a.assessmentDate),
    ...(showsLabel(index, assessments.length, step)
      ? {
          labelComponent: () => (
            <View style={{ width: spacing, alignItems: 'center' }}>
              <Text
                style={[axisTextStyle, { width: X_LABEL_WIDTH }]}
                numberOfLines={1}
              >
                {formatShortMonthYear(a.assessmentDate)}
              </Text>
            </View>
          ),
        }
      : { label: '' }),
    onPress: () => onSelect(a.id),
    // The tapped point is bigger and in the accent colour.
    ...(a.id === selected?.id && {
      dataPointColor: colors.accent,
      dataPointRadius: 6,
    }),
  }));
  const latestScore = assessments[assessments.length - 1]?.total ?? 0;
  const weight = weightLine(assessments);

  return (
    <View style={styles.card}>
      <View style={[styles.chartHeaderRow, largeText && styles.stacked]}>
        <View
          style={[
            styles.chartTitleGroup,
            largeText && styles.chartTitleStacked,
          ]}
        >
          <Text
            maxFontSizeMultiplier={HEADING_MAX_SCALE}
            style={[styles.cardTitle, styles.chartTitle]}
          >
            ALS Functional Rating Scale
          </Text>
          {drawChangeChip(change)}
        </View>
        {trendPerMonth !== null && (
          <View style={styles.trendPill}>
            <Ionicons
              name={
                trendPerMonth < 0
                  ? 'trending-down-outline'
                  : 'trending-up-outline'
              }
              size={12}
              color={trendPerMonth < 0 ? '#c0392b' : '#2f7a5c'}
            />
            <Text
              style={[
                styles.trendText,
                trendPerMonth >= 0 && { color: '#2f7a5c' },
              ]}
            >
              {trendPerMonth >= 0 ? '+' : ''}
              {trendPerMonth.toFixed(1)}/mo avg
            </Text>
          </View>
        )}
      </View>
      <Text style={styles.chartSubtitle}>
        18-month trajectory — current score:{' '}
        <Text style={styles.chartSubtitleBold}>{latestScore}/48</Text>
      </Text>
      {weight !== null && <Text style={styles.chartSubtitle}>{weight}</Text>}

      <Touchable
        style={styles.updateButton}
        onPress={onUpdateAfterVisit}
        accessibilityRole="button"
      >
        <Ionicons name="clipboard-outline" size={14} color="#fff" />
        <Text style={styles.updateButtonText}>Update after visit</Text>
      </Touchable>

      <LineChart
        data={scoreData}
        width={plotAreaWidth}
        height={140}
        maxValue={48}
        noOfSections={4}
        spacing={spacing}
        initialSpacing={initialSpacing}
        endSpacing={0}
        disableScroll
        yAxisLabelWidth={yAxisLabelWidth}
        color={SCORE_COLOR}
        thickness={2}
        dataPointsColor={SCORE_COLOR}
        dataPointsRadius={4}
        {...(weightChart && {
          secondaryData: weightChart.data,
          secondaryYAxis: {
            yAxisOffset: weightChart.low,
            maxValue: weightChart.high - weightChart.low,
            noOfSections: WEIGHT_AXIS_SECTIONS,
            yAxisSide: 1 as yAxisSides, // RIGHT; the enum itself is a runtime import the tests' chart mock lacks
            yAxisLabelWidth,
            yAxisColor: '#ddd',
            yAxisTextStyle: axisTextStyle,
          },
          secondaryLineConfig: {
            color: WEIGHT_COLOR,
            thickness: 2,
            strokeDashArray: [6, 4],
            dataPointsColor: WEIGHT_COLOR,
            dataPointsRadius: 3,
          },
        })}
        onBackgroundPress={onClear}
        yAxisColor="#ddd"
        xAxisColor="#ddd"
        rulesType="solid"
        rulesColor="#eee"
        yAxisTextStyle={axisTextStyle}
        xAxisLabelTextStyle={axisTextStyle}
      />

      {selected && (
        <View style={styles.pointBox} testID="chart-point-box">
          <View style={[styles.pointBoxRow, styles.wrapRow]}>
            <Text style={styles.pointBoxDate}>
              {formatDate(selected.assessmentDate, SHORT_DATE)}
            </Text>
            <Text style={styles.pointBoxScore}>{selected.total}/48</Text>
          </View>
          <Text style={styles.pointBoxLabel}>{selected.visitLabel}</Text>
          {weightBoxText(selected.weightLbs) !== null && (
            <Text style={styles.pointBoxLabel}>
              {weightBoxText(selected.weightLbs)}
            </Text>
          )}
          <Text style={styles.pointBoxDomains}>
            {`B ${selected.bulbar} · FM ${selected.fineMotor} · GM ${selected.grossMotor} · R ${selected.respiratory}`}
          </Text>
        </View>
      )}

      <ChartLegend showWeight={weightChart !== null} />
    </View>
  );
}

// No entry yet: the chart has nothing to draw and "Update after visit" nothing to compare with.
function drawEmptyAlsfrsCard(onAddFirst: () => void) {
  return (
    <View style={[styles.card, styles.contactEmpty]}>
      <Text maxFontSizeMultiplier={HEADING_MAX_SCALE} style={styles.cardTitle}>
        ALS Functional Rating Scale
      </Text>
      <Text style={styles.emptyText}>No scores recorded yet</Text>
      <PrimaryAddButton label="Add first check-in" onPress={onAddFirst} />
    </View>
  );
}

function drawFunctionCard(
  latest: Assessment,
  assessments: Assessment[],
  change: AssessmentChange | null,
  onAdjustLatest: () => void,
  onEditEntry: (entry: Assessment) => void,
) {
  const domains: {
    label: string;
    value: number;
    delta: number | null;
    color: string;
  }[] = [
    {
      label: 'BULBAR',
      value: latest.bulbar,
      delta: change?.bulbar ?? null,
      color: '#2f5865',
    },
    {
      label: 'FINE MOTOR',
      value: latest.fineMotor,
      delta: change?.fineMotor ?? null,
      color: '#3f8f7c',
    },
    {
      label: 'GROSS MOTOR',
      value: latest.grossMotor,
      delta: change?.grossMotor ?? null,
      color: '#7fc9a0',
    },
    {
      label: 'RESPIRATORY',
      value: latest.respiratory,
      delta: change?.respiratory ?? null,
      color: '#e0925a',
    },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.functionHeaderRow}>
        <View style={styles.functionTitle}>
          <Text
            maxFontSizeMultiplier={HEADING_MAX_SCALE}
            style={[styles.cardTitle, styles.functionTitleText]}
          >
            Function by Domain
          </Text>
          <Text style={styles.asOf}>
            {`As of ${formatDate(latest.assessmentDate, SHORT_DATE)} · ${latest.visitLabel}`}
          </Text>
        </View>
        <Touchable
          style={styles.adjustButton}
          onPress={onAdjustLatest}
          accessibilityRole="button"
        >
          <Ionicons name="create-outline" size={14} color="#2f5865" />
          <Text style={styles.adjustButtonText}>Adjust latest</Text>
        </Touchable>
      </View>

      {domains.map((domain, index) => (
        <View
          key={domain.label}
          style={[
            styles.domainRow,
            index === domains.length - 1 && { marginBottom: 0 },
          ]}
        >
          <View style={styles.domainLabelRow}>
            <Text style={styles.domainLabel}>{domain.label}</Text>
            <View style={styles.domainValueRow}>
              {domain.delta !== null && domain.delta !== 0 && (
                <View
                  style={[
                    styles.deltaBadge,
                    {
                      backgroundColor:
                        domain.delta > 0
                          ? colors.accentTint
                          : colors.destructiveTint,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.deltaBadgeText,
                      {
                        color:
                          domain.delta > 0 ? colors.accent : colors.destructive,
                      },
                    ]}
                  >
                    {formatSignedChange(domain.delta)}
                  </Text>
                </View>
              )}
              <Text style={styles.domainValue}>{domain.value}/12</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${(domain.value / 12) * 100}%`,
                  backgroundColor: domain.color,
                },
              ]}
            />
          </View>
        </View>
      ))}

      <AlsfrsLog assessments={assessments} onEdit={onEditEntry} />
    </View>
  );
}

function drawContactCard(patient: Patient, onEdit: () => void) {
  if (!patient.physicianName && !patient.careCenterName) {
    return (
      <View style={[styles.card, styles.contactCard, styles.contactEmpty]}>
        <View style={[styles.contactInfo, styles.contactInfoShrink]}>
          <View style={styles.contactIcon}>
            <Ionicons name="medkit-outline" size={18} color={colors.primary} />
          </View>
          <View style={styles.contactText}>
            <Text style={styles.contactName}>
              Connect your ALS clinic or neurologist
            </Text>
            <Text style={styles.contactCenter}>
              Keep direct clinic phone numbers and lead clinicians one tap away
            </Text>
          </View>
        </View>
        <Touchable
          style={styles.callButton}
          onPress={onEdit}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={14} color={colors.primary} />
          <Text maxFontSizeMultiplier={1.3} style={styles.callButtonText}>
            Add care team
          </Text>
        </Touchable>
      </View>
    );
  }

  const phone = patient.physicianPhone;
  return (
    <View style={[styles.card, styles.contactCard]}>
      <View style={[styles.contactInfo, styles.contactInfoShrink]}>
        <View style={styles.contactIcon}>
          <Ionicons name="medkit-outline" size={18} color={colors.primary} />
        </View>
        <View style={styles.contactText}>
          <Text style={styles.contactName}>
            {patient.physicianName ?? patient.careCenterName}
          </Text>
          {patient.physicianName && patient.careCenterName && (
            <Text style={styles.contactCenter}>{patient.careCenterName}</Text>
          )}
        </View>
      </View>

      {phone ? (
        <Touchable
          style={styles.callButton}
          onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`)}
          accessibilityRole="button"
        >
          <Ionicons name="call-outline" size={14} color={colors.primary} />
          <Text style={styles.callButtonText}>{phone}</Text>
        </Touchable>
      ) : (
        <Touchable
          style={styles.callButton}
          onPress={onEdit}
          accessibilityRole="button"
        >
          <Text style={styles.callButtonText}>Add clinic phone</Text>
        </Touchable>
      )}
    </View>
  );
}

export default function ProfileScreen() {
  const canLoad = useCanLoadProfile();
  // The card shows a photo only where the app keeps one (the header does the same).
  const photoSupported = usePhotoSupported();
  const largeText = useLargeText();
  const { data, loading, error, refetch } = useProfile(!canLoad);
  const chart = useAlsfrsChart(data?.functionalAssessments ?? []);
  const [refreshing, setRefreshing] = useState(false);
  // The header avatar scrolls the screen back to the top.
  const scrollRef = useRef<ScrollView>(null);
  useOnProfileScrollTop(
    useCallback(
      () => scrollRef.current?.scrollTo({ y: 0, animated: true }),
      [],
    ),
  );
  // `sheetKey` changes on every open, so the sheet starts from the newest entry each time.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetKey, setSheetKey] = useState(0);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustKey, setAdjustKey] = useState(0);
  // The entry the edit sheet opens: the newest ('Adjust latest') or the one whose pencil was tapped.
  const [adjustId, setAdjustId] = useState<string | null>(null);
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

  const { patient, functionalAssessments, upcomingAppointments } = data;
  const latestAssessment =
    functionalAssessments[functionalAssessments.length - 1];
  const trendPerMonth = computeTrendPerMonth(functionalAssessments);
  const nextVisitLabel = getNextVisitLabel(upcomingAppointments);
  // A fresh key on every open, so the sheet starts from the saved values.
  function openEdit() {
    setEditKey((k) => k + 1);
    setEditOpen(true);
  }

  function openAdjust(id: string) {
    setAdjustId(id);
    setAdjustKey((k) => k + 1);
    setAdjustOpen(true);
  }
  const found = functionalAssessments.findIndex((a) => a.id === adjustId);
  // An entry that is gone (just removed) falls back to the newest while the sheet slides out.
  const adjustIndex = found >= 0 ? found : functionalAssessments.length - 1;
  const adjustEntry = functionalAssessments[adjustIndex];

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
        {drawProfileCard(
          patient,
          initials,
          nextVisitLabel,
          openEdit,
          photoSupported,
          largeText,
        )}
        {functionalAssessments.length === 0 &&
          drawEmptyAlsfrsCard(() => {
            setSheetKey((k) => k + 1);
            setSheetOpen(true);
          })}
        {functionalAssessments.length > 0 &&
          drawChartCard(
            functionalAssessments,
            trendPerMonth,
            chart.change,
            chart.selected,
            chart.select,
            chart.clear,
            () => {
              setSheetKey((k) => k + 1);
              setSheetOpen(true);
            },
            largeText,
          )}
        {latestAssessment &&
          drawFunctionCard(
            latestAssessment,
            functionalAssessments,
            chart.change,
            () => openAdjust(latestAssessment.id),
            (entry) => openAdjust(entry.id),
          )}
        {drawContactCard(patient, openEdit)}
        <YourDataRow />
      </ScrollView>
      <PatientProfileSheet
        key={`edit-${editKey}`}
        visible={editOpen}
        patient={patient}
        onClose={() => setEditOpen(false)}
      />
      <AlsfrsCheckinSheet
        key={sheetKey}
        visible={sheetOpen}
        latest={latestAssessment ?? null}
        history={functionalAssessments}
        onClose={() => setSheetOpen(false)}
      />
      {adjustEntry && (
        <AlsfrsCheckinSheet
          key={`adjust-${adjustKey}`}
          visible={adjustOpen}
          history={functionalAssessments}
          edit={{
            entry: adjustEntry,
            previous: functionalAssessments[adjustIndex - 1] ?? null,
            entryCount: functionalAssessments.length,
          }}
          onClose={() => setAdjustOpen(false)}
        />
      )}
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
  conditionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#e8f1ee',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginTop: 12,
  },
  conditionText: {
    flexShrink: 1,
    fontSize: 14,
    color: '#2f5865',
    fontWeight: '600',
  },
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
  partnerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.accentTint,
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginTop: 8,
  },
  partnerText: {
    flexShrink: 1,
    fontSize: 14,
    color: colors.accent,
    fontWeight: '600',
  },
  infoRow: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 12 },
  infoCol: { flex: 1 },
  stacked: { flexDirection: 'column' },
  chartTitleStacked: { flex: 0 },
  wrapRow: { flexWrap: 'wrap', columnGap: 8 },
  infoLabel: { ...labelText, fontSize: 14 },
  infoValue: { fontSize: 14, fontWeight: '600', marginTop: 2 },

  //chart card
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  trendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  trendText: { fontSize: 14, fontWeight: '700', color: '#c0392b' },
  chartSubtitle: {
    fontSize: 14,
    color: colors.mutedForeground,
    marginBottom: 12,
  },
  chartSubtitleBold: { fontWeight: '700', color: '#333' },
  updateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#2f5865',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  updateButtonText: {
    flexShrink: 1,
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  axisText: { fontSize: 14, color: colors.mutedForeground },

  //function card
  cardTitle: { fontFamily: fonts.serif, fontSize: 17, marginBottom: 16 },
  // Wraps, so at large text the Adjust button drops under the title instead of being squeezed.
  functionHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  functionTitle: { flexShrink: 1, flexGrow: 1 },
  functionTitleText: { marginBottom: 2 },
  asOf: { fontSize: 14, color: colors.mutedForeground, marginBottom: 16 },
  chartTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
  },
  chartTitle: { flexShrink: 1 },
  changeChip: {
    borderRadius: 12,
    paddingVertical: 2,
    paddingHorizontal: 8,
    marginBottom: 16,
  },
  changeChipText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  pointBox: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    gap: 6,
  },
  pointBoxRow: { flexDirection: 'row', justifyContent: 'space-between' },
  pointBoxDate: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  pointBoxScore: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.foreground,
  },
  pointBoxLabel: { fontSize: 14, color: colors.foreground },
  pointBoxDomains: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  domainValueRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deltaBadge: { borderRadius: 4, paddingVertical: 1, paddingHorizontal: 6 },
  deltaBadgeText: { fontFamily: fonts.mono, fontSize: 14 },
  adjustButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#2f5865',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  adjustButtonText: {
    flexShrink: 1,
    color: '#2f5865',
    fontSize: 14,
    fontWeight: '600',
  },
  domainRow: { marginBottom: 14 },
  domainLabelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 8,
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  domainLabel: {
    fontSize: 14,
    color: colors.mutedForeground,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  domainValue: { fontSize: 14, fontWeight: '700' },
  progressTrack: {
    height: 6,
    backgroundColor: '#ddd',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: { height: 6 },

  //physician card
  contactCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  contactEmpty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  emptyText: {
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: -8,
    marginBottom: 16,
  },
  contactText: { flexShrink: 1 },
  contactInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contactInfoShrink: { flexShrink: 1 },
  contactIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e8f1ee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactName: { fontSize: 14, fontWeight: '700' },
  contactCenter: { fontSize: 14, color: colors.mutedForeground, marginTop: 2 },
  callButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    minHeight: 44,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  callButtonText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
});
