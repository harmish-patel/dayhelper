import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  CARE_PARTNER_RELATIONS,
  PATIENT_PROFILE_TEXT_MAX_LENGTH,
} from '@alsli-lite/shared/dist/profile/patientProfile';

import {
  useCreatePatient,
  type CreatePatientForm,
} from './hooks/useCreatePatient';
import { currentDate } from '../../localdb/clock';
import PhotoSection from './PhotoSection';
import { getInitials } from './initials';
import type { CarePartnerRelation } from '../../gql/graphql';
import {
  calculateAge,
  formatDate,
  parseDate,
  toISODateString,
} from '../../shared/utils/date';
import Touchable from '../../shared/ui/Touchable';
import { colors, fonts, labelText, radii } from '../../shared/ui';
import { keyboardScrollProps } from '../../shared/ui/keyboardScroll';

const RELATION_LABELS: Record<CarePartnerRelation, string> = {
  SPOUSE_PARTNER: 'Spouse / Partner',
  FAMILY_MEMBER: 'Family member',
  CARE_PROFESSIONAL: 'Care professional',
  FRIEND_ADVOCATE: 'Friend / Advocate',
};
const RELATIONS = CARE_PARTNER_RELATIONS as readonly CarePartnerRelation[];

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
const NAME_HINT = 'Please enter a name to continue';

type Role = 'myself' | 'someone';

// First launch of the local app: "Create your care profile" instead of a login (decisions L-D1 and
// L-D2). Writes the patient and nothing else; the app's gate then shows the start screen. "For
// myself" or "With or for someone" is not stored, it only shows the care partner boxes.
export default function LocalSetupScreen() {
  const insets = useSafeAreaInsets();
  const { create, saving } = useCreatePatient();
  const now = currentDate();
  const thisYear = now.getFullYear();
  const thisMonth = now.getMonth() + 1;

  const [role, setRole] = useState<Role>('myself');
  const [form, setForm] = useState<CreatePatientForm>({
    name: '',
    dateOfBirth: null,
    diagnosisYear: null,
    diagnosisMonth: null,
    underEvaluation: false,
    carePartnerName: '',
    carePartnerRelation: 'SPOUSE_PARTNER',
  });
  const [openList, setOpenList] = useState<'month' | 'year' | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [nameHint, setNameHint] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof CreatePatientForm>(
    key: K,
    value: CreatePatientForm[K],
  ) {
    setError(null);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // Never after this month: the rule refuses a later one.
  // With no year chosen, choosing a month means this year.
  function monthAllowed(year: string | null, month: number) {
    return !(
      (year ?? String(thisYear)) === String(thisYear) && month > thisMonth
    );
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

  async function handleCreate() {
    if (saving) return;
    // A UI gate, like the edit sheet's disabled Save; the rule itself is shared's
    // normalizePatientProfileInput, run again when the profile is written.
    if (!form.name.trim()) {
      setNameHint(true);
      return;
    }
    setError(null);
    const result = await create({
      ...form,
      // "For myself" has no care partner.
      carePartnerName: role === 'someone' ? form.carePartnerName : '',
      photoUri,
    });
    if (result !== 'created') setError(result.message);
  }

  const years = Array.from({ length: YEAR_COUNT }, (_, i) =>
    String(thisYear - i),
  );
  const monthLabel = form.diagnosisMonth
    ? MONTHS[Number(form.diagnosisMonth) - 1]
    : 'Month';
  const yearLabel = form.diagnosisYear ?? 'Year';
  const pickersOff = form.underEvaluation;
  const age = form.dateOfBirth ? calculateAge(form.dateOfBirth, now) : null;
  const nameMissing = nameHint && !form.name.trim();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 },
      ]}
      keyboardShouldPersistTaps="handled"
      {...keyboardScrollProps}
    >
      <Text style={styles.eyebrow}>WELCOME TO ALS ALLY</Text>
      <Text style={styles.title} accessibilityRole="header">
        Create your care profile
      </Text>
      <Text style={styles.lead}>
        Just a few basics to get started — everything else can wait until you
        need it.
      </Text>
      <Text style={styles.lead}>
        Everything you record stays on this phone.
      </Text>

      <Text style={[styles.label, styles.sectionTop]}>
        WHO IS SETTING UP ALS ALLY?
      </Text>
      <RoleCard
        icon="person-outline"
        title="For myself"
        body="I am the person living with ALS"
        selected={role === 'myself'}
        onPress={() => setRole('myself')}
      />
      <RoleCard
        icon="people-outline"
        title="With or for someone"
        body="Partner, family member, or caregiver"
        selected={role === 'someone'}
        onPress={() => setRole('someone')}
      />

      {role === 'someone' && (
        <View style={styles.carePartner}>
          <Text style={styles.label}>
            YOUR NAME <Text style={styles.optional}>(optional)</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={form.carePartnerName}
            onChangeText={(v) => set('carePartnerName', v)}
            maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
            placeholder="e.g. Elena Morales"
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Your name"
          />
          <Text style={[styles.label, styles.fieldGap]}>RELATIONSHIP</Text>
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
                  <Text
                    style={[styles.chipText, selected && styles.chipTextOn]}
                  >
                    {RELATION_LABELS[relation]}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.card}>
        <PhotoSection
          initials={getInitials(form.name)}
          uri={photoUri}
          pickedUri={photoUri}
          onPicked={setPhotoUri}
          onRemove={() => setPhotoUri(null)}
        />
        <View style={[styles.labelRow, styles.fieldGap]}>
          <Text style={styles.labelPlain}>
            {role === 'someone' ? "PATIENT'S FULL NAME *" : 'FULL NAME *'}
          </Text>
          {nameMissing && (
            <Text
              style={styles.hint}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              {NAME_HINT}
            </Text>
          )}
        </View>
        <TextInput
          style={[styles.input, nameMissing && styles.inputInvalid]}
          value={form.name}
          onChangeText={(v) => {
            set('name', v);
            if (v.trim()) setNameHint(false);
          }}
          maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
          placeholder="e.g. David Morales"
          placeholderTextColor={colors.mutedForeground}
          accessibilityLabel="Full name"
        />

        <View style={[styles.labelRow, styles.fieldGap]}>
          <Text style={styles.labelPlain}>
            DATE OF BIRTH <Text style={styles.optional}>(optional)</Text>
          </Text>
          {age !== null && age >= 0 && (
            <Text style={styles.age}>{age} yrs</Text>
          )}
        </View>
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

        <View style={styles.divider} />
        <View style={[styles.row, styles.sectionHead]}>
          <Text style={styles.labelPlain}>
            DIAGNOSIS DATE <Text style={styles.optional}>(optional)</Text>
          </Text>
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

      <View style={[styles.row, styles.submitRow]}>
        <Text style={styles.required}>* Required field</Text>
        <Touchable
          style={[styles.create, saving && styles.off]}
          onPress={handleCreate}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Create profile"
        >
          {saving ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <>
              <Text style={styles.createText}>Create profile</Text>
              <Ionicons
                name="arrow-forward"
                size={16}
                color={colors.primaryForeground}
              />
            </>
          )}
        </Touchable>
      </View>
    </ScrollView>
  );
}

