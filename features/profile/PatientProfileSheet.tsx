import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Touchable from '../../shared/ui/Touchable';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  assertPatientProfileDates,
  PATIENT_PROFILE_PHONE_MAX_LENGTH,
  PATIENT_PROFILE_TEXT_MAX_LENGTH,
} from '@alsli-lite/shared/dist/profile/patientProfile';
import { InvalidInputError } from '@alsli-lite/shared/dist/date/errors';

import { useSavePatientProfile } from './hooks/useSavePatientProfile';
import {
  toPatientProfileInput,
  type PatientProfileForm,
} from './hooks/patientProfileInput';
import { usePickPhoto } from './hooks/usePickPhoto';
import PhotoSection from './PhotoSection';
import { getInitials } from './initials';
import type { CarePartnerRelation } from '../../gql/graphql';
import {
  formatDate,
  parseDate,
  toISODateString,
} from '../../shared/utils/date';
import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
} from '../../shared/ui';

export const RELATION_LABELS: Record<CarePartnerRelation, string> = {
  SPOUSE_PARTNER: 'Spouse / Partner',
  FAMILY_MEMBER: 'Family member',
  CARE_PROFESSIONAL: 'Care professional',
  FRIEND_ADVOCATE: 'Friend / Advocate',
};
const RELATIONS = Object.keys(RELATION_LABELS) as CarePartnerRelation[];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const YEAR_COUNT = 30;
const SAVE_ERROR = 'Could not save your profile. Try again.';

// The profile as the card shows it, which the sheet starts from.
export type EditablePatient = {
  name: string;
  dateOfBirth: string | null;
  diagnosisYearMonth: string | null;
  underEvaluation: boolean;
  physicianName: string | null;
  careCenterName: string | null;
  physicianPhone: string | null;
  carePartnerName: string | null;
  carePartnerRelation: CarePartnerRelation | null;
  // The saved photo's URI (the local app), shown in the photo section.
  avatarUrl?: string | null;
};

type Props = {
  visible: boolean;
  patient: EditablePatient;
  onClose: () => void;
};