function RoleCard({
  icon,
  title,
  body,
  selected,
  onPress,
}: {
  icon: 'person-outline' | 'people-outline';
  title: string;
  body: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Touchable
      style={[styles.role, selected && styles.roleSelected]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={title}
    >
      <View style={[styles.roleIcon, selected && styles.roleIconOn]}>
        <Ionicons
          name={icon}
          size={18}
          color={selected ? colors.primaryForeground : colors.mutedForeground}
        />
      </View>
      <View style={styles.grow}>
        <Text style={styles.roleTitle}>{title}</Text>
        <Text style={styles.roleBody}>{body}</Text>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20 },
  eyebrow: {
    fontFamily: fonts.mono,
    fontSize: 14,
    letterSpacing: 2,
    color: colors.accent,
    marginBottom: 8,
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 28,
    color: colors.foreground,
    marginBottom: 8,
  },
  lead: {
    fontFamily: fonts.sans,
    fontSize: 16,
    lineHeight: 24,
    color: colors.mutedForeground,
    marginBottom: 4,
  },
  label: { ...labelText, marginBottom: 6 },
  labelPlain: { ...labelText },
  sectionTop: { marginTop: 24, marginBottom: 10 },
  optional: { textTransform: 'lowercase', opacity: 0.75 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  hint: { fontFamily: fonts.mono, fontSize: 14, color: colors.destructive },
  age: { fontFamily: fonts.mono, fontSize: 14, color: colors.accent },
  fieldGap: { marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  off: { opacity: 0.4 },
  role: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    marginBottom: 10,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.mutedTint,
  },
  roleSelected: {
    backgroundColor: colors.card,
    borderColor: colors.primary,
    borderWidth: 2,
  },
  roleIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
  },
  roleIconOn: { backgroundColor: colors.primary },
  roleTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.foreground,
  },
  roleBody: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 2,
  },
  carePartner: {
    padding: 16,
    marginBottom: 10,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.card,
  },
  card: {
    marginTop: 14,
    padding: 16,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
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
  inputInvalid: { borderWidth: 2, borderColor: colors.destructive },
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
  divider: {
    marginTop: 20,
    marginBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  sectionHead: {
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginBottom: 8,
  },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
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
  submitRow: { justifyContent: 'space-between', marginTop: 20 },
  required: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  create: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
  },
  createText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primaryForeground,
  },
});