// "Edit patient & care team details": the whole profile in one sheet. The caller gives it a fresh
// `key` each time it opens, so it starts from the saved values and Cancel leaves nothing behind.
// A failed save keeps the sheet open with what was entered.
export default function PatientProfileSheet({
  visible,
  patient,
  onClose,
}: Props) {
  const { save, saving } = useSavePatientProfile();
  const { discard } = usePickPhoto();
  const savingRef = useRef(false);
  const now = new Date();
  const thisYear = now.getFullYear();
  const thisMonth = now.getMonth() + 1;

  const [startYear, startMonth] = (patient.diagnosisYearMonth ?? '').split('-');
  const [form, setForm] = useState<PatientProfileForm>({
    name: patient.name,
    dateOfBirth: patient.dateOfBirth,
    diagnosisYear: startYear || null,
    diagnosisMonth: startMonth || null,
    underEvaluation: patient.underEvaluation,
    physicianName: patient.physicianName ?? '',
    careCenterName: patient.careCenterName ?? '',
    physicianPhone: patient.physicianPhone ?? '',
    carePartnerName: patient.carePartnerName ?? '',
    carePartnerRelation: patient.carePartnerRelation ?? 'SPOUSE_PARTNER',
  });
  const [openList, setOpenList] = useState<'month' | 'year' | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof PatientProfileForm>(
    key: K,
    value: PatientProfileForm[K],
  ) {
    setError(null);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // Never after this month: the server refuses a later one.
  function monthAllowed(year: string | null, month: number) {
    return !(year === String(thisYear) && month > thisMonth);
  }

  function chooseMonth(month: string) {
    setError(null);
    setForm((prev) => ({
      ...prev,
      diagnosisMonth: month,
      diagnosisYear: prev.diagnosisYear ?? String(thisYear),
    }));
    setOpenList(null);
  }

  function chooseYear(year: string) {
    setError(null);
    setForm((prev) => {
      const month = prev.diagnosisMonth ?? '01';
      const clamped =
        year === String(thisYear) && Number(month) > thisMonth
          ? String(thisMonth).padStart(2, '0')
          : month;
      return { ...prev, diagnosisYear: year, diagnosisMonth: clamped };
    });
    setOpenList(null);
  }

  function openPicker() {
    const value = form.dateOfBirth ? parseDate(form.dateOfBirth) : now;
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value,
        mode: 'date',
        maximumDate: now,
        onValueChange: (_event, picked) =>
          set('dateOfBirth', toISODateString(picked)),
      });
    } else {
      setShowPicker(true);
    }
  }

  // What is on show in the photo section: the picked picture, none after "Remove photo", or the
  // saved one.
  const shownPhoto =
    form.photo?.kind === 'replace'
      ? form.photo.uri
      : form.photo?.kind === 'remove'
        ? null
        : (patient.avatarUrl ?? null);
  const pickedUri = form.photo?.kind === 'replace' ? form.photo.uri : null;

  async function handleSave() {
    if (savingRef.current || !form.name.trim()) return;
    // The shared rules, with the phone's today, before anything is sent: the same refusal text in
    // both apps (the server and the local data layer check again).
    try {
      assertPatientProfileDates(
        toPatientProfileInput(form),
        toISODateString(new Date()),
      );
    } catch (caught) {
      setError(
        caught instanceof InvalidInputError ? caught.message : SAVE_ERROR,
      );
      return;
    }
    savingRef.current = true;
    setError(null);
    let result;
    try {
      result = await save(form);
    } finally {
      savingRef.current = false;
    }
    if (result === 'saved') onClose();
    // A rule's refusal the data layer made against its own today (it can differ from this
    // sheet's by a clock edge) shows that rule's message, like the check above.
    else if (result === 'failed') setError(SAVE_ERROR);
    else setError(result.message);
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    void discard(pickedUri);
    onClose();
  }

  const years = Array.from({ length: YEAR_COUNT }, (_, i) =>
    String(thisYear - i),
  );
  const monthLabel = form.diagnosisMonth
    ? MONTHS[Number(form.diagnosisMonth) - 1]
    : 'Month (optional)';
  const yearLabel = form.diagnosisYear ?? 'Year (optional)';
  const pickersOff = form.underEvaluation;

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      eyebrow="CARE PROFILE"
      title="Edit patient & care team details"
      footer={
        <>
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label="Save profile"
            variant="primary"
            onPress={handleSave}
            disabled={saving || !form.name.trim()}
          >
            {saving ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : undefined}
          </SheetButton>
        </>
      }
    >
      <PhotoSection
        initials={getInitials(form.name)}
        uri={shownPhoto}
        pickedUri={pickedUri}
        onPicked={(uri) => set('photo', { kind: 'replace', uri })}
        onRemove={() => set('photo', { kind: 'remove' })}
      />

      <Text style={[styles.label, styles.first]}>FULL NAME *</Text>
      <TextInput
        style={styles.input}
        value={form.name}
        onChangeText={(v) => set('name', v)}
        maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
        accessibilityLabel="Full name"
      />

      <Text style={styles.label}>DATE OF BIRTH</Text>
      <View style={styles.row}>
        <Touchable
          style={[styles.select, styles.grow]}
          onPress={openPicker}
          accessibilityRole="button"
          accessibilityLabel="Date of birth"
        >
          <Text style={styles.selectText}>
            {form.dateOfBirth
              ? formatDate(form.dateOfBirth, {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Not set'}
          </Text>
          <Ionicons
            name="calendar-outline"
            size={16}
            color={colors.mutedForeground}
          />
        </Touchable>
        {form.dateOfBirth !== null && (
          <Touchable
            onPress={() => set('dateOfBirth', null)}
            accessibilityRole="button"
            accessibilityLabel="Clear date of birth"
            hitSlop={10}
          >
            <Ionicons
              name="close-circle-outline"
              size={22}
              color={colors.mutedForeground}
            />
          </Touchable>
        )}
      </View>
      {showPicker && (
        <DateTimePicker
          value={form.dateOfBirth ? parseDate(form.dateOfBirth) : now}
          mode="date"
          display="inline"
          maximumDate={now}
          onValueChange={(_event, picked) => {
            setShowPicker(false);
            set('dateOfBirth', toISODateString(picked));
          }}
        />
      )}

      <View style={[styles.row, styles.sectionHead]}>
        <Text style={styles.sectionLabel}>DIAGNOSIS TIMELINE</Text>
        <Pressable
          style={styles.checkRow}
          onPress={() => {
            setOpenList(null);
            set('underEvaluation', !form.underEvaluation);
          }}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: form.underEvaluation }}
          accessibilityLabel="Under diagnostic evaluation"
        >
          <Ionicons
            name={form.underEvaluation ? 'checkbox' : 'square-outline'}
            size={20}
            color={
              form.underEvaluation ? colors.primary : colors.mutedForeground
            }
          />
          <Text style={styles.checkText}>Under diagnostic evaluation</Text>
        </Pressable>
      </View>
      <View style={[styles.row, pickersOff && styles.off]}>
        <Touchable
          style={[styles.select, styles.grow]}
          disabled={pickersOff}
          onPress={() => setOpenList(openList === 'month' ? null : 'month')}
          accessibilityRole="button"
          accessibilityState={{ disabled: pickersOff }}
          accessibilityLabel="Diagnosis month"
        >
          <Text style={styles.selectText}>{monthLabel}</Text>
          <Ionicons
            name="chevron-down"
            size={16}
            color={colors.mutedForeground}
          />
        </Touchable>
        <Touchable
          style={[styles.select, styles.grow]}
          disabled={pickersOff}
          onPress={() => setOpenList(openList === 'year' ? null : 'year')}
          accessibilityRole="button"
          accessibilityState={{ disabled: pickersOff }}
          accessibilityLabel="Diagnosis year"
        >
          <Text style={styles.selectText}>{yearLabel}</Text>
          <Ionicons
            name="chevron-down"
            size={16}
            color={colors.mutedForeground}
          />
        </Touchable>
      </View>
      {!pickersOff && openList === 'month' && (
        <View style={styles.options}>
          {MONTHS.map((label, i) => {
            const value = String(i + 1).padStart(2, '0');
            const allowed = monthAllowed(form.diagnosisYear, i + 1);
            return (
              <Touchable
                key={value}
                style={[
                  styles.option,
                  value === form.diagnosisMonth && styles.optionSelected,
                  !allowed && styles.off,
                ]}
                disabled={!allowed}
                onPress={() => chooseMonth(value)}
                accessibilityRole="button"
                accessibilityState={{
                  selected: value === form.diagnosisMonth,
                  disabled: !allowed,
                }}
              >
                <Text style={styles.optionText}>{label}</Text>
              </Touchable>
            );
          })}
        </View>
      )}
      {!pickersOff && openList === 'year' && (
        <View style={styles.options}>
          {years.map((year) => (
            <Touchable
              key={year}
              style={[
                styles.option,
                year === form.diagnosisYear && styles.optionSelected,
              ]}
              onPress={() => chooseYear(year)}
              accessibilityRole="button"
              accessibilityState={{ selected: year === form.diagnosisYear }}
            >
              <Text style={styles.optionText}>{year}</Text>
            </Touchable>
          ))}
        </View>
      )}

      <Text style={[styles.label, styles.divider]}>ALS CARE TEAM</Text>
      <Text style={styles.fieldLabel}>Lead neurologist / clinician</Text>
      <TextInput
        style={styles.input}
        value={form.physicianName}
        onChangeText={(v) => set('physicianName', v)}
        maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
        placeholder="Dr. Amara Osei-Bonsu"
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Lead neurologist / clinician"
      />
      <Text style={styles.fieldLabel}>ALS clinic / center</Text>
      <TextInput
        style={styles.input}
        value={form.careCenterName}
        onChangeText={(v) => set('careCenterName', v)}
        maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
        placeholder="Stanford ALS Center"
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="ALS clinic / center"
      />
      <Text style={styles.fieldLabel}>Clinic phone</Text>
      <TextInput
        style={styles.input}
        value={form.physicianPhone}
        onChangeText={(v) => set('physicianPhone', v)}
        maxLength={PATIENT_PROFILE_PHONE_MAX_LENGTH}
        keyboardType="phone-pad"
        placeholder="+1 (650) 723-4000"
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Clinic phone"
      />

      <Text style={[styles.label, styles.divider]}>
        PRIMARY CAREGIVER / CARE PARTNER (optional)
      </Text>
      <TextInput
        style={styles.input}
        value={form.carePartnerName}
        onChangeText={(v) => set('carePartnerName', v)}
        maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
        placeholder="Caregiver name (e.g. James Chen)"
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Care partner name"
      />
      <View style={styles.chips}>
        {RELATIONS.map((relation) => {
          const selected = form.carePartnerRelation === relation;
          return (
            <Touchable
              key={relation}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => set('carePartnerRelation', relation)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>
                {RELATION_LABELS[relation]}
              </Text>
            </Touchable>
          );
        })}
      </View>

      {error && (
        <Text
          style={styles.error}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { ...labelText, marginBottom: 6, marginTop: 16 },
  first: { marginTop: 0 },
  divider: {
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  fieldLabel: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 10,
    marginBottom: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  off: { opacity: 0.4 },
  sectionHead: {
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginTop: 24,
    marginBottom: 8,
  },
  sectionLabel: { ...labelText },
  checkRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  checkText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  select: {
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.foreground,
  },
  options: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  option: { padding: 12 },
  optionSelected: { backgroundColor: colors.primaryTint },
  optionText: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.foreground,
  },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.foreground,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: {
    backgroundColor: colors.inputBackground,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  chipSelected: { backgroundColor: colors.primary },
  chipText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  chipTextOn: { color: colors.primaryForeground },
  error: {
    marginTop: 16,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
  },
});
